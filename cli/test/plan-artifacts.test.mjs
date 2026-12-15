import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import YAML from 'yaml';

const path = new URL('../../.github/actions/terraform_action/v2.0/action.yaml', import.meta.url);
const { runs: { steps } } = YAML.parse(readFileSync(path, 'utf8'));
const enabled = "inputs.upload-plan-artifact == 'true'";

test('disabling plan artifacts prevents publishing plan-derived files', () => {
  const uploads = steps.filter(s => s.with?.operation === 'upload' && s.with.name.includes('plan-artifacts-name'));
  assert.equal(uploads.length, 10);
  for (const step of uploads) assert.ok(step.if.includes(enabled), step.name);
});

test('disabling plan artifacts does not export the plan to other reporting paths', () => {
  for (const name of ['plantostring', 'plantosummary']) {
    assert.ok(steps.find(s => s.id === name).if.includes(enabled), name);
  }
  assert.ok(steps.find(s => s.name === 'Generate Infracost diff').if.includes(enabled));
});

test('the plan, apply, and Checkov gating remain independent of artifact publication', () => {
  for (const step of steps.filter(s => ['plan', 'tf-apply', 'checkov'].includes(s.id) || s.name === 'Chekov Summary')) {
    assert.ok(!step.if.includes('upload-plan-artifact'), step.name);
  }
});
