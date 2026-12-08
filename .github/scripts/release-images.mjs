// Promotes container images to a release version; a-wf-release-images.yml runs the CLI at
// the bottom. Every image is checked before any is tagged, and each is tagged at the
// manifest digest that was checked, so a build pushed meanwhile cannot slip into the release.
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const REVISION_LABEL = 'org.opencontainers.image.revision';

const NAME = /^[a-z0-9]+(?:[._/-][a-z0-9]+)*$/;
const TAG = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;
const COMMIT = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;

export function parseImages(json) {
  const list = JSON.parse(json);
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('images must be a non-empty JSON array');
  }
  return list.map((entry) => {
    const { name, sources } = typeof entry === 'string' ? { name: entry } : (entry ?? {});
    if (typeof name !== 'string' || !NAME.test(name)) {
      throw new Error(`Invalid image name in ${JSON.stringify(entry)}`);
    }
    // An empty list would make `git diff -- <sources>` compare the whole repository.
    if (sources !== undefined
      && (!Array.isArray(sources) || sources.length === 0 || !sources.every((s) => typeof s === 'string' && s !== ''))) {
      throw new Error(`${name}: sources must be a non-empty array of repository paths`);
    }
    return { name, sources };
  });
}

// `imagetools inspect --format '{{json .Image}}'` prints one image config, or for an index a
// map of platform to config (attestations excluded). Returns the distinct revision labels.
export function revisionsOf(image) {
  const configs = 'config' in image || 'rootfs' in image ? [image] : Object.values(image);
  return [...new Set(configs.map((c) => c?.config?.Labels?.[REVISION_LABEL] ?? ''))];
}

// Why an image built from `revisions` must not be released as `releaseSha`; null if it may.
export function checkRevision({ revisions, sources, releaseSha, git }) {
  if (revisions.length > 1) {
    return `its platforms were built from different commits (${revisions.join(', ')})`;
  }
  const revision = revisions[0] ?? '';
  if (!revision) return `carries no ${REVISION_LABEL} label, so its build commit is unknown`;
  if (!COMMIT.test(revision)) return `carries ${REVISION_LABEL}=${revision}, which is not a commit SHA`;
  const short = revision.slice(0, 12);
  if (git(['cat-file', '-e', `${revision}^{commit}`]).status !== 0) {
    return `was built from ${short}, which is not in this repository's history`;
  }
  if (git(['merge-base', '--is-ancestor', revision, releaseSha]).status !== 0) {
    return `was built from ${short}, which is not part of this release (an unmerged branch?)`;
  }
  if (git(['diff', '--quiet', revision, releaseSha, '--', ...sources]).status !== 0) {
    const changes = git(['log', '--format=%h %s', `${revision}..${releaseSha}`, '--', ...sources])
      .stdout.split('\n').filter(Boolean).slice(0, 5).join('; ');
    return `was built from ${short}, but its sources changed since: ${changes || 'see git diff'}`;
  }
  return null;
}

export function verifyImages({ images, prefix, sourceTag, releaseSha, inspect, git }) {
  return images.map(({ name, sources }) => {
    const ref = `${prefix}/${name}`;
    try {
      const { digest } = inspect(`${ref}:${sourceTag}`, '.Manifest');
      if (!sources) return { name, ref, digest, revision: '', problem: null, verified: false };
      const revisions = revisionsOf(inspect(`${ref}@${digest}`, '.Image'));
      const problem = checkRevision({ revisions, sources, releaseSha, git });
      return { name, ref, digest, revision: revisions[0] ?? '', problem, verified: true };
    } catch (error) {
      return { name, ref, problem: `${ref}:${sourceTag} cannot be read: ${error.message.trim().split('\n').pop()}` };
    }
  });
}

export function renderSummary(results, version) {
  return [
    `## Container images tagged ${version}`,
    '',
    '| Image | Digest | Built from |',
    '| --- | --- | --- |',
    ...results.map((r) => `| \`${r.ref}:${version}\` | \`${r.digest}\` | ${r.verified ? `\`${r.revision.slice(0, 12)}\`` : 'not checked'} |`),
    '',
  ].join('\n');
}

function inspect(ref, field) {
  const out = execFileSync('docker', ['buildx', 'imagetools', 'inspect', ref, '--format', `{{json ${field}}}`], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(out);
}

function git(args) {
  return spawnSync('git', args, { encoding: 'utf8' });
}

function main(env) {
  const images = parseImages(env.IMAGES);
  for (const [key, pattern] of [['VERSION', TAG], ['SOURCE_TAG', TAG], ['RELEASE_SHA', /^[0-9a-f]{7,64}$/]]) {
    if (!pattern.test(env[key] ?? '')) throw new Error(`Invalid ${key}: ${env[key]}`);
  }
  const results = verifyImages({
    images,
    prefix: `ghcr.io/${env.GITHUB_REPOSITORY.toLowerCase()}`,
    sourceTag: env.SOURCE_TAG,
    releaseSha: env.RELEASE_SHA,
    inspect,
    git,
  });
  const problems = results.filter((r) => r.problem);
  for (const r of problems) console.log(`::error::${r.name}: ${r.problem}`);
  if (problems.length > 0) {
    console.log(`Nothing was tagged. Build the listed images from ${env.RELEASE_SHA}, then re-run the failed jobs.`);
    process.exitCode = 1;
    return;
  }
  for (const r of results) {
    if (!r.verified) console.log(`::warning::${r.name}: no sources given, tagged without checking its build commit`);
    execFileSync('docker', ['buildx', 'imagetools', 'create', '--tag', `${r.ref}:${env.VERSION}`, `${r.ref}@${r.digest}`], {
      stdio: 'inherit',
    });
  }
  const digests = Object.fromEntries(results.map((r) => [r.name, r.digest]));
  appendFileSync(env.GITHUB_OUTPUT, `digests=${JSON.stringify(digests)}\n`);
  appendFileSync(env.GITHUB_STEP_SUMMARY, renderSummary(results, env.VERSION));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.env);
}
