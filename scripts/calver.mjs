#!/usr/bin/env node
// CalVer (YYYY.MM.MICRO) release helper. Pure Node, no dependencies.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const VERSION_RE = /^(\d{4})\.(0[1-9]|1[0-2])\.(0|[1-9]\d*)$/;
const TAG_RE = /^v(\d{4})\.(0[1-9]|1[0-2])\.(0|[1-9]\d*)$/;

export function isCalVer(version) {
  return VERSION_RE.test(version);
}

/** Next version for the UTC month of `date`, given existing tag names. */
export function nextVersion(tags, date) {
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  let max = -1;
  for (const tag of tags) {
    const m = TAG_RE.exec(tag.trim());
    if (m && m[1] === year && m[2] === month) max = Math.max(max, Number(m[3]));
  }
  return `${year}.${month}.${max + 1}`;
}

/** Returns an error message, or null when version matches the tag. */
export function checkTag(tag, version) {
  if (!isCalVer(version)) {
    return `package.json version "${version}" is not YYYY.MM.MICRO`;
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

/** Markdown section for one release from commit subjects. */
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

/** Prepends a section after the "# Changelog" title; no-op if `version` already has a heading. */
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

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

function listTags() {
  const out = git('tag', '--list', 'v*');
  return out ? out.split('\n') : [];
}

function commitsSince(lastTag) {
  const range = lastTag ? [`${lastTag}..HEAD`] : [];
  const out = git('log', ...range, '--no-merges', '--format=%s');
  return out ? out.split('\n') : [];
}

function lastTagOf(tags) {
  const sorted = tags
    .filter((t) => TAG_RE.test(t))
    .sort((a, b) => {
      const pa = a.slice(1).split('.').map(Number);
      const pb = b.slice(1).split('.').map(Number);
      return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
    });
  return sorted.at(-1) ?? null;
}

function main(argv) {
  const pkgUrl = new URL('../package.json', import.meta.url);
  const pkg = JSON.parse(readFileSync(pkgUrl, 'utf8'));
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
  const now = new Date();
  const tags = listTags();
  const version = nextVersion(tags, now);
  if (!argv.includes('--prepare')) {
    console.log(version);
    return 0;
  }
  const subjects = commitsSince(lastTagOf(tags));
  pkg.version = version;
  writeFileSync(pkgUrl, `${JSON.stringify(pkg, null, 2)}\n`);
  const logUrl = new URL('../CHANGELOG.md', import.meta.url);
  let current = '# Changelog\n\n';
  try {
    current = readFileSync(logUrl, 'utf8');
  } catch {}
  const section = formatChangelog(version, now, subjects);
  writeFileSync(logUrl, prependSection(current, section, version));
  console.log(version);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
