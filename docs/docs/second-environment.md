# Deploy the same project to a second environment

Shop API has a working `dev` plan. Now run the same OpenTofu stack in `staging`, without copying its stack definition. You’ll verify that the staging run uses a separate state location before you trust it with an apply.

## Give staging its own settings

Create a `staging` GitHub Environment and [configure its cloud sign-in](first-stateful-deployment.md#configure-cloud-sign-in). Set any approval rules you need there. Keep selecting the `default` deploy config: the GitHub Environment supplies the settings that differ, while `configs/default.yaml` still defines the stacks and shared values.

Move `stage` out of the config and set the `STAGE` variable to `dev` in the `dev` environment and `staging` in the `staging` environment. Do the same for any other deployment values that differ, such as a resource group. Remove each moved field from the YAML: GitHub variables are a fallback, not an override for a value already set in the selected config. The names match in this example by choice: the **GitHub Environment** supplies credentials and protection rules; **stage** is a value the deployment can use. See [Configuration](configuration.md#supported-fields-and-github-variable-fallback) for the variable names.

## Separate the state before you run

OpenTofu reads its backend to find out what it already manages. For this example, keep dev’s existing backend and provision a different Azure blob container or S3 bucket for staging. Follow [the backend setup steps](first-stateful-deployment.md#provision-the-backend-first) and give the staging identity access to its backend.

- **Azure:** Move `state_container_name` out of the YAML. Set `STATE_CONTAINER_NAME` in each GitHub Environment to its own container. If the storage accounts or their resource groups differ, move those values to environment variables too.
- **AWS:** Move `state_bucket_name` out of the YAML. Set `STATE_BUCKET_NAME` in each GitHub Environment to its own bucket. If the bucket regions differ, move `state_region` to an environment-specific `STATE_REGION` variable as well.

In **Actions → Deploy**, choose `staging`, config `default`, and **Dry run** on. In the run summary, confirm the config and commit. In **State check**, look for successful backend initialization and `1 to add, 0 to change, 0 to destroy` on fresh state. A green plan does not prove isolation: compare the backend coordinates in both environments and make sure no fixed YAML value takes precedence.

If you run the [dependent stacks example](deploy-two-dependent-stacks.md) with the default GitHub output store, the `dev` endpoint is not available in `staging`. A real run must publish it there first. **Infrastructure state and published outputs have separate boundaries**: this guide separates state through backend coordinates, while the default output store separates values by GitHub Environment.
