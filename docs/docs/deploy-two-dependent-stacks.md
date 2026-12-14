# Deploy two dependent stacks

Extend [Your first config](your-first-config.md) to publish a value from one script and read it from another. Use the same `dev` GitHub Environment and keep your existing `deployment` mapping. Before you start, [configure an output store](passing-values.md#where-outputs-are-stored) with write access for the workflow. Use stack IDs whose outputs have never been stored in this environment.

## Pass an endpoint to a downstream stack

Shop API’s smoke check would need to know where the API is reachable. To focus on the handoff, the first script publishes a sample URL and the second prints it. Neither script deploys or calls an API.

Save this as `scripts/producer.sh`. It returns a non-secret value named `endpoint` for the `producer` stack:

```bash
#!/usr/bin/env bash
set -euo pipefail
{
  printf '%s\n' 'output_vars={"PRODUCER__ENDPOINT":"https://shop.example.com"}'
  printf '%s\n' 'output_secrets={}'
} >> "$GITHUB_OUTPUT"
```

Save this as `scripts/consumer.sh`. It prints the value STAX passes in the script inputs:

```bash
#!/usr/bin/env bash
set -euo pipefail
eval "${1:-}"
printf 'Consumer received: %s\n' "$endpoint"
```

Replace the `stacks` list in `configs/default.yaml`:

```yaml
stacks:
  - id: producer
    name: Producer
    type: script
    script: scripts/producer.sh
  - id: consumer
    name: Consumer
    type: script
    script: scripts/consumer.sh
    input:
      - stack.producer.var.endpoint
```

The input reference has two jobs: it puts Producer in an earlier layer, and it tells STAX to read Producer’s published `endpoint` before starting Consumer. You do not need a separate `depends_on` entry. **Running first does not guarantee publishing:** a dry run executes Producer but leaves stored outputs unchanged. The next three runs show the difference.

## Compare three runs

Run `stax validate config`, then commit and push. In **Actions → Deploy**, choose environment `dev` and config `default`. Leave **Stack filter** empty for all three runs.

1. **Dry run on, before a real run:** Open the run summary and check that Producer is in an earlier layer than Consumer. Producer runs, but STAX does not store its output. Consumer fails to resolve `stack.producer.var.endpoint` before its script runs. This is expected in a fresh environment.
2. **Dry run off:** Producer's output is stored and Consumer logs `Consumer received: https://shop.example.com`. With the default GitHub store, you can also find `PRODUCER__ENDPOINT` in the `dev` environment variables.
3. **Dry run on again:** Consumer now prints the same message using the stored value. To prove it is not reading the current Producer result, change the string in `producer.sh`, push, and run another dry run. Consumer still prints `https://shop.example.com` until you run a real deployment.

If the real run fails, check Producer's job for output-store write errors before troubleshooting Consumer. See [Passing values between stacks](passing-values.md) for reference syntax and storage options.

Next, [set up your first stateful deployment](first-stateful-deployment.md) to see how infrastructure state differs from the value you just published.
