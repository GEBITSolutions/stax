# Set up your first stateful deployment

Continue with the Shop API sandbox, or start with any repository initialized using `stax init`. Use STAX to run an OpenTofu plan against remote state in Azure Blob Storage or AWS S3. The example uses a built-in OpenTofu resource, so you can verify backend access without planning any cloud resources. You need a repository initialized with `stax init`, and an Azure subscription or AWS account where you can provision or request a sandbox backend.

## Configure cloud sign-in

Create a `dev` GitHub Environment under **Settings → Environments**. Use an identity approved for that environment. For OIDC, configure cloud-side trust for your repository and environment before running the workflow.

| Cloud | GitHub Environment variables | GitHub Environment secrets |
| --- | --- | --- |
| Azure | `ARM_CLIENT_ID`, `ARM_TENANT_ID`, `ARM_SUBSCRIPTION_ID`; `OIDC_ENABLED=true` for OIDC | `ARM_CLIENT_SECRET` if not using OIDC |
| AWS | `OIDC_ENABLED=true` for OIDC | `AWS_ROLE_ARN` for OIDC, or `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` without OIDC |

## Provision the backend first

OpenTofu needs its backend before it can plan: it reads state to find out what it already manages. This state is not the endpoint you published in [the previous guide](deploy-two-dependent-stacks.md). Other stacks read published outputs from an output store; OpenTofu reads infrastructure state from its backend. The Deploy workflow connects to a backend that already exists. Ask your platform team for an existing sandbox backend, or use the [state workflow in Backends](backends.md#deploy-workflow). If you use that workflow, copy its example, set `<ref>` to the same STAX release you use for Deploy, and create a state-only config under `configs/state/` using the [example for your cloud](backends.md#state-configs). Run **Deploy: state backend** for `dev` with **Dry run** off to create it. The identity running that workflow needs permission to provision the backend; the identity running Deploy needs access to read state and acquire and release locks.

- **Azure:** Verify the resource group contains the storage account and the account contains the named blob container. An account-only config does not create the container. With OIDC, grant the deployment identity blob data access (for example, Storage Blob Data Contributor scoped to the container).
- **AWS:** Verify the S3 bucket exists in the configured region. Grant the deployment identity access to the state path and its lock file. AWS S3 lock files are enabled by default; the identity needs permission to create and delete the lock file as well as read it.

## Point the deployment at the backend

In `configs/default.yaml`, use the `deployment` mapping for your cloud. Replace the illustrative names with your own. Keep the backend coordinates identical to the resources you verified above.

### Azure deployment settings

```yaml
deployment:
  project: shop-api
  customer_id: default
  stage: dev
  cloud: azure
  default_location: westeurope
  resource_group_name: rg-hello-dev
  dns_zone_name: example.com
  dns_zone_resource_group_name: rg-dns
  state_resource_group_name: rg-hello-state
  state_storage_account_name: sthellodevstate
  state_container_name: tfstate
```

### AWS deployment settings

```yaml
deployment:
  project: shop-api
  customer_id: default
  stage: dev
  cloud: aws
  default_location: eu-central-1
  state_bucket_name: example-shop-api-tfstate
  state_region: eu-central-1
```

## Add a stack and run a plan

Save this as `infra/state-check/main.tf`:

```hcl
resource "terraform_data" "state_check" {
  input = "shop-api"
}
```

Do not add a backend block. STAX writes the backend configuration from your deployment settings. Replace the `stacks` list in `configs/default.yaml` with:

```yaml
stacks:
  - id: state-check
    name: State check
    type: opentofu
    stack_base_path: infra
    folder: state-check
```

Run `stax validate config` (or `npm run stax -- validate config` for a project-local install), then commit and push. Run **Actions → Deploy** with environment `dev`, config `default`, and **Dry run** on.

In the **State check** job, verify that backend initialization succeeds and the plan shows `1 to add, 0 to change, 0 to destroy` on a fresh state path. The dry run does not apply the plan. If initialization fails, check the account and container or bucket and region first, then verify the runner identity can access the backend and its lock. See [Backends](backends.md) for backend options and [Running a deployment](running-a-deployment.md) for reading the run summary.

Next, [run the same stack in a second environment](second-environment.md) and verify that it uses separate state.
