import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import * as changelog from './changelog.mjs';

const notes =
  '### Features\n\n- add thing (#1)\n\n### Fixes\n\n- broken (#2)\n\n### Documentation\n\n- docs (#3)\n';

describe('noteItems', () => {
  it('keeps only Features and Fixes', () => {
    expect(changelog.noteItems(notes)).toEqual({
      features: ['add thing (#1)'],
      fixes: ['broken (#2)'],
    });
  });

  it('stops at the generated notes', () => {
    const body = `${notes}\n<!-- Release notes generated -->\n## What's Changed\n### Features\n* add thing by @x\n`;
    expect(changelog.noteItems(body).features).toEqual(['add thing (#1)']);
    expect(
      changelog.noteItems("## What's Changed\n### Fixes\n- x\n").fixes,
    ).toEqual([]);
  });
});

describe('buildChangelog', () => {
  const current = { tag: 'v2026.12.5', date: '2026-12-18', notes };
  const release = (tag: string, body: string, extra = {}) => ({
    tag_name: tag,
    published_at: '2026-12-15T18:41:48Z',
    body,
    draft: false,
    prerelease: false,
    ...extra,
  });

  it('puts the current release first and skips empty, draft and duplicate ones', () => {
    const out = changelog.buildChangelog(current, [
      release('v2026.12.5', notes),
      release('v2026.12.4', '### Fixes\n\n- older fix\n'),
      release('v2026.12.3', '### Documentation\n\n- docs only\n'),
      release('v2026.12.2', notes, { draft: true }),
    ]);
    expect(out).toEqual({
      releases: [
        {
          version: '2026.12.5',
          date: '2026-12-18',
          features: ['add thing (#1)'],
          fixes: ['broken (#2)'],
        },
        {
          version: '2026.12.4',
          date: '2026-12-15',
          features: [],
          fixes: ['older fix'],
        },
      ],
      more: false,
    });
  });

  it('caps the list and flags that more releases exist', () => {
    const published = Array.from({ length: 3 }, (_, i) =>
      release(`v2026.11.${i}`, notes),
    );
    const out = changelog.buildChangelog(current, published, 3);
    expect(out.releases.map((r: { version: string }) => r.version)).toEqual([
      '2026.12.5',
      '2026.11.0',
      '2026.11.1',
    ]);
    expect(out.more).toBe(true);
  });
});
