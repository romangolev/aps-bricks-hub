import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import * as calver from './calver.mjs';

const d = new Date(Date.UTC(2026, 11, 8));

describe('nextVersion', () => {
  it('starts a new month at 0', () => {
    expect(calver.nextVersion(['v2026.11.3'], d)).toBe('2026.12.0');
    expect(calver.nextVersion([], d)).toBe('2026.12.0');
  });
  it('increments within the month', () => {
    expect(
      calver.nextVersion(['v2026.12.0', 'v2026.12.9', 'v2026.12.10'], d),
    ).toBe('2026.12.11');
  });
});

describe('checkTag', () => {
  it('accepts a matching tag', () => {
    expect(calver.checkTag('v2026.12.0', '2026.12.0')).toBeNull();
  });
  it('rejects mismatch and invalid versions', () => {
    expect(calver.checkTag('v2026.12.9', '2026.12.0')).toMatch(
      /does not match/,
    );
    expect(calver.checkTag('v2.0.0', '2.0.0')).toMatch(/YYYY\.MM\.MICRO/);
  });
});

describe('formatChangelog', () => {
  it('groups conventional commits', () => {
    const out = calver.formatChangelog('2026.12.1', d, [
      'feat(ui): add thing',
      'fix: broken',
      'chore: deps',
      'plain subject',
    ]);
    expect(out).toContain('## 2026.12.1 (2026-12-08)');
    expect(out).toContain('### Features\n\n- add thing');
    expect(out).toContain('### Fixes\n\n- broken');
    expect(out).toContain('### Other\n\n- plain subject');
    expect(out).not.toContain('deps');
  });
});

describe('prependSection', () => {
  it('leaves the changelog untouched when the version already has a heading', () => {
    const existing =
      '# Changelog\n\n## 2026.12.0 (2026-12-08)\n\n### Features\n\n- first\n';
    const section = calver.formatChangelog('2026.12.0', d, ['feat: first']);
    expect(calver.prependSection(existing, section, '2026.12.0')).toBe(
      existing,
    );
  });
});
