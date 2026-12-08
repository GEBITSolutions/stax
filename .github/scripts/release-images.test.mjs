import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { REVISION_LABEL, parseImages, revisionsOf, verifyImages } from './release-images.mjs';

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'release-images-'));
  const git = (args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  git(['init', '-q', '-b', 'main']);
  const commit = (path, subject) => {
    writeFileSync(join(dir, path), subject);
    git(['add', path]);
    git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', subject]);
    return git(['rev-parse', 'HEAD']).stdout.trim();
  };
  return { git, commit };
}

const config = (revision) => ({ config: { Labels: revision ? { [REVISION_LABEL]: revision } : {} } });

function registry(images) {
  const calls = [];
  const inspect = (ref, field) => {
    calls.push(ref);
    const [, name, sep, rest] = ref.match(/^ghcr\.io\/o\/r\/([^:@]+)([:@])(.+)$/);
    const image = images[name];
    if (!image) throw new Error(`Command failed\nERROR: ${ref}: not found`);
    if (field === '.Manifest') return { digest: `sha256:${name}` };
    assert.equal(sep + rest, `@sha256:${name}`, 'image config must be read at the checked digest');
    return image;
  };
  return { inspect, calls };
}

const verify = (images, inspect, git, releaseSha) =>
  verifyImages({ images, prefix: 'ghcr.io/o/r', sourceTag: 'latest', releaseSha, inspect, git });

test('parseImages accepts names and source lists and rejects lists that would match everything', () => {
  assert.deepEqual(parseImages('["nats", {"name": "console", "sources": ["console", "Dockerfile"]}]'), [
    { name: 'nats', sources: undefined },
    { name: 'console', sources: ['console', 'Dockerfile'] },
  ]);
  assert.throws(() => parseImages('[{"name": "console", "sources": []}]'), /non-empty array/);
  assert.throws(() => parseImages('["Console"]'), /Invalid image name/);
  assert.throws(() => parseImages('[]'), /non-empty JSON array/);
});

test('revisionsOf reads single images and every platform of an index', () => {
  assert.deepEqual(revisionsOf(config('a')), ['a']);
  assert.deepEqual(revisionsOf({ 'linux/amd64': config('a'), 'linux/arm64': config('a') }), ['a']);
  assert.deepEqual(revisionsOf({ 'linux/amd64': config('a'), 'linux/arm64': config('b') }), ['a', 'b']);
  assert.deepEqual(revisionsOf(config('')), ['']);
});

test('verifyImages accepts builds in the release whose sources are unchanged', () => {
  const { git, commit } = repo();
  const built = commit('app', 'feat: app');
  const release = commit('other', 'docs: unrelated');
  const { inspect } = registry({ app: { 'linux/amd64': config(built), 'linux/arm64': config(built) } });
  assert.deepEqual(verify([{ name: 'app', sources: ['app'] }], inspect, git, release), [
    { name: 'app', ref: 'ghcr.io/o/r/app', digest: 'sha256:app', revision: built, problem: null, verified: true },
  ]);
});

test('verifyImages rejects stale, unmerged, unlabelled and missing images', () => {
  const { git, commit } = repo();
  const stale = commit('app', 'feat: app v1');
  git(['checkout', '-q', '-b', 'topic']);
  const unmerged = commit('topic', 'feat: unmerged');
  git(['checkout', '-q', 'main']);
  const release = commit('app', 'fix: app v2');
  const { inspect } = registry({ app: config(stale), topic: config(unmerged), bare: config('') });
  const problems = verify(
    ['app', 'topic', 'bare', 'gone'].map((name) => ({ name, sources: [name] })),
    inspect,
    git,
    release,
  ).map((r) => r.problem);
  assert.match(problems[0], /sources changed since: \w+ fix: app v2/);
  assert.match(problems[1], /not part of this release/);
  assert.match(problems[2], /carries no org\.opencontainers\.image\.revision label/);
  assert.match(problems[3], /ghcr\.io\/o\/r\/gone:latest cannot be read: ERROR: .*not found/);
});

test('verifyImages pins images without sources to their digest without checking them', () => {
  const { git, commit } = repo();
  const release = commit('app', 'feat: app');
  const { inspect, calls } = registry({ base: config('') });
  const [result] = verify([{ name: 'base' }], inspect, git, release);
  assert.equal(result.problem, null);
  assert.equal(result.verified, false);
  assert.equal(result.digest, 'sha256:base');
  assert.deepEqual(calls, ['ghcr.io/o/r/base:latest']);
});
