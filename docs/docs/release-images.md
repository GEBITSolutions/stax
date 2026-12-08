# Container images

A release can promote container images that were already built instead of building them again. The reusable workflow `a-wf-release-images.yml` tags each image in the repository's GHCR namespace (`ghcr.io/<owner>/<repo>/<name>`) with the release version. Call it after `a-wf-release-version.yml` and before `a-wf-release-prepare.yml`, so the pre-release only exists once the images do.

For every image listed with `sources`, the workflow reads the build commit from the `org.opencontainers.image.revision` label of `:<source-tag>` (default `latest`) and checks that:

- the commit is part of the release commit's history (not an unmerged branch);
- none of the `sources` paths changed between that commit and the release commit;
- all platforms of a multi-platform image were built from the same commit.

If any image fails, no image is tagged and the job lists every failure. Each image is tagged at the manifest digest that was checked, so a build pushed in the meantime cannot get into the release. Images without `sources`, for example base images built elsewhere, are tagged without the check, and the job shows a warning for each.

`docker-build-push` stacks set the revision label. Build the images on branches, not on the default branch: a build on the default branch also pushes the newest release version as its tag and overwrites the released image.

## Compose a release with images

```yaml
jobs:
  version:
    uses: GEBITSolutions/stax/.github/workflows/a-wf-release-version.yml@<version>
    secrets: inherit

  images:
    needs: version
    if: ${{ needs.version.outputs.has-next-version == 'true' }}
    uses: GEBITSolutions/stax/.github/workflows/a-wf-release-images.yml@<version>
    permissions:
      contents: read
      packages: write
    with:
      version: ${{ needs.version.outputs.version }}
      images: >-
        [{"name": "console", "sources": ["console", "Dockerfile", "uv.lock"]},
         {"name": "nats", "sources": ["nats"]},
         "oryx-base"]

  prepare:
    needs: [version, images]
    uses: GEBITSolutions/stax/.github/workflows/a-wf-release-prepare.yml@<version>
    secrets: inherit
    permissions:
      contents: read
      actions: read
    with:
      version: ${{ needs.version.outputs.version }}

  approve:
    needs: prepare
    uses: GEBITSolutions/stax/.github/workflows/a-wf-release-approve.yml@<version>

  publish:
    needs: [version, approve]
    uses: GEBITSolutions/stax/.github/workflows/a-wf-release-publish.yml@<version>
    secrets: inherit
    with:
      version: ${{ needs.version.outputs.version }}
```

| Input or output | Purpose |
| --- | --- |
| `images` | JSON array of image names, or `{"name": ..., "sources": [...]}` objects with the repository paths each image is built from. Include every path the Dockerfile copies; a missing path lets a changed image through. |
| `source-tag` | Tag of the builds to promote (default `latest`). |
| `release-sha` | Commit being released; defaults to the commit that triggered the workflow. |
| `digests` (output) | JSON object of image name to the digest tagged with the version, for example for the release body. |

## Release commit

`a-wf-release-prepare.yml` creates the release commit on top of the commit that triggered the workflow (or its `release-sha` input). If the default branch has moved past that commit while the release waited for approval, the release fails instead of tagging commits that the earlier phases did not check. The newer commit's own release run takes over.

## Clean up superseded pre-releases

`a-wf-release-publish.yml` deletes older pre-releases and their release branches. Its output `superseded-pre-releases` lists their versions, comma-separated, so a later job can delete artifacts of the same versions, such as package repositories.
