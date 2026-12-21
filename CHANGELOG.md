## Release 1.19.2

Merged PRs: 104

### Changes

- Internal changes only. ([#104](https://github.com/GEBITSolutions/stax/pull/104))

## Release 1.19.1

Merged PRs: 102

### 💥 Breaking Changes

- Terraform and OpenTofu stacks with `upload_plan_artifact: false` no longer publish plan-derived reports or full plan summaries. Set `upload_plan_artifact: true` to retain those outputs. ([#102](https://github.com/GEBITSolutions/stax/pull/102))

### Changes

- Fix `upload_plan_artifact: false` to suppress plan text, full plan summaries, raw Checkov reports, and cost reports. ([#102](https://github.com/GEBITSolutions/stax/pull/102))

## Release 1.19.0

Merged PRs: 87, 99, 101

### Changes

- Fix `terraform init` and `tofu init` failures from transient provider download and registry errors. ([#87](https://github.com/GEBITSolutions/stax/pull/87))
- Add secret-store tokens for private source and external repositories in Terraform and OpenTofu deployments. ([#99](https://github.com/GEBITSolutions/stax/pull/99))
- Add per-repository `token: secret_backend.secret.KEY` mappings for private GitHub.com checkouts in Terraform/OpenTofu plan and apply. ([#101](https://github.com/GEBITSolutions/stax/pull/101))

## Release 1.18.0

Merged PRs: 95, 98

### Changes

- Add optional `helm-registry` input for private ACR/ECR charts during plan/apply, including local-state deployments. ([#95](https://github.com/GEBITSolutions/stax/pull/95), closes [#94](https://github.com/GEBITSolutions/stax/issues/94))
- Add `HELM_REGISTRY` variable support in `a-wf-deploy-stack-terraform.yml` for plan and apply. ([#95](https://github.com/GEBITSolutions/stax/pull/95), closes [#94](https://github.com/GEBITSolutions/stax/issues/94))
- Internal changes only. ([#98](https://github.com/GEBITSolutions/stax/pull/98))

## Release 1.17.0

Merged PRs: 52, 91, 93, 97

### 💥 Breaking Changes

- Release preparation fails if the default branch advances beyond the release commit. Start a release run for the newer commit. ([#91](https://github.com/GEBITSolutions/stax/pull/91))
- Callers of `a-wf-release-images.yml` or `release-sha` fail, and `superseded-pre-releases` output consumers lose version lists. Replace image promotion, remove `release-sha`, and obtain superseded versions separately. ([#93](https://github.com/GEBITSolutions/stax/pull/93))

### Changes

- Add `helm` stacks for OCI chart installation, upgrades, dry runs and release removal. ([#52](https://github.com/GEBITSolutions/stax/pull/52))
- Add Helm values files, values documents and typed parameters with escaped dots and list indices. ([#52](https://github.com/GEBITSolutions/stax/pull/52))
- Fix environment and custom repository secret resolution in stack workflows without a keystore. ([#52](https://github.com/GEBITSolutions/stax/pull/52))
- Add `a-wf-release-images.yml` to promote GHCR images to release versions, including multi-platform images. ([#91](https://github.com/GEBITSolutions/stax/pull/91))
- Add optional `sources` checks, `source-tag`, `release-sha` and `digests` output for image promotion. ([#91](https://github.com/GEBITSolutions/stax/pull/91))
- Change `a-wf-release-prepare.yml` to require the release commit, with optional `release-sha` input. ([#91](https://github.com/GEBITSolutions/stax/pull/91))
- Add `superseded-pre-releases` output to `a-wf-release-publish.yml`, listing replaced pre-release versions. ([#91](https://github.com/GEBITSolutions/stax/pull/91))
- Remove container image promotion workflow `a-wf-release-images.yml`. ([#93](https://github.com/GEBITSolutions/stax/pull/93))
- Remove `release-sha` from `a-wf-release-prepare.yml`. ([#93](https://github.com/GEBITSolutions/stax/pull/93))
- Change release preparation to proceed when the default branch has advanced. ([#93](https://github.com/GEBITSolutions/stax/pull/93))
- Remove `superseded-pre-releases` output from `a-wf-release-publish.yml`. ([#93](https://github.com/GEBITSolutions/stax/pull/93))

## Release 1.16.5

Merged PRs: 92

### 💥 Breaking Changes

- Non-Azure deployments without a configured DNS zone use the environment name instead of an empty value. Set `dns_zone_name` explicitly if a different zone is required. ([#92](https://github.com/GEBITSolutions/stax/pull/92))

### Changes

- Fix `dns_zone_name` to default to the environment name on every cloud. ([#92](https://github.com/GEBITSolutions/stax/pull/92))

## Release 1.16.4

Merged PRs: 88, 89, 90

### Changes

- Fix artifact uploads and release asset downloads on GitHub Enterprise Server. ([#88](https://github.com/GEBITSolutions/stax/pull/88))
- Fix GitHub Pages publishing and site URL detection on GitHub Enterprise Server. ([#88](https://github.com/GEBITSolutions/stax/pull/88))
- Add tutorials for dependent script stacks and Azure or AWS-backed OpenTofu plans. ([#89](https://github.com/GEBITSolutions/stax/pull/89))
- Clarify first-run cloud prerequisites, deployment settings, and GitHub Environment configuration. ([#89](https://github.com/GEBITSolutions/stax/pull/89))
- Fix the homepage link to deployment ordering documentation. ([#89](https://github.com/GEBITSolutions/stax/pull/89))
- Add guides for second-environment deployments, deployment troubleshooting, and understanding STAX runs. ([#90](https://github.com/GEBITSolutions/stax/pull/90))

## Release 1.16.3

Merged PRs: 84

### Changes

- Fix `pr-yamllint.yml` failures in repositories without `configs/`. ([#84](https://github.com/GEBITSolutions/stax/pull/84))

## Release 1.16.2

Merged PRs: 72, 82

### Changes

- Remove Copilot workflow migration guidance from the release notes documentation. ([#72](https://github.com/GEBITSolutions/stax/pull/72))

### Merged without release notes

- Build Zensical sites to an app_location outside docs_path and keep SWA IP whitelists ([#82](https://github.com/GEBITSolutions/stax/pull/82))

## Release 1.16.1

Merged PRs: 81

### Merged without release notes

- fix(ansible): accept release tags as source-check actions-version ([#81](https://github.com/GEBITSolutions/stax/pull/81))

_No release notes recorded for 1.16.1._

## Release 1.16.0

Merged PRs: 79

### Merged without release notes

- feat(ansible): add the ansible stack type ([#79](https://github.com/GEBITSolutions/stax/pull/79))

_No release notes recorded for 1.16.0._

## Release 1.15.0

Merged PRs: 78

### Changes

- Add Azure `deploy` defaults: `state_container_name=<customer_id>-tfstate`, `dns_zone_name=GitHub Environment`, and `state_resource_group_name=resource_group_name`. ([#78](https://github.com/GEBITSolutions/stax/pull/78))

## Release 1.14.0

Merged PRs: 76

### Changes

- Change `public_cloud_flag` to optional, defaulting to `true` while preserving explicit `false` values. ([#76](https://github.com/GEBITSolutions/stax/pull/76))

## Release 1.13.0

Merged PRs: 75

### Changes

- Add optional BuildKit builds for `docker-build-push` stacks using `builder: buildkit` and `buildkit_address`. ([#75](https://github.com/GEBITSolutions/stax/pull/75))

## Release 1.12.1

Merged PRs: 74

### Changes

- Fix unnecessary cloud credential requirements for `docker-build-push`-only stack filters. ([#74](https://github.com/GEBITSolutions/stax/pull/74))
- Fix mixed Docker and Packer/OpenTofu filters rejecting valid per-stack AWS credential mappings. ([#74](https://github.com/GEBITSolutions/stax/pull/74))

## Release 1.12.0

Merged PRs: 73

### Changes

- Add optional `platforms` lists for `docker-build-push` stacks, retaining `linux/amd64` by default. ([#73](https://github.com/GEBITSolutions/stax/pull/73))

## Release 1.11.0

Merged PRs: 66, 68, 71

### Changes

- Deprecate `a-wf-copilot-generate-release-notes.yml` ahead of next-major removal; use `a-wf-release-notes.yml` instead. ([#66](https://github.com/GEBITSolutions/stax/pull/66))
- Add a deprecation warning on every Copilot release-notes workflow run. ([#66](https://github.com/GEBITSolutions/stax/pull/66))
- Add release-note runs to Deployments with pull-request links and configurable `environment` (default `release-notes`). ([#68](https://github.com/GEBITSolutions/stax/pull/68))
- Change breaking-change release notes to explain affected behavior before required user actions. ([#71](https://github.com/GEBITSolutions/stax/pull/71))

## Release 1.10.0

Merged PRs: 67, 70

### 💥 Breaking Changes

- Set checkout `fetch-depth: 0` and review release expectations for merged maintenance branches. ([#70](https://github.com/GEBITSolutions/stax/pull/70))

### Changes

- Add merged pull-request notes to `CHANGELOG.md` and release bodies, breaking changes first. ([#67](https://github.com/GEBITSolutions/stax/pull/67))
- Add existing JSON and `Unreleased` notes to the next release once. ([#67](https://github.com/GEBITSolutions/stax/pull/67))
- Add `actions-repository` and `actions-version` inputs to `a-wf-release.yml` and `a-wf-release-prepare.yml`. ([#67](https://github.com/GEBITSolutions/stax/pull/67))
- Fix `a-wf-release-notes.yml` loading scripts from `main` instead of its release. ([#67](https://github.com/GEBITSolutions/stax/pull/67))
- Fix missed release bumps from feature and fix commits brought in through merges. ([#70](https://github.com/GEBITSolutions/stax/pull/70), closes [#69](https://github.com/GEBITSolutions/stax/issues/69))
- Change release calculations to use the highest reachable version without recounting released hotfixes. ([#70](https://github.com/GEBITSolutions/stax/pull/70))
- Fix action failures with the default `log_order` setting. ([#70](https://github.com/GEBITSolutions/stax/pull/70))
- Change shallow checkouts to fail explicitly instead of calculating potentially incorrect versions. ([#70](https://github.com/GEBITSolutions/stax/pull/70))

### 🚀 New Features
  - Add the reusable workflow `a-wf-release-notes.yml`: a sandboxed agent writes a plain-English release note with a breaking-change line and links to the pull request and closed issues into a `Release notes` section of each pull-request description, refreshed on every push. It works with any OpenAI Responses-compatible endpoint (`model`, secrets `llm-base-url` and `llm-api-key`); the agent runs on an isolated network and never receives the real key. See [Release notes](https://stax.az.gebit.cloud/latest/release-notes/).
  - Release preparation (`a-wf-release-prepare.yml`, `a-wf-release.yml`) collects the release-notes sections of pull requests merged since the previous tag into `CHANGELOG.md` and the release body, breaking changes first, and lists pull requests without a note. For one transition release it also reads `release-ready/release-notes/*.json` and folds a hand-written `## Unreleased` section in. New inputs `actions-repository` and `actions-version` select the STAX scripts.
  - Add reusable PR checks for branch names, conventional commit subjects, actionlint, YAML lint and deploy config validation. Consumers call the versioned STAX workflows instead of fetching scripts or schemas from raw URLs.
  - Add allowlisted deployment/stack `credentials` maps with keywise stack overrides and strict `gh.secret.*` / `secret_backend.secret.*` resolution. Terraform and Packer mask and export only their mapped credentials; missing mappings retain legacy behavior, while missing mapped secrets fail without fallback. Resolved static AWS keys work alongside Key Vault OIDC (#55). CLI Key Vault credential validation reads `REPO_KEYSTORE_KEY_VAULT_URL` from its environment; setup validates the effective selected stack maps.
  - Add `deployment.secret_backend: keyvault | gh` (default `gh`) with per-stack overrides and `secret_backend.secret.<key>` references. Azure Key Vault references use the Environment's `REPO_KEYSTORE_KEY_VAULT_URL` and existing `<env>---<key>` naming; missing or empty secrets fail without backend fallback, including during destroy. `gh.secret.*` remains GitHub-only, and existing implicit stack/config/global references are unchanged. The previous Azure selector `vault` is reserved and rejected; use `keyvault` instead.
  - Packer Hetzner stacks accept `hetzner.token: secret_backend.secret.<key>` or `gh.secret.<key>`. Tokens resolve and are masked before preflight; unset tokens retain the `HCLOUD_TOKEN` Environment-secret path, and dry runs use a placeholder without contacting the vault. Setup rejects effective `keyvault` backends without a Key Vault URL; Terraform plan/apply jobs permit Key Vault OIDC.
  - Move Packer Hetzner token resolution into `.github/scripts/packer-hcloud-token.mjs` under ADR 0001 and test the module directly. Load it after the standard `Checkout Actions` step and before preflight, without a separate pre-checkout deletion step. Trust the caller-supplied actions repository/ref; let `actions/checkout` resolve it and supply `actions_sha` from its commit output. Output transfer uses the same repository and commit.
  - Packer stacks accept optional `scan` hooks (`trivy`, `lynis`, `goss`). When configured, STAX materialises `.stax/scan/run.sh` and runs it on the build VM before the image is captured; a failing hook fails `packer build` so Azure Gallery and Hetzner do not publish. Off by default.
  - Packer stacks accept `build_target`: `azure` (the default, unchanged Compute Gallery publish), `hetzner` (labelled snapshots with `keep_last` retention) and `aws` (reserved; the workflow rejects it). Normalized outputs are `image_id`, `image_ref`, `build_target`, `version`, `labels` and `git_sha`.
  - Top-level Gallery fields remain deprecated aliases of `azure.*`. Existing Packer stacks that pass those fields as inputs keep the same var-file and still publish `image_id`.

### 🐞 Bugfixes
  - 1.7.0 mapped secrets explicitly from a-wf-deploy-levels.yml into a-wf-deploy-stack.yml. An explicit mapping on any hop hides environment secrets and custom repository secrets from the stack workflows, so `stack.<id>.secret.*` and `gh.secret.<custom>` inputs failed with "Value not found" in repos without a keystore. The levels now pass `secrets: inherit`; cross-org callers still map secrets into a-wf-deploy-levels.yml by name.

### 📝 Documentation
  - Add the guides Your first config, Running a deployment and Passing values between stacks.
  - Mark Helm and Kubernetes manifest stacks as planned; they are not supported yet.
  - Use neutral `base-image` names in the Packer Hetzner example of the docs, the schema examples and `examples/packer/`; the example config is now `examples/packer/hetzner.yaml`.
  - Remove an upgrade note from Configuration that the changelog already covers.

## Release 1.5.0

Merged PRs: 37

### 🚀 New Features
  - Add the reusable workflow a-wf-deploy-state.yml: it deploys the Terraform/OpenTofu state backend described by a state config (Azure resource group, storage account and optional private container, or an S3 bucket including S3-compatible endpoint options). Call a-wf-setup-ci.yml with config-profile: state first and pass its env and default-location outputs. setup's dry-run (default true) only plans without cloud access; destroy is rejected.
  - Add the config-profile input to a-wf-setup-ci.yml. config-profile: state requires only cloud and the backend fields, makes state_container_name optional, and rejects configs that define stacks.
  - Add location and create-container inputs to a-wf-setup-state.yaml, so a storage account can be deployed before any container and in a chosen location.

### 🐞 Bugfixes
  - a-wf-setup-state.yaml created and updated storage accounts with anonymous blob access allowed; it now disables it and creates containers private.
  - a-wf-setup-state.yaml logged an error but continued when the storage account existed in another resource group; the run now fails.

### 💥 Breaking Changes
  - a-wf-setup-state.yaml now disables anonymous blob access on every Azure storage account it touches, including existing accounts. Anything reading public blobs from a state account loses that access.

### 📝 Documentation
  - Document state configs, a-wf-deploy-state.yml and the deployed resources on the Backends page; correct the claim that setup rejects configs without stacks.

## Release 1.4.0

Merged PRs: 36

### 🚀 New Features
  - Support custom AWS endpoints and S3-compatible storage such as Wasabi or MinIO for Terraform/OpenTofu stacks with the optional deployment fields aws_endpoint_url, aws_endpoint_url_s3, aws_endpoint_url_sts, aws_endpoint_url_iam, aws_s3_compatible, aws_skip_sts_check, state_use_lockfile and state_use_path_style (or the matching GitHub variables). The endpoints apply only to the Terraform steps of the action.
  - Validate the new fields in the schema and with stax validate config: endpoints must be https URLs without credentials, booleans must be true or false, and non-default values are rejected for clouds other than aws.
  - Add S3-compatible mode and a read-only dry_run input to the setup-state workflow for cloud: aws.

### 🐞 Bugfixes
  - Disable state locking for plans when no-lock is true. The plan step passed a bare -lock (meaning -lock=true), so dry-run plans still acquired the state lock.
  - Skip Infracost setup, breakdown and report uploads when INFRACOST_API_KEY is unset, so plans no longer log a fake Error: INFRACOST_API_KEY is not set.
  - Wait for final Jobs API conclusions in E2E job assertions instead of failing when completed dependency jobs are briefly still reported as running.

### 📝 Documentation
  - Document S3-compatible backends (Wasabi, MinIO), the OIDC limitation and the lockfile caveat.

## Release 1.3.3

Merged PRs: 34

### 🐞 Bugfixes
  - Honor stack if conditions even when no stack filter is supplied, including deployments where every selected stack is excluded (issue: #28).
  - Remove inserted spaces from Terraform and OpenTofu plan artifact names (issue: #29).
  - Forward actions-repository to Terraform/OpenTofu, script and SWA stack workflows so custom framework repositories are respected (issue: #30).

### 💥 Breaking Changes
  - Deployment behavior change: unfiltered deployments now skip stacks whose if condition evaluates false. Previously those conditions were ignored without a stack filter. Review existing conditions before upgrading; if every selected stack is excluded, no stacks are deployed.
  - Plan artifact names no longer contain spaces between the provider, stack and location components. Update artifact downloads that match the previous spaced names.