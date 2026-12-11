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
| `secret_backend` | None | Optional; `gh` (default) or `keyvault`. See [Secrets and credentials](#secrets-and-credentials). |
| `credentials` | None | Optional; maps credential names to secret references. See [Secrets and credentials](#secrets-and-credentials). |

The optional AWS fields target S3-compatible storage such as Wasabi or MinIO; see [Backends](backends.md#s3-compatible-storage). Endpoint URLs must use `https` (`http` only for `localhost`, `127.0.0.1` or `[::1]`) and cannot contain credentials, query strings, fragments, whitespace or backslashes. Setting one of them to a non-default value with another cloud fails the setup.

These requirements apply to stack deployments. A state config, resolved with `config-profile: state`, needs only the backend fields; see [Backends](backends.md).

## Secrets and credentials

Keep secret values out of your config files. Reference them instead, and STAX reads them when a stack runs. Two settings control where references resolve and which credentials a stack receives.

### Choose a secret backend

`secret_backend` selects where `secret_backend.secret.<key>` references are read from:

| Value | Where STAX reads `<key>` |
| --- | --- |
| `gh` (default) | The GitHub Environment secret named `<KEY>` in upper case. |
| `keyvault` | Azure Key Vault, from the secret named `<environment>---<key>`, in lower case with `_` and `.` replaced by `-`. |

Set it once under `deployment`, and override it for a single stack with that stack's own `secret_backend`. A stack's value wins over the deployment value, which wins over the default `gh`. Ansible stacks support only `gh`.

A reference whose secret is missing or empty fails the stack with `Secret <key> is missing or empty in <backend> backend`.

### Set up Key Vault

With `secret_backend: keyvault`, set the GitHub variable `REPO_KEYSTORE_KEY_VAULT_URL` to the vault's HTTPS origin, for example `https://my-vault.vault.azure.net`, without a path. If a stack uses `keyvault` and this variable is empty, setup fails and names the stack.

STAX signs in to the vault with a service principal:

- If the variable `REPO_KEYSTORE_SP_CLIENT_ID` is set, STAX uses that dedicated principal. Also set `REPO_KEYSTORE_SP_TENANT_ID`, and either the secret `REPO_KEYSTORE_SP_CLIENT_SECRET` or the variable `REPO_KEYSTORE_OIDC_ENABLED=true`.
- Otherwise STAX uses the Azure sign-in of the deployment (`ARM_CLIENT_ID`, `ARM_TENANT_ID`, and either `ARM_CLIENT_SECRET` or `OIDC_ENABLED=true`).

The same vault also stores stack outputs; see [Where outputs are stored](passing-values.md#where-outputs-are-stored).

`stax validate config` reads `REPO_KEYSTORE_KEY_VAULT_URL` from your shell environment. If a stack maps credentials through `keyvault` and the variable is not set locally, validation reports `REPO_KEYSTORE_KEY_VAULT_URL is required for keyvault-backed credentials`. Export the variable before you validate.

### Map credentials

Some stack types need tool credentials such as an AWS key or a Hetzner token. Map them under `credentials`. Each key is a credential name, and each value is a reference to the secret that holds it, as `gh.secret.<KEY>` or `secret_backend.secret.<key>`:

```yaml
deployment:
  secret_backend: keyvault
  credentials:
    AWS_ACCESS_KEY_ID: secret_backend.secret.aws_access_key_id
    AWS_SECRET_ACCESS_KEY: secret_backend.secret.aws_secret_access_key

stacks:
  - id: network
    type: opentofu
    folder: network
    credentials:
      INFRACOST_API_KEY: gh.secret.infracost_api_key
```

- STAX accepts only these names: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`, `HCLOUD_TOKEN`, `INFRACOST_API_KEY`, `CI_GITHUB_PAT`, `CI_GITHUB_TOKEN_TERRAFORM` and `TF_PROVIDER_GH_OWNER`. Any other name fails validation.
- A `gh.secret.<KEY>` reference always reads the GitHub Environment. A `secret_backend.secret.<key>` reference reads the effective backend of the stack.
- Mappings under `deployment.credentials` apply to every stack. A stack's own `credentials` are merged over them by name.
- STAX exports each resolved credential to the job as an environment variable with the same name. If a mapped secret is missing, the stack fails; STAX does not fall back to another source.
- Only Terraform, OpenTofu and Packer stacks resolve credentials. Terraform and OpenTofu stacks resolve the AWS, `INFRACOST_API_KEY` and `CI_GITHUB_TOKEN_TERRAFORM` names. Packer stacks resolve `HCLOUD_TOKEN`, and only for a real (not dry-run) Hetzner build.

## Stack conditions

A stack's `if` string is evaluated whether or not a stack filter is supplied. For example, `if: "'{stage}' === 'prod'"` selects the stack only for the production stage. A false condition excludes the stack; if every selected stack is excluded, the deployment plan is empty.
