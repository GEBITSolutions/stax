# Diagnose a deployment that didn’t go as expected

Start with the run summary. Confirm the selected config and commit, then open the first job that failed or stopped progressing. Find out how far STAX got before editing the config or rerunning.

| What you see | Where to look first | What to check before rerunning |
| --- | --- | --- |
| No stack jobs appeared | **Setup CI/CD** | If setup failed, read the first error for a missing setting or credential. If setup passed, check the selected config, [stack filter](running-a-deployment.md#choosing-stacks), and [stack conditions](configuration.md#stack-conditions). |
| A job is waiting for approval | The pending job’s GitHub Environment | Confirm you selected the intended environment and check its [protection rules](running-a-deployment.md#approvals-and-protection). A dry run uses the environment too; it doesn’t bypass approval. |
| Consumer cannot read `stack.producer.var.endpoint` | **Consumer**, then **Producer** | On the first dry run there may be no stored output. If a real run already completed, verify that Producer published the expected name and that Consumer reads from the [configured output store](passing-values.md#where-outputs-are-stored). |
| Consumer prints an old endpoint | The run’s **Dry run** setting, then the output store | A dry run reads the last stored value, not what Producer emitted during this run. Check when the value was last published. |
| A Terraform or OpenTofu stack cannot fetch a private repository | **Resolve credentials**, then the checkout or clone log | If resolution failed, check the vault URL, secret name, and identity access. If checkout or clone failed, check repository read access and the ref. See [Use a private repository](configuration.md#use-a-private-repository-from-a-terraform-or-opentofu-stack). |
| OpenTofu fails during initialization | The infrastructure stack’s initialization log | Check that the [backend](backends.md) exists at the configured location and that the runner identity can access it. If the error mentions locking, distinguish an existing lock from a permissions error before acting. |

If Producer is already in an earlier layer but Consumer cannot read its endpoint, adding another dependency won’t help. The order is already correct. Use [the three-run example](deploy-two-dependent-stacks.md#compare-three-runs) to distinguish scheduling from publishing, then fix the output name, storage, or permissions as indicated by the log.
