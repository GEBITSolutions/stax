# Configuration

Which settings will STAX use for a run? First select the deploy config in Actions. STAX then resolves values from the config and, where supported, from GitHub variables. Selecting a GitHub Environment gives the run its environment settings; it does not by itself set `deployment.stage`. For a worked example, see [Your first config](your-first-config.md).

## Deployment context

Put deployment values under the top-level `deployment` mapping in `configs/<name>.yaml`, or set them as GitHub variables. The setup workflow reads this mapping to build the deployment environment. `stax init` lists every required value, each next to its GitHub variable, in one commented `deployment` block of `configs/default.yaml`. `stax init --project shop` additionally writes `deployment.project: shop` live.

```yaml
# configs/default.yaml
deployment:
  project: shop
  customer_id: default
  stage: dev
  cloud: azure
  default_location: northeurope
  public_cloud_flag: true
  resource_group_name: rg-shop-dev
  dns_zone_name: example.com
  dns_zone_resource_group_name: rg-dns
  state_storage_account_name: shopstate
  state_container_name: shop-tfstate
  state_resource_group_name: rg-state
stacks: []
```

```yaml
# configs/prod.yaml
deployment:
  stage: prod
  resource_group_name: rg-shop-prod
  state_container_name: shop-prod-tfstate
stacks: []
```

Selecting `configs/prod.yaml` uses its `stage`, resource group and state container. Supply the remaining required values through GitHub variables or add them to that selected YAML. A config without stacks deploys nothing; the CLI's `validate config --strict` reports it.

The setup workflow reads only the files you select. `configs/default.yaml` is a normal config file: it contributes no values when you select `prod`. The same rule applies to external configuration repositories.

For multiple configs, pass `release_config_filepath: configs/prod.yaml,configs/region.yaml` to the setup reusable workflow. Later selected files override earlier values in the shared run context. The generated Deploy form selects one config by name.

Precedence per field is selected YAML → GitHub variable. An empty string or `null` falls through to the GitHub variable if no other selected file supplies the field; `false` remains an explicit value.

### Supported fields and GitHub variable fallback

| YAML `deployment` field | GitHub variable | Requirement |
|---|---|---|
| `project` | `PROJECT` (`vars.project` also works) | Required |
| `customer_id` | `CUSTOMER_ID` | Required |
| `stage` | `STAGE` | Required |
| `cloud` | `CLOUD` | Required; `azure` or `aws` |
| `default_location` | `DEFAULT_LOCATION` | Required |
| `public_cloud_flag` | `PUBLIC_CLOUD_FLAG` | Optional, defaults to `true`; boolean `true`/`false` or their string forms |
| `resource_group_name` | `RESOURCE_GROUP_NAME` | Required for Azure |
| `dns_zone_name` | `DNS_ZONE_NAME` | Required for Azure; defaults to the GitHub Environment name on every cloud |
| `dns_zone_resource_group_name` | `DNS_ZONE_RESOURCE_GROUP_NAME` | Required for Azure |
| `state_storage_account_name` | `STATE_STORAGE_ACCOUNT_NAME` | Required for Azure |
| `state_container_name` | `STATE_CONTAINER_NAME` | Azure; defaults to `<customer_id>-tfstate` |
| `state_resource_group_name` | `STATE_RESOURCE_GROUP_NAME` | Azure; defaults to `resource_group_name` |
| `state_bucket_name` | `STATE_BUCKET_NAME` | Required for AWS |
| `state_region` | `STATE_REGION` | Required for AWS |
| `aws_endpoint_url` | `AWS_ENDPOINT_URL` | Optional, AWS only; base endpoint for every AWS service |
| `aws_endpoint_url_s3` | `AWS_ENDPOINT_URL_S3` | Optional, AWS only; S3 endpoint for the state backend and the AWS provider |
| `aws_endpoint_url_sts` | `AWS_ENDPOINT_URL_STS` | Optional, AWS only; not supported with `OIDC_ENABLED` |
| `aws_endpoint_url_iam` | `AWS_ENDPOINT_URL_IAM` | Optional, AWS only |
| `aws_s3_compatible` | `AWS_S3_COMPATIBLE` | Optional, AWS only; boolean, default `false` |
| `aws_skip_sts_check` | `AWS_SKIP_STS_CHECK` | Optional, AWS only; boolean, default `false` |
| `state_use_lockfile` | `STATE_USE_LOCKFILE` | Optional, AWS only; boolean, default `true` |
| `state_use_path_style` | `STATE_USE_PATH_STYLE` | Optional, AWS only; boolean, default `false` |

