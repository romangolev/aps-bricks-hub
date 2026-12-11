import { describe, expect, it } from 'vitest';
import { migrateLegacyStorage } from './legacyStorage.js';
import { memoryAdapter } from './storageAdapter.js';

describe('migrateLegacyStorage', () => {
  it('moves bsh keys to abh in both areas and removes the old ones', () => {
    const adapter = memoryAdapter();
    adapter.set('local', 'bsh.layout.v2', '{"a":1}');
    adapter.set('local', 'bsh-settings-v1', '{"theme":"light"}');
    adapter.set('session', 'bsh.snapshot.v1', 'x');
    migrateLegacyStorage(adapter);
    expect(adapter.get('local', 'abh.layout.v2')).toBe('{"a":1}');
    expect(adapter.get('local', 'abh-settings-v1')).toBe('{"theme":"light"}');
    expect(adapter.get('session', 'abh.snapshot.v1')).toBe('x');
    expect(adapter.keys('local').filter((k) => k.startsWith('bsh'))).toEqual(
      [],
    );
    expect(adapter.keys('session')).toEqual(['abh.snapshot.v1']);
  });

  it('keeps a value that already exists under the new key', () => {
    const adapter = memoryAdapter();
    adapter.set('local', 'bsh.saved.v1', 'old');
    adapter.set('local', 'abh.saved.v1', 'new');
    migrateLegacyStorage(adapter);
    expect(adapter.get('local', 'abh.saved.v1')).toBe('new');
    expect(adapter.get('local', 'bsh.saved.v1')).toBeNull();
  });

  it('leaves unrelated keys alone and is safe to run twice', () => {
    const adapter = memoryAdapter();
    adapter.set('local', 'other.key', '1');
    adapter.set('local', 'bshx', '2');
    adapter.set('local', 'bsh.pane.dashboard.v1', '3');
    migrateLegacyStorage(adapter);
    migrateLegacyStorage(adapter);
    expect(adapter.get('local', 'other.key')).toBe('1');
    expect(adapter.get('local', 'bshx')).toBe('2');
    expect(adapter.get('local', 'abh.pane.dashboard.v1')).toBe('3');
  });

  it('keeps the old key when the copy cannot be written', () => {
    const base = memoryAdapter();
    base.set('local', 'bsh.saved.v1', 'precious');
    const full = { ...base, set: () => false };
    migrateLegacyStorage(full);
    expect(full.get('local', 'bsh.saved.v1')).toBe('precious');
    expect(full.get('local', 'abh.saved.v1')).toBeNull();
  });
});
