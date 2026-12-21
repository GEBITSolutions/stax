import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const actions = [
  'get-next-version-typescript-action',
  'gh-convert-stack-inputs',
  'gh-create-deploy-config',
  'gh-data-transfer/v2',
  'gh-resolve-credentials',
];

// Published patched versions and lower bounds for affected release lines.
const policy = new Map([
  ['cross-spawn', ['7.0.0', '7.1.1']], // GHSA-w3gc-668g-rf8f supersedes lower cutoffs
  ['browserslist', ['0.0.0', '4.28.7']], // GHSA-73wf-gq98-2v4g
  ['fast-xml-builder', ['0.0.0', '1.1.7']], // GHSA-5wm8-gmm8-39j9
  ['@azure/msal-node', ['5.0.0', '7.1.0']], // GHSA-xcx6-jx8p-x3h5
]);
const compare = (left, right) => left.localeCompare(right, 'en', { numeric: true });

for (const action of actions) {
  test(`${action} locks no affected workflow dependencies`, () => {
    const lockfile = new URL(`../../.github/actions/${action}/package-lock.json`, import.meta.url);
    const { packages } = JSON.parse(readFileSync(lockfile, 'utf8'));
    const affected = [];
    for (const [path, { version }] of Object.entries(packages)) {
      const rule = policy.get(path.split(/(?:^|\/)node_modules\//).at(-1));
      if (!rule) continue;
      const [minimum, patched] = rule;
      // These lockfiles use stable npm releases; do not accept a prerelease as a fix.
      if (!/^\d+\.\d+\.\d+$/.test(version) ||
          (compare(version, minimum) >= 0 && compare(version, patched) < 0)) {
        affected.push(`${path}@${version}`);
      }
    }
    assert.deepEqual(affected, []);
  });
}
