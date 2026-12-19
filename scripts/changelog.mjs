#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SECTIONS = { Features: 'features', Fixes: 'fixes' };

export function noteItems(markdown) {
  const items = { features: [], fixes: [] };
  let section = null;
  for (const line of (markdown ?? '').split(/\r?\n/)) {
    if (/^## /.test(line) || line.startsWith('<!--')) break;
    const heading = /^### (.+?)\s*$/.exec(line);
    if (heading) section = SECTIONS[heading[1]] ?? null;
    else if (section && line.startsWith('- ')) {
      items[section].push(line.slice(2).trim());
    }
  }
  return items;
}

export function buildChangelog(current, published, limit = 30) {
  const previous = published
    .filter((r) => !r.draft && !r.prerelease && r.tag_name !== current.tag)
    .map((r) => ({
      version: r.tag_name.replace(/^v/, ''),
      date: (r.published_at ?? r.created_at ?? '').slice(0, 10),
      ...noteItems(r.body),
    }));
  const releases = [
    {
      version: current.tag.replace(/^v/, ''),
      date: current.date,
      ...noteItems(current.notes),
    },
    ...previous,
  ]
    .slice(0, limit)
    .filter((r) => r.features.length > 0 || r.fixes.length > 0);
  return { releases, more: published.length >= limit };
}

export function main(argv, now = new Date()) {
  const [version, notesFile, releasesFile] = argv;
  const changelog = buildChangelog(
    {
      tag: `v${version}`,
      date: now.toISOString().slice(0, 10),
      notes: readFileSync(notesFile, 'utf8'),
    },
    JSON.parse(readFileSync(releasesFile, 'utf8')),
  );
  console.log(JSON.stringify(changelog));
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
