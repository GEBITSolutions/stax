# Supported stack types

Combine these technologies and workflow types in your STAX Framework deployment stacks.

Checked boxes indicate support. Unchecked boxes indicate planned support, not available yet.

## Infrastructure as code

- [x] **Terraform** (`terraform`): provision cloud infrastructure.
- [x] **OpenTofu** (`opentofu`): provision cloud infrastructure.
- [x] **Bicep** (`bicep`): provision Azure infrastructure.
- [ ] **CDK**: planned, not supported yet.

Terraform and OpenTofu stacks with `helm_release` resources can pull charts from a private OCI registry. Set the GitHub
variable `HELM_REGISTRY` to the registry base (for example `oci://myacr.azurecr.io/charts`); before plan and apply the
runner logs in to its host with the deployment's cloud credentials: ACR on `azure`, ECR on `aws`. The Helm provider
reads that login from the default Helm registry config, so do not set `HELM_REGISTRY_CONFIG`.

## Docker and image builds

- [x] **Docker** (`docker-build-push`): build container images and push them to a registry.
- [x] **Packer** (`packer`): build machine images for Azure Compute Gallery or Hetzner Cloud. AWS AMIs are reserved and not implemented.

### Docker images

`type: docker-build-push` takes `dockerfile_folder` (the build context containing the Dockerfile) and `image_name`, and pushes to GHCR or the registry given as `docker_registry_url`. `no_cache` and `registry` are optional; `input-gh-secrets` passes build secrets.

Optional `platforms` lists the container platforms to build, for example `platforms: [linux/amd64, linux/arm64]`. The workflow sets up QEMU and Buildx, so foreign architectures build through emulation; the template's base image must support them. Unset, `platforms` keeps the previous behaviour and builds only `linux/amd64`.

To use a pre-existing rootless BuildKit daemon directly, set `builder: buildkit` and `buildkit_address` to its address. The selected runner must have `buildctl` on PATH and access to the daemon. This path does not set up Docker, Buildx, QEMU or the daemon; cross-platform builds require suitable workers or emulation already available. Omit `builder` to keep the existing Docker/Buildx behavior. The job creates a temporary Docker-compatible registry authentication file for `buildctl` and removes it after the build. The same context, tags, labels, platforms, build secrets, no-cache and dry-run settings apply. On a dry run with a single platform nothing is exported, matching the Docker path's build-without-push behavior; a multi-platform dry run exports a temporary OCI archive (removed after the job) because BuildKit's default exporter is single-platform.

```yaml
stacks:
  - id: app
    type: docker-build-push
    dockerfile_folder: docker/app
    image_name: my-app
    builder: buildkit
    buildkit_address: unix:///run/buildkit/buildkitd.sock
    platforms: [linux/amd64]
    runs-on: build-runner
```

