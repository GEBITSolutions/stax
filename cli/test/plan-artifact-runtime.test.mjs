import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';
import YAML from 'yaml';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const action = YAML.parse(readFileSync(join(root, '.github/actions/terraform_action/v2.0/action.yaml'), 'utf8'));
const step = id => action.runs.steps.find(item => item.id === id);
const upload = action.runs.steps.find(item => item.name === 'Upload plan status metadata');
const sentinel = 'INERT_DO_NOT_PUBLISH_8be177f';

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'stax-plan-safety-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  mkdirSync(join(dir, 'stack'));
  const log = join(dir, 'cli.log');
  for (const command of ['terraform', 'tofu']) {
    const executable = join(bin, command);
    writeFileSync(executable, `#!/usr/bin/env bash
set -e
operation="$2"
printf 'command=%s\\n' "$operation" >> "$MOCK_LOG"
for arg in "$@"; do printf 'arg=%s\\n' "$arg" >> "$MOCK_LOG"; done
case "$operation" in
  plan|apply)
    files=0
    for arg in "$@"; do
      case "$arg" in
        -var-file=*)
          file="\${arg#-var-file=}"
          [[ -f "$file" ]] || exit 89
          if [[ "$file" == "$MOCK_RESOLVED_FILE" ]]; then
            grep -Fq "$MOCK_SENTINEL" "$file" || exit 90
            printf 'resolved-inputs=read\\n' >> "$MOCK_LOG"
          fi
          files=$((files + 1))
          printf 'var-file=%s\\n' "$file" >> "$MOCK_LOG"
          ;;
        -out) ;;
        *) if [[ "$previous" == -out ]]; then printf '%s\\n' "$MOCK_SENTINEL" > "$arg"; fi ;;
      esac
      previous="$arg"
    done
    [[ "$files" == 2 ]] || exit 88
    if [[ "$operation" == plan ]]; then exit "$MOCK_PLAN_EXIT"; fi
    ;;
  show) printf '{"resource_changes":[{"change":{"before":"%s","after":"%s"}}]}\\n' "$MOCK_SENTINEL" "$MOCK_SENTINEL" ;;
  *) exit 87 ;;
esac
`);
    chmodSync(executable, 0o755);
  }
  const tfvars = join(dir, 'ordinary inputs.tfvars.json');
  const resolvedDir = mkdtempSync(join(dir, 'resolved-stack-inputs-'));
  const resolved = join(resolvedDir, 'inputs.json');
  writeFileSync(tfvars, JSON.stringify({ normal: 'fixture' }));
  writeFileSync(resolved, JSON.stringify({ private: sentinel }));
  const env = {
    PATH: `${bin}:${process.env.PATH}`, HOME: dir, RUNNER_TEMP: dir,
    GITHUB_OUTPUT: join(dir, 'output'), MOCK_LOG: log, MOCK_RESOLVED_FILE: resolved,
    MOCK_SENTINEL: sentinel, MOCK_PLAN_EXIT: '2',
  };
  return { dir, log, env, tfvars, resolved, close: () => rmSync(dir, { recursive: true, force: true }) };
}

function run(item, f, environment = {}, substitutions = {}) {
  const script = item.run.replace(/\$\{\{([\s\S]*?)\}\}/g, (_match, expression) => {
    const key = expression.trim();
    if (!(key in substitutions)) throw new Error(`Unstubbed workflow expression: ${key}`);
    return substitutions[key];
  });
  const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
    cwd: f.dir, env: { ...f.env, ...environment }, encoding: 'utf8',
  });
  return { ...result, output: result.stdout + result.stderr };
}

function outputs(f) {
  return Object.fromEntries(readFileSync(f.env.GITHUB_OUTPUT, 'utf8').trim().split('\n').map(line => {
    const separator = line.indexOf('=');
    return [line.slice(0, separator), line.slice(separator + 1)];
  }));
}

function enabled(item, context) {
  // Only the simple equality-and-step-outcome conditions used by these two steps.
  return item.if.split('&&').every(clause => {
    const match = clause.trim().match(/^([\w.-]+) == '([^']+)'$/);
    assert.ok(match, `Unsupported composite condition: ${clause}`);
    return context[match[1]] === match[2];
  });
}

