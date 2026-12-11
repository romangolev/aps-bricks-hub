import { getStorageAdapter } from './storage.js';
import type { StorageAdapter } from './storageAdapter.js';

const LEGACY_PREFIX = 'bsh';
const CURRENT_PREFIX = 'abh';

export function migrateLegacyStorage(
  adapter: StorageAdapter = getStorageAdapter(),
): void {
  for (const area of ['local', 'session'] as const) {
    for (const key of adapter.keys(area)) {
      if (!/^bsh[.-]/.test(key)) continue;
      const next = CURRENT_PREFIX + key.slice(LEGACY_PREFIX.length);
      const value = adapter.get(area, key);
      const needsCopy = value !== null && adapter.get(area, next) === null;
      if (needsCopy && !adapter.set(area, next, value)) continue;
      adapter.remove(area, key);
    }
  }
}
