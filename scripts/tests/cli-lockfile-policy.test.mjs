import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('CLI locks no Vite versions affected by GHSA-p4f5-76q4-ffq7', () => {
  const lockfile = new URL('../../cli/package-lock.json', import.meta.url);
  const { packages } = JSON.parse(readFileSync(lockfile, 'utf8'));
  const affected = [];
  for (const [path, { version }] of Object.entries(packages)) {
    if (!/(^|\/)node_modules\/vite$/.test(path)) continue;
    assert.match(version, /^\d+\.\d+\.\d+$/, `${path} must resolve to a stable version`);
    const [major, minor, patch] = version.split('.').map(Number);
    if (major === 8 && minor === 3 && patch < 7) affected.push(`${path}@${version}`);
  }
  assert.deepEqual(affected, []);
});