function planEnv(f, provider, workDir) {
  return {
    ACTION_DEBUG: 'false', ACTION_CHDIR: join(f.dir, 'stack'), ACTION_IAC_PROVIDER: provider,
    ACTION_CLOUD: 'aws', ACTION_DESTROY: 'false', ACTION_NO_LOCK: '', ACTION_BACKEND_CONFIG: '',
    ACTION_TFVARS_FILE: f.tfvars, RESOLVED_INPUTS_FILE: f.resolved, IAC_WORK_DIR: workDir,
    ACTION_LOCATION: '', ACTION_GH_TOKEN: '', ACTION_GH_OWNER: 'example',
    ACTION_AWS_ENDPOINTS_FILE: '', OVERRIDE_STATE_KEY: '', OVERRIDE_STATE_CONTAINER_NAME: '',
    OVERRIDE_STATE_STORAGE_ACCOUNT_NAME: '', OVERRIDE_STATE_RESOURCE_GROUP_NAME: '',
    OVERRIDE_STATE_BUCKET_NAME: '', OVERRIDE_STATE_REGION: '',
  };
}

function prepare(f) {
  const prepared = run(step('work-files'), f);
  assert.equal(prepared.status, 0, prepared.output);
  const directory = outputs(f).directory;
  assert.ok(directory);
  assert.equal(statSync(directory).mode & 0o777, 0o700);
  writeFileSync(f.env.GITHUB_OUTPUT, '');
  return directory;
}

function plan(f, provider, workDir, exitCode) {
  const result = run(step('plan'), f, { ...planEnv(f, provider, workDir), MOCK_PLAN_EXIT: String(exitCode) }, {
    "inputs.iac-provider == 'opentofu' && 'OpenTofu' || 'Terraform'": provider === 'opentofu' ? 'OpenTofu' : 'Terraform',
    'github.repository': 'example/project',
  });
  assert.equal(result.status, exitCode === 1 ? 1 : 0, result.output);
  assert.equal(outputs(f)['tf-plan-exit-code'], String(exitCode));
  assert.doesNotMatch(result.output, /INERT_DO_NOT_PUBLISH/);
  writeFileSync(f.env.GITHUB_OUTPUT, '');
  return result;
}

function stage(f, provider, exitCode) {
  const result = run(step('plan-metadata'), f, {
    PROVIDER: provider, PLAN_EXIT_CODE: String(exitCode), STACK: 'fixture',
    LOCATION: 'local', SOLUTION: '',
  });
  return { result, metadata: existsSync(f.env.GITHUB_OUTPUT) && readFileSync(f.env.GITHUB_OUTPUT, 'utf8') ? outputs(f) : {} };
}

