import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const actions = [
  'get-next-version-typescript-action',
  'gh-convert-stack-inputs',
  'gh-data-transfer/v2',
];

// Minimum patched minor and patch for each affected major (GHSA-2883-xcg3-v3hh).
const patched = { 3: [15, 2], 4: [3, 2] };

for (const action of actions) {
  test(`${action} locks no js-yaml versions affected by GHSA-2883-xcg3-v3hh`, () => {
    const lockfile = new URL(`../../.github/actions/${action}/package-lock.json`, import.meta.url);
    const { packages } = JSON.parse(readFileSync(lockfile, 'utf8'));
    const affected = [];

    for (const [path, { version }] of Object.entries(packages)) {
      if (!/(^|\/)node_modules\/js-yaml$/.test(path)) continue;
      const [major, minor, patch] = version.split(/[.+]/).map(Number);
      const minimum = patched[major];
      if (!minimum) continue;
      const [minMinor, minPatch] = minimum;
      if (!(minor > minMinor || (minor === minMinor && patch >= minPatch))) {
        affected.push(`${path}@${version}`);
      }
    }

    assert.deepEqual(affected, []);
  });
}