The BuildKit daemon must be trusted and protected from unauthorized clients. Rootless mode has isolation and Kubernetes security-context caveats; consult the [BuildKit rootless documentation](https://github.com/moby/buildkit/blob/master/docs/rootless.md) for the deployed version. Do not expose an unauthenticated daemon to untrusted networks. When using a remote TCP daemon, configure transport security separately; this executor does not provision TLS certificates.

```yaml
stacks:
  - id: app
    type: docker-build-push
    dockerfile_folder: docker/app
    image_name: my-app
    platforms: [linux/amd64, linux/arm64]
```

### Packer images

`type: packer` takes `packer_directory`, an exact `packer_version`, and an optional `packer_template` (default `.`). `build_target` selects the publisher. Omit it, or set `azure`, to keep today's Azure Compute Gallery behavior.

The template owns the source block (builder, base image, provisioners) and must declare any Packer variables it reads. STAX owns credentials, the injected var-file, optional scan hooks, `packer fmt` / `init` / `validate`, publishing, retention, and outputs. A Hetzner template must write `manifest.json` with a manifest post-processor. Gallery builds still take `image_id` from `az sig image-version show`; the manifest is optional there.

Packer input conversion still comes from `GEBITSolutions/stax` at `actions-version`. The build-target helper is loaded from that same trusted checkout (`.github/scripts/packer-build-target.mjs`). `actions-version` has to include this change. `dry_run` remains the default, so a Hetzner build does not create a server unless dry-run is turned off. There is no extra environment protection rule.

STAX injects `stax_build_target`, `stax_stack_id`, `stax_env`, `stax_git_sha` and `stax_image_version` only when the template declares that variable, so existing Gallery templates keep validating. It also flattens `azure.*` or `hetzner.*` into the same `.pkrvars.json` file as stack inputs. An input that disagrees with the build-target field fails the run.

| `build_target` | Credentials | Publish |
|---|---|---|
| `azure` (default) | `ARM_*` and `OIDC_ENABLED`, unchanged | Compute Gallery image version. `destroy` is rejected. |
| `hetzner` | `HCLOUD_TOKEN` on the GitHub Environment | Labelled snapshot. `keep_last` (default 3) deletes older matches. `destroy: true` deletes matches beyond `keep_last`, or all of them when `keep_last` is 0. |
| `aws` | Reserved | Not implemented. `stax validate config` warns; the workflow fails. The output names will not change when an AMI executor is added. |

`azure` fields are `image_resource_group_name`, `gallery_name`, `image_definition_name`, `image_version` and `target_regions`. The same names at the top level of the stack are deprecated aliases. Configs that still pass them through `input` do not need either form.

`hetzner` requires `location` and `server_type` (`cax11` is arm64; the template's base image must match, STAX does not translate architecture). Optional: `snapshot_name` (default: the stack id), `snapshot_labels`, `keep_last`. STAX merges labels with `stax_stack_id`, `stax_env`, `stax_git_sha`, `stax_build_target=hetzner` and `managed_by=stax`, and those keys win. A `cax11` build is about €0.01 per hour; snapshots are about €0.017 per GB-month. The job summary prints that estimate. `dry_run` validates the template and does not create a server or call the Hetzner API.

When the Deploy workflow calls `GEBITSolutions/stax` from another organization, pass `HCLOUD_TOKEN` (and any other stack secrets) by name into `a-wf-deploy-levels.yml`. See [Cross-organization secrets](installation.md#cross-organization-secrets).

Downstream stacks read published values with `stack.<id>.var.<output>`:

| Output | Meaning |
|---|---|
| `image_id` | Gallery version resource ID, Hetzner snapshot id, or later an AMI id |
| `image_ref` | `azure:gallery:<resource-group>/<gallery>/<definition>/<version>` or `hcloud:snapshot:<id>` |
| `build_target` | `azure`, `hetzner`, or later `aws` |
| `version` | Gallery `image_version`, or `0.0.0+<git sha>` for Hetzner |
| `labels` | JSON object of tags or snapshot labels |
| `git_sha` | Source commit |

`output-var` lists which of those to export. A list that only contains `image_id` still exports only that value.

### Packer scan hooks

Optional `scan` runs on the Packer build VM **before** the image is captured. A failing hook fails `packer build`, so Azure Gallery and Hetzner never publish a bad image (the same contract will apply to `aws` later). Omit `scan` to keep today's build-only behaviour.

| Tool | Config | Default fail rule |
|---|---|---|
| `trivy` | `severity`, `scanners` | `HIGH,CRITICAL` on `vuln` |
| `lynis` | `min_hardening_index` | index below `50` |
| `goss` | `spec` (required, relative to `packer_directory`) | any failed expectation |

Empty tool objects enable defaults (`trivy: {}`). The build VM needs outbound HTTPS so the hooks can install the tools.

When `scan` is set, the Packer template must:

1. Declare `variable "stax_scan_enabled" { type = bool }`.
2. Run a shell provisioner whose script path contains `.stax/scan/run.sh` (STAX materialises that file with the scan config embedded before `packer validate` / `packer build`).

```hcl
provisioner "shell" {
  script           = "${path.root}/.stax/scan/run.sh"
  environment_vars = ["STAX_SCAN_ENABLED=${var.stax_scan_enabled}"]
  execute_command  = "chmod +x '{{ .Path }}'; {{ if .Vars }}{{ .Vars }} {{ end }}sudo -E '{{ .Path }}'"
}
```

```yaml
stacks:
  - id: golden-scanned
    type: packer
    packer_directory: packer/scanned-hetzner
    packer_template: .
    packer_version: "1.16.1"
    build_target: hetzner
    hetzner:
      location: fsn1
      server_type: cax11
    scan:
      trivy:
        severity: HIGH,CRITICAL
        scanners: [vuln, misconfig]
      lynis:
        min_hardening_index: 50
      goss:
        spec: goss.yaml
```

```yaml
stacks:
  - id: golden-hetzner
    type: packer
    packer_directory: packer/base-image
    packer_template: .
    packer_version: "1.16.1"
    build_target: hetzner
    hetzner:
      location: fsn1
      server_type: cax11
      snapshot_name: base-image-golden
      snapshot_labels:
        base-image: "true"
        role: golden
      keep_last: 3
    output-var: [image_id, image_ref, build_target, version, labels]
```

## Packages

- [x] **RPM** (`rpmbuild`): build RPM packages.

## Deployments

- [x] **Cloud functions** (`function-build-deploy`): build and deploy cloud functions.
- [x] **Azure Static Web Apps** (`swa-site-deploy`): build MkDocs or Zensical documentation (`swa_source_type`), or deploy a prebuilt static site.
- [x] **Azure Static Web Apps documentation** (`swa-docs-site-deploy`): deploy documentation sites.
- [x] **Amazon S3** (`s3-site-deploy`): build MkDocs or Zensical documentation (`site_source_type`), or deploy a prebuilt static site behind CloudFront.
- [x] **GitHub Pages** (`github-pages-site-deploy`): build MkDocs or Zensical documentation, or publish a prebuilt static site.

## Scripts

Use the `script` workflow type to run custom scripts:

- [x] **Bash**: run shell scripts.
- [x] **Python**: run Python scripts.

## Configuration management

- [x] **Ansible** (`ansible`): run a playbook from the calling repository against an inventory over SSH.

```yaml
stacks:
  - id: linux-k3s
    type: ansible
    ansible_inventory: ansible/inventory.yml
    ansible_playbook: ansible/k3s.yml
    runs-on: ubuntu-latest   # a Linux runner that reaches the hosts
    input: []
  - id: linux-arc
    type: ansible
    ansible_inventory: ansible/inventory.yml
    ansible_playbook: ansible/arc.yml
    runs-on: ubuntu-latest
    depends_on: [linux-k3s]
    input:
      - arc_github_app_id: gh.secret.ARC_GITHUB_APP_ID
```

- Both paths are repository-relative `.yml`/`.yaml` files inside the calling repository; `source_repo`, outputs and `destroy` are rejected.
- Dry runs (`dry-run: true`, the default) run `ansible-playbook --check --diff`; `dry-run: false` applies.
- The job binds the deployment's GitHub Environment. `ANSIBLE_SSH_PRIVATE_KEY` (an unencrypted private key) comes from that Environment or is passed to `a-wf-deploy-levels.yml`. Host keys are accepted on first use for the run only.
- Each `input` entry becomes one Ansible extra variable, named by its key, with the usual `gh.secret.*`, `gh.var.*`, `global.*` and literal values. STAX writes them to a private `0600` file passed as `--extra-vars @file`, never to the command line, the log or the environment, and deletes it after the run. Names must be valid Ansible variable names and must not be reserved (`ansible_*`, `hostvars`, `environment`, ...). Tooling secrets such as `ANSIBLE_SSH_PRIVATE_KEY`, `ARM_*` and GitHub tokens cannot be inputs.
- Two Ansible stacks on the same inventory cannot run in the same level; make one depend on the other.
- Select one stack with `stack_filter: linux-arc`, or the stack and its dependencies with `stack_filter: ">linux-arc"`.

`a-wf-ansible-source-checks.yml` checks a repository's `configs/ansible/*.yaml` without secrets or host contact: it tests the STAX actions at `actions-version` (a release tag or commit SHA), verifies their committed bundles, selects every Ansible stack alone and with its dependencies, syntax-checks the inventories and playbooks, and lints the caller's workflows.

## Helm deployments

- [x] **Helm** (`helm`): install or upgrade one release of an OCI chart on a Kubernetes cluster.

`type: helm` requires `chart` (an `oci://` reference), an exact `chart_version` and `namespace`, which is created when missing. `release_name` defaults to the stack id. `values_files` are read from the source checkout (`source_repo`/`source_version`, as for other types) and applied in order.

Inputs are read by key:

- `cluster_host`, `cluster_ca_certificate`, `client_certificate` and `client_key` hold the base64 admin credentials, as the RPOA `aks` stack outputs them, and build the kubeconfig. They are no chart values.
- `values` is one values document: an object (inline, or a YAML file through `externalRepos.<alias>.<path>.yaml`) or a YAML string (for example a stack output). The key may repeat.
- Every other key is one chart parameter, like `helm --set`. A dotted key such as `githubConfigSecret.github_app_id` sets a nested value, `\.` is a literal dot (`podAnnotations.prometheus\.io/port`) and `name[0]` a list index. Unlike `--set` the value keeps the type it resolves to: YAML literals stay numbers or booleans, while `gh.var.*`, `gh.secret.*` and stack outputs stay strings. Pass a `values` document when a reference must become a number or an object.

Later sources override earlier ones, merged as Helm merges `--values` files (maps deep, lists replaced): chart defaults, then `values_files` in order, then `values` inputs in input order, then the parameters. Everything is passed as files, so multi-line secrets such as private keys stay intact and never appear on a command line.

`dry_run` renders the chart with `helm template` without contacting the cluster and prints only the rendered kinds, because manifests can contain secrets. Otherwise STAX runs `helm upgrade --install --create-namespace --wait --reset-values`: one idempotent command for the first install and every later run. `--reset-values` makes the config the whole desired state; without it Helm keeps the previous release's values whenever an upgrade passes none. `destroy` runs `helm uninstall`; the namespace stays. `helm upgrade` never updates CRDs that a chart ships in `crds/` (the ARC controller chart does); apply new CRDs separately before raising `chart_version`. The runner needs `helm` on the `PATH`; GitHub-hosted Ubuntu runners have it. A Helm stack exports no outputs.

```yaml
stacks:
  - id: arc-controller
    type: helm
    chart: oci://ghcr.io/actions/actions-runner-controller-charts/gha-runner-scale-set-controller
    chart_version: "0.15.1"
    release_name: arc
    namespace: arc-systems
    input:
      - stack.aks.secret.cluster_host
      - stack.aks.secret.cluster_ca_certificate
      - stack.aks.secret.client_certificate
      - stack.aks.secret.client_key
```

`examples/helm/arc.yaml` adds a runner scale set authenticated by a GitHub App.

## Raw Kubernetes manifest deployments

- [ ] **Kubernetes manifests**: planned, not supported yet.
