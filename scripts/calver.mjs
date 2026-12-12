#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const VERSION_RE = /^(\d{4})\.([1-9]|1[0-2])\.(0|[1-9]\d*)$/;
const TAG_RE = /^v(\d{4})\.([1-9]|1[0-2])\.(0|[1-9]\d*)$/;

export function isCalVer(version) {
  return VERSION_RE.test(version);
}

export function nextVersion(tags, date) {
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1);
  let max = -1;
  for (const tag of tags) {
    const m = TAG_RE.exec(tag.trim());
    if (m && m[1] === year && m[2] === month) max = Math.max(max, Number(m[3]));
  }
  return `${year}.${month}.${max + 1}`;
}

export function checkTag(tag, version) {
  if (!isCalVer(version)) {
    return `package.json version "${version}" is not YYYY.M.MICRO`;
  }
  if (tag.replace(/^v/, '') !== version) {
    return `tag "${tag}" does not match package.json version "${version}"`;
  }
  return null;
}

const GROUPS = [
  ['feat', 'Features'],
  ['fix', 'Fixes'],
  ['perf', 'Performance'],
  ['refactor', 'Refactoring'],
  ['docs', 'Documentation'],
];

export function formatChangelog(version, date, subjects) {
  const buckets = new Map(GROUPS.map(([type]) => [type, []]));
  const other = [];
  for (const subject of subjects) {
    const m = /^(\w+)(?:\([^)]*\))?!?:\s*(.+)$/.exec(subject);
    if (m && buckets.has(m[1])) buckets.get(m[1]).push(m[2]);
    else if (!m || !['chore', 'ci', 'test', 'style', 'build'].includes(m[1])) {
      other.push(subject);
    }
  }
  const day = date.toISOString().slice(0, 10);
  const lines = [`## ${version} (${day})`, ''];
  for (const [type, title] of GROUPS) {
    const items = buckets.get(type);
    if (items.length === 0) continue;
    lines.push(`### ${title}`, '', ...items.map((i) => `- ${i}`), '');
  }
  if (other.length > 0) {
    lines.push('### Other', '', ...other.map((i) => `- ${i}`), '');
  }
  if (lines.length === 2) lines.push('- No user-facing changes.', '');
  return lines.join('\n');
}

export function prependSection(changelog, section, version) {
  if (version) {
    const escaped = version.replace(/\./g, '\\.');
    if (new RegExp(`^## ${escaped}(\\s|$)`, 'm').test(changelog)) {
      return changelog;
    }
  }
  const head = '# Changelog\n\n';
  const body = changelog.startsWith(head)
    ? changelog.slice(head.length)
    : changelog;
  return `${head}${section}\n${body}`;
}

function compare(a, b) {
  const pa = a.replace(/^v/, '').split('.').map(Number);
  const pb = b.replace(/^v/, '').split('.').map(Number);
  return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
}

export function latestTag(tags) {
  return (
    tags
      .map((t) => t.trim())
      .filter((t) => TAG_RE.test(t))
      .sort(compare)
      .at(-1) ?? null
  );
}

export function checkMonotonic(version, tags) {
  const last = latestTag(tags);
  if (last && compare(version, last) < 0) {
    return `version "${version}" is older than the latest tag "${last}"`;
  }
  return null;
}

function readJson(url) {
  return JSON.parse(readFileSync(url, 'utf8'));
}

function serverVersionOf(url) {
  return /APP_VERSION = '([^']*)'/.exec(readFileSync(url, 'utf8'))?.[1] ?? null;
}

export function main(argv, root = new URL('../', import.meta.url)) {
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', cwd: root }).trim();
  const listTags = () => {
    const out = git('tag', '--list', 'v*');
    return out ? out.split('\n') : [];
  };
  const pkgUrl = new URL('package.json', root);
  const lockUrl = new URL('package-lock.json', root);
  const serverUrl = new URL('src/server/version.ts', root);
  const logUrl = new URL('CHANGELOG.md', root);
  const pkg = readJson(pkgUrl);

  const checkIdx = argv.indexOf('--check-tag');
  if (checkIdx !== -1) {
    const error = checkTag(argv[checkIdx + 1] ?? '', pkg.version);
    if (error) {
      console.error(error);
      return 1;
    }
    console.log(`ok: ${pkg.version}`);
    return 0;
  }

  if (argv.includes('--check-version')) {
    const errors = [];
    if (!isCalVer(pkg.version)) {
      errors.push(`package.json version "${pkg.version}" is not YYYY.M.MICRO`);
    }
    if (existsSync(serverUrl) && serverVersionOf(serverUrl) !== pkg.version) {
      errors.push(
        'src/server/version.ts APP_VERSION does not match package.json',
      );
    }
    if (existsSync(lockUrl)) {
      const lock = readJson(lockUrl);
      if (
        lock.version !== pkg.version ||
        lock.packages?.['']?.version !== pkg.version
      ) {
        errors.push('package-lock.json version does not match package.json');
      }
    }
    const order = checkMonotonic(pkg.version, listTags());
    if (order) errors.push(order);
    for (const error of errors) console.error(error);
    if (errors.length > 0) return 1;
    console.log(`ok: ${pkg.version}`);
    return 0;
  }

  const now = new Date();
  const tags = listTags();
  const version = nextVersion(tags, now);
  if (!argv.includes('--prepare')) {
    console.log(version);
    return 0;
  }

  const last = latestTag(tags);
  if (last && Number(git('rev-list', '--count', `${last}..HEAD`)) === 0) {
    console.error(`no commits since ${last}, nothing to release`);
    return 0;
  }
  const range = last ? [`${last}..HEAD`] : [];
  const out = git('log', ...range, '--no-merges', '--format=%s');
  const subjects = out ? out.split('\n') : [];

  let current = '# Changelog\n\n';
  try {
    current = readFileSync(logUrl, 'utf8');
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }

  pkg.version = version;
  writeFileSync(pkgUrl, `${JSON.stringify(pkg, null, 2)}\n`);
  if (existsSync(lockUrl)) {
    const lock = readJson(lockUrl);
    lock.version = version;
    if (lock.packages?.['']) lock.packages[''].version = version;
    writeFileSync(lockUrl, `${JSON.stringify(lock, null, 2)}\n`);
  }
  if (existsSync(serverUrl)) {
    writeFileSync(
      serverUrl,
      readFileSync(serverUrl, 'utf8').replace(
        /APP_VERSION = '[^']*'/,
        `APP_VERSION = '${version}'`,
      ),
    );
  }
  const section = formatChangelog(version, now, subjects);
  writeFileSync(logUrl, prependSection(current, section, version));
  console.log(version);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