function assertDelivered(f) {
  const log = readFileSync(f.log, 'utf8');
  assert.match(log, /^command=plan$/m);
  assert.match(log, /^command=apply$/m);
  assert.match(log, new RegExp(`^var-file=${realpathSync(f.tfvars).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.match(log, new RegExp(`^var-file=${f.resolved.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'));
  assert.doesNotMatch(log, /INERT_DO_NOT_PUBLISH/);
  assert.equal(JSON.parse(readFileSync(f.resolved, 'utf8')).private, sentinel);
  assert.equal(log.match(/^resolved-inputs=read$/gm)?.length, 2);
  const commands = log.split('command=').slice(1).filter(command => /^(plan|apply)\n/.test(command));
  assert.equal(commands.length, 2);
  for (const command of commands) {
    assert.ok(command.indexOf(`var-file=${realpathSync(f.tfvars)}`) < command.indexOf(`var-file=${f.resolved}`));
  }
}

test('plan and apply deliver private resolved inputs as var files, while published status excludes them', () => {
  for (const [provider, exitCode] of [['terraform', 2], ['opentofu', 0]]) {
    const f = fixture();
    try {
      assert.equal(step('plan').env.RESOLVED_INPUTS_FILE, '${{ inputs.resolved-inputs-file }}');
      assert.equal(step('tf-apply').env.RESOLVED_INPUTS_FILE, '${{ inputs.resolved-inputs-file }}');
      assert.equal(step('plan').env.IAC_WORK_DIR, '${{ steps.work-files.outputs.directory }}');
      const workDir = prepare(f);
      plan(f, provider, workDir, exitCode);
      assert.equal(readFileSync(join(workDir, 'plan.tfplan'), 'utf8').trim(), sentinel);
      assert.match(readFileSync(join(workDir, 'tfplan.json'), 'utf8'), /INERT_DO_NOT_PUBLISH/);
      const applied = run(step('tf-apply'), f, {
        ...planEnv(f, provider, workDir), ACTION_SOLUTION: '', ACTION_TF_PARALLELISM: '15',
      }, { 'github.repository': 'example/project',
        "inputs.iac-provider == 'opentofu' && 'OpenTofu' || 'Terraform'": provider === 'opentofu' ? 'OpenTofu' : 'Terraform' });
      assert.equal(applied.status, 0, applied.output);
      assert.equal(outputs(f)['exit-code'], '0');
      assertDelivered(f);
      writeFileSync(f.env.GITHUB_OUTPUT, '');
      assert.equal(enabled(step('plan-metadata'), { 'inputs.plan': 'true', 'inputs.upload-plan-artifact': 'true' }), true);
      const { result, metadata } = stage(f, provider, exitCode);
      assert.equal(result.status, 0, result.output);
      assert.equal(enabled(upload, { 'steps.plan-metadata.outcome': 'success' }), true);
      assert.equal(metadata.name, `${provider}-plan-fixture-local`);
      assert.equal(statSync(metadata.directory).mode & 0o777, 0o700);
      assert.deepEqual(readdirSync(metadata.directory), ['plan-status.json']);
      const published = join(metadata.directory, 'plan-status.json');
      assert.equal(upload.with.path, '${{ steps.plan-metadata.outputs.directory }}/plan-status.json');
      assert.deepEqual(JSON.parse(readFileSync(published, 'utf8')), {
        provider, exit_code: exitCode, changes: exitCode === 2,
      });
      assert.doesNotMatch(readFileSync(published, 'utf8'), /INERT_DO_NOT_PUBLISH/);
      const cleaned = run(action.runs.steps.find(item => item.name === 'Remove IaC working files and artifact staging'), f, {
        IAC_WORK_DIR: workDir, METADATA_DIR: metadata.directory, RESOLVED_INPUTS_FILE: f.resolved,
      });
      assert.equal(cleaned.status, 0, cleaned.output);
      for (const path of [workDir, metadata.directory, f.resolved]) assert.equal(existsSync(path), false);
    } finally { f.close(); }
  }
});

test('opt-out never stages metadata; a failed plan cannot yield an uploadable artifact', () => {
  for (const [exitCode, uploadEnabled] of [[2, false], [1, true], [1, false]]) {
    const f = fixture();
    try {
      const workDir = prepare(f);
      plan(f, 'terraform', workDir, exitCode);
      const context = { 'inputs.plan': 'true', 'inputs.upload-plan-artifact': String(uploadEnabled) };
      let outcome = 'skipped';
      if (enabled(step('plan-metadata'), context)) {
        const { result, metadata } = stage(f, 'terraform', exitCode);
        assert.notEqual(result.status, 0);
        assert.deepEqual(metadata, {});
        outcome = 'failure';
      }
      assert.equal(enabled(upload, { 'steps.plan-metadata.outcome': outcome }), false);
      assert.equal(readdirSync(f.dir).filter(name => name.startsWith('stax-plan-metadata.')).length, 0);
      assert.doesNotMatch(readFileSync(f.log, 'utf8'), /INERT_DO_NOT_PUBLISH/);
    } finally { f.close(); }
  }
});

test('Azure OIDC validation reads resolved inputs without echoing private values', () => {
  const validation = action.runs.steps.find(item => item.name === 'Validate OIDC Terraform authentication inputs');
  for (const [resolved, environment, accepted, diagnostic] of [
    [null, {}, true, null],
    [{ DNS_ARM_CLIENT_ID: 'client', DNS_ARM_TENANT_ID: 'tenant', DNS_ARM_SUBSCRIPTION_ID: 'subscription' }, {}, true, null],
    [{ ARM_CLIENT_SECRET: '' }, {}, true, null],
    [{ ARM_CLIENT_SECRET: sentinel }, {}, false, /Terraform variables include client-secret auth keys: ARM_CLIENT_SECRET/],
    [{ DNS_ARM_CLIENT_ID: sentinel }, {}, false, /DNS OIDC provider variables must be supplied together/],
    [null, { ACTION_ARM_CLIENT_SECRET: sentinel }, false, /client-secret auth values are present: input.ARM_CLIENT_SECRET/],
  ]) {
    const f = fixture();
    try {
      if (resolved) writeFileSync(f.resolved, JSON.stringify(resolved));
      const result = run(validation, f, {
        RESOLVED_INPUTS_FILE: resolved ? f.resolved : '', ACTION_ARM_CLIENT_SECRET: '', ...environment,
      }, { 'inputs.oidc-enabled': 'true' });
      assert.equal(result.status, accepted ? 0 : 1, result.output);
      if (diagnostic) assert.match(result.output, diagnostic);
      assert.doesNotMatch(result.output, /INERT_DO_NOT_PUBLISH/);
    } finally { f.close(); }
  }
});
