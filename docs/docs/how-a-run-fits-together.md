# How a STAX run fits together

When you start **Deploy**, you pick the config and GitHub Environment. STAX resolves the settings, works out the dependency order, then runs the stacks as jobs.

```text
Deploy inputs: config, GitHub Environment, run options
  ↓
Setup CI/CD: resolve deployment settings and work out dependency order
  ↓
Stack jobs: run in layers, subject to GitHub Environment protection rules
  ├─ Infrastructure stacks read state from their backend.
  └─ Consumer stacks read published values from the configured output store.
```

### Order tells you when; a reference tells you what

In Shop API, `stack.producer.var.endpoint` puts Producer in an earlier layer and tells STAX where to get the endpoint. **Running first does not guarantee publishing.** A dry run doesn’t store Producer’s output, so Consumer reads the last stored value. If there hasn’t been a real deployment to publish it yet, Consumer cannot resolve the reference even though the order is correct. [Deploy two dependent stacks](deploy-two-dependent-stacks.md) lets you observe both outcomes.

### State and outputs answer different questions

**Infrastructure state** answers “what does OpenTofu already manage?” **Published outputs** answer “what value can another stack use?” When a plan can’t initialize, look at its backend. When a consumer can’t resolve an endpoint, look at the output store. [Deploy to a second environment](second-environment.md) shows why you need to verify the two boundaries separately.

To see the pieces in action, start with [Your first config](your-first-config.md). To find a run option or interpret the summary, see [Running a deployment](running-a-deployment.md).
