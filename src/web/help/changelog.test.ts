import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchChangelog, parseChangelog } from './changelog.js';

const release = {
  version: '2026.12.5',
  date: '2026-12-18',
  features: ['add thing'],
  fixes: [],
};

describe('parseChangelog', () => {
  it('keeps valid releases', () => {
    expect(parseChangelog({ releases: [release, { version: 1 }] })).toEqual({
      releases: [release],
      more: false,
    });
  });

  it('rejects anything without releases', () => {
    expect(parseChangelog(null)).toBeNull();
    expect(parseChangelog({ releases: [] })).toBeNull();
    expect(
      parseChangelog({ releases: [{ ...release, date: 'x' }] }),
    ).toBeNull();
  });
});

describe('fetchChangelog', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads the file', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ releases: [release], more: true })),
    );
    expect(await fetchChangelog('/changelog.json')).toEqual({
      releases: [release],
      more: true,
    });
  });

  it('returns null when the file is missing or the SPA fallback answers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    );
    expect(await fetchChangelog('/changelog.json')).toBeNull();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<!doctype html><html></html>')),
    );
    expect(await fetchChangelog('/changelog.json')).toBeNull();
  });
});
