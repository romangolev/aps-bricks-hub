import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
    expect(calver.checkTag('v2.0.0', '2.0.0')).toMatch(/YYYY\.M\.MICRO/);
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

describe('unpadded months', () => {
  it('increments January and rolls over without padding', () => {
    const jan = new Date(Date.UTC(2027, 0, 5));
    expect(calver.nextVersion(['v2027.1.0'], jan)).toBe('2027.1.1');
    expect(calver.nextVersion(['v2026.12.4'], jan)).toBe('2027.1.0');
  });
  it('rejects zero-padded months', () => {
    expect(calver.isCalVer('2027.01.0')).toBe(false);
    expect(calver.isCalVer('2027.1.0')).toBe(true);
    expect(calver.checkTag('v2027.01.0', '2027.01.0')).toMatch(
      /YYYY\.M\.MICRO/,
    );
    expect(
      calver.nextVersion(['v2027.01.0'], new Date(Date.UTC(2027, 0, 5))),
    ).toBe('2027.1.0');
  });
});

describe('checkMonotonic', () => {
  it('compares against the latest tag', () => {
    expect(calver.checkMonotonic('2026.11.0', ['v2026.12.0'])).toMatch(/older/);
    expect(calver.checkMonotonic('2026.12.0', ['v2026.12.0'])).toBeNull();
    expect(calver.checkMonotonic('2027.1.0', ['v2026.12.5'])).toBeNull();
    expect(calver.checkMonotonic('2026.12.0', [])).toBeNull();
  });
});

describe('main --prepare', () => {
  const dirs: string[] = [];
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' });

  function repo() {
    const dir = mkdtempSync(join(tmpdir(), 'calver-'));
    dirs.push(dir);
    git(dir, 'init', '-q');
    git(dir, 'config', 'user.email', 't@t');
    git(dir, 'config', 'user.name', 't');
    git(dir, 'config', 'commit.gpgsign', 'false');
    mkdirSync(join(dir, 'src/server'), { recursive: true });
    writeFileSync(
      join(dir, 'package.json'),
      `${JSON.stringify({ name: 'x', version: '2026.11.0' }, null, 2)}\n`,
    );
    writeFileSync(
      join(dir, 'package-lock.json'),
      `${JSON.stringify(
        {
          name: 'x',
          version: '2026.11.0',
          packages: { '': { name: 'x', version: '2026.11.0' } },
        },
        null,
        2,
      )}\n`,
    );
    writeFileSync(
      join(dir, 'src/server/version.ts'),
      "export const APP_VERSION = '2026.11.0';\n",
    );
    git(dir, 'add', '.');
    git(dir, 'commit', '-qm', 'feat: first');
    return dir;
  }
  const run = (dir: string, argv: string[]) => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      return {
        code: calver.main(argv, pathToFileURL(`${dir}/`)),
        out: log.mock.calls.map((c) => c[0]),
      };
    } finally {
      vi.restoreAllMocks();
    }
  };
  const read = (dir: string, file: string) =>
    readFileSync(join(dir, file), 'utf8');

  afterEach(() => {
    for (const dir of dirs.splice(0))
      rmSync(dir, { recursive: true, force: true });
  });

  it('updates package.json, lock and server version', () => {
    const dir = repo();
    const { out } = run(dir, ['--prepare']);
    const version = out[0] as string;
    expect(version).toMatch(/^\d{4}\.\d{1,2}\.0$/);
    const lock = JSON.parse(read(dir, 'package-lock.json'));
    expect(JSON.parse(read(dir, 'package.json')).version).toBe(version);
    expect(lock.version).toBe(version);
    expect(lock.packages[''].version).toBe(version);
    expect(read(dir, 'src/server/version.ts')).toContain(`'${version}'`);
    expect(run(dir, ['--check-version']).code).toBe(0);
  });

  it('does not release when there are no commits since the last tag', () => {
    const dir = repo();
    const { out } = run(dir, ['--prepare']);
    git(dir, 'add', '.');
    git(dir, 'commit', '-qm', 'chore(release)');
    git(dir, 'tag', `v${out[0]}`);
    const before = [
      'package.json',
      'package-lock.json',
      'CHANGELOG.md',
      'src/server/version.ts',
    ].map((f) => read(dir, f));
    const second = run(dir, ['--prepare']);
    expect(second.code).toBe(0);
    expect(second.out).toEqual([]);
    const after = [
      'package.json',
      'package-lock.json',
      'CHANGELOG.md',
      'src/server/version.ts',
    ].map((f) => read(dir, f));
    expect(after).toEqual(before);
  });

  it('rethrows non-ENOENT errors reading CHANGELOG.md', () => {
    const dir = repo();
    mkdirSync(join(dir, 'CHANGELOG.md'));
    const before = read(dir, 'package.json');
    expect(() => run(dir, ['--prepare'])).toThrow(/EISDIR/);
    expect(read(dir, 'package.json')).toBe(before);
  });
});