The optional AWS fields target S3-compatible storage such as Wasabi or MinIO; see [Backends](backends.md#s3-compatible-storage). Endpoint URLs must use `https` (`http` only for `localhost`, `127.0.0.1` or `[::1]`) and cannot contain credentials, query strings, fragments, whitespace or backslashes. Setting one of them to a non-default value with another cloud fails the setup.

These requirements apply to stack deployments. A state config, resolved with `config-profile: state`, needs only the backend fields; see [Backends](backends.md).

## Stack conditions

A stack's `if` string is evaluated whether or not a stack filter is supplied. For example, `if: "'{stage}' === 'prod'"` selects the stack only for the production stage. A false condition excludes the stack; if every selected stack is excluded, the deployment plan is empty.

## Use a private repository from a Terraform or OpenTofu stack

Add the repository under `externalRepos` and set the stack's `source_repo` to its alias. If you cannot use a GitHub App token or pass a GitHub secret to the reusable workflow, configure a Key Vault credential as a fallback for both plan and apply. This can help with cross-organization calls, where `secrets: inherit` is not available.

1. Set the GitHub variable `REPO_KEYSTORE_KEY_VAULT_URL` to the vault URL. Store a token with read access to the private repository and grant the workflow's Key Vault identity permission to read the secret. For the reference `EXTERNAL_REPO_TOKEN` below, STAX looks up `<environment>---external-repo-token`, with the GitHub Environment name lowercased and any underscores or dots replaced by hyphens.
2. Merge this snippet into your selected deploy config. Keep your existing `deployment` settings and any unrelated repositories and stacks.

    ```yaml
    externalRepos:
      platform:
        - repoURL: github.com/example-org/platform.git
          targetRevision: main
          token: CI_GITHUB_PAT
    stacks:
      - id: network
        type: opentofu
        folder: network
        source_repo: platform
        source_version: main
        secret_backend: keyvault
        credentials:
          CI_GITHUB_PAT: secret_backend.secret.EXTERNAL_REPO_TOKEN
    ```

3. Run a [dry run](running-a-deployment.md#dry-runs) for `network` in the intended environment. Confirm that credential resolution, source checkout, and the external repository clone succeed, and that the stack reaches planning. To verify the Key Vault fallback itself, run without an eligible App token or a GitHub secret named `CI_GITHUB_PAT` available to the job.

`source_version` selects the revision for the stack source checkout. If omitted, Terraform and OpenTofu use the calling workflow's commit SHA, not `targetRevision`. Set it explicitly for a stack hosted in another repository. `targetRevision` selects the revision for the separate clone under `externalRepos/`. For Terraform and OpenTofu, this clone accepts a branch or tag, not a commit SHA.

### Token selection and credential resolution

For the source checkout and the external repository clone, Terraform and OpenTofu select the first available token in this order:

1. The release GitHub App token, if `use_app_token: true` and the target repository is in the caller's organization.
2. The GitHub secret named by `token` (here, `CI_GITHUB_PAT`), if available to the job.
3. The already resolved credential with that same name.

STAX resolves configured credential mappings **before** checkout. If a mapped secret cannot be read, the job fails at **Resolve credentials**, even if a GitHub secret of the same name is available. The example maps `CI_GITHUB_PAT` only for `network`. To share the mapping as a default, put it under `deployment.credentials` and set `deployment.secret_backend: keyvault` or select that backend on each stack that uses it. Stack-level mappings override deployment defaults by name.

If **Resolve credentials** fails, check the vault URL, the environment-prefixed secret name, and the identity's permission to read it. If checkout or clone fails after credentials resolve, check that the selected token can read the repository and that the relevant `source_version` or `targetRevision` exists.


### Use a different Key Vault token for each repository

For Terraform and OpenTofu on GitHub.com, set `token` to `secret_backend.secret.<KEY>` on each external repository. Set the effective `secret_backend` to `keyvault` for the stack jobs. No `credentials` mapping or GitHub Actions secret is needed:

```yaml
deployment:
  secret_backend: keyvault

externalRepos:
  network:
    - repoURL: github.com/example-org/network-stacks.git
      targetRevision: main
      token: secret_backend.secret.NETWORK_REPO_TOKEN
  platform:
    - repoURL: github.com/another-org/platform-stacks.git
      targetRevision: main
      token: secret_backend.secret.PLATFORM_REPO_TOKEN
```

In the `dev` GitHub Environment, the example reads `dev---network-repo-token` and `dev---platform-repo-token`. Give each token read access only to the repository it serves. The workflow identity needs permission to read the secrets, and OIDC callers need `id-token: write`. Only let trusted workflow refs use that identity.

An eligible App token still takes precedence if requested. Otherwise a missing or unreadable referenced token stops the job before checkout, with no fallback to another credential. Both plan and apply use these references for `source_repo` and for clones under `externalRepos/`. This does not authenticate Terraform module downloads during `init`.
