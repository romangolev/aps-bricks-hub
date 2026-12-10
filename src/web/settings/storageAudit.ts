import type { MessageId } from '../i18n/en.js';
import { formatCount, formatFixed } from '../i18n/format.js';
import { translateNow } from '../i18n/i18n.js';
import {
  ABH_KEYS,
  ABH_PREFIXES,
  FORGET_EVENT,
  forgetPersonal,
  getStorageAdapter,
  isPersonalKey,
  isPreferenceKey,
} from '../storage.js';
import type { StorageArea } from '../storageAdapter.js';
import { readSettings } from './settings.js';

export type StorageKind = 'personal' | 'preference' | 'other';

export interface StorageFamily {
  id: string;
  label: string;
  kind: StorageKind;
  keys: number;
  bytes: number;
}

export interface StorageTotals {
  keys: number;
  bytes: number;
}

export interface StorageReport {
  families: StorageFamily[];
  personal: StorageTotals;
  preference: StorageTotals;
  other: StorageTotals;
  total: StorageTotals;
}

interface FamilyRule {
  id: string;
  label: MessageId;
  kind: StorageKind;
  matches: (key: string) => boolean;
}

const RULES: readonly FamilyRule[] = [
  {
    id: 'layout',
    label: 'storage.layout',
    kind: 'personal',
    matches: (key) =>
      key === ABH_KEYS.personal.layout ||
      key === ABH_KEYS.personal.layoutInstances ||
      key.startsWith(ABH_PREFIXES.pane),
  },
  {
    id: 'workspaces',
    label: 'storage.workspaces',
    kind: 'personal',
    matches: (key) => key === ABH_KEYS.personal.workspaces,
  },
  {
    id: 'models',
    label: 'storage.models',
    kind: 'personal',
    matches: (key) =>
      key.startsWith(ABH_PREFIXES.models) || key === ABH_KEYS.personal.pinned,
  },
  {
    id: 'views',
    label: 'storage.paneViews',
    kind: 'personal',
    matches: (key) =>
      key.startsWith(ABH_PREFIXES.summary) ||
      key.startsWith(ABH_PREFIXES.dashboard),
  },
  {
    id: 'saved',
    label: 'storage.saved',
    kind: 'personal',
    matches: (key) => key === ABH_KEYS.personal.saved,
  },
  {
    id: 'paint',
    label: 'storage.paint',
    kind: 'personal',
    matches: (key) => key.startsWith(ABH_PREFIXES.paint),
  },
  {
    id: 'commands',
    label: 'storage.recentCommands',
    kind: 'personal',
    matches: (key) => key === ABH_KEYS.personal.recentCommands,
  },
  {
    id: 'hints',
    label: 'storage.hints',
    kind: 'personal',
    matches: (key) => key.startsWith(ABH_PREFIXES.hint),
  },
  {
    id: 'settings',
    label: 'storage.appSettings',
    kind: 'preference',
    matches: (key) => key === ABH_KEYS.preference.settings,
  },
  {
    id: 'layout-lock',
    label: 'storage.layoutLock',
    kind: 'preference',
    matches: (key) => key === ABH_KEYS.preference.layoutLocked,
  },
  {
    id: 'tree',
    label: 'storage.documentsView',
    kind: 'preference',
    matches: (key) => key === ABH_KEYS.preference.treeView,
  },
  {
    id: 'topbar',
    label: 'storage.topBar',
    kind: 'preference',
    matches: (key) => key === ABH_KEYS.preference.topbar,
  },
  {
    id: 'snapshot',
    label: 'storage.snapshot',
    kind: 'preference',
    matches: (key) => key === ABH_KEYS.preference.snapshot,
  },
  {
    id: 'notifications',
    label: 'storage.notifications',
    kind: 'preference',
    matches: (key) => key === ABH_KEYS.preference.notifications,
  },
  {
    id: 'command-pins',
    label: 'storage.pinnedCommands',
    kind: 'preference',
    matches: (key) => key === ABH_KEYS.preference.commandPins,
  },
  {
    id: 'tools',
    label: 'storage.toolSettings',
    kind: 'preference',
    matches: (key) => key.startsWith(ABH_PREFIXES.tool),
  },
];

const FALLBACK: Record<StorageKind, MessageId> = {
  personal: 'storage.otherPersonal',
  preference: 'storage.otherPreferences',
  other: 'storage.otherApp',
};

function kindOf(key: string): StorageKind {
  if (isPersonalKey(key)) return 'personal';
  if (isPreferenceKey(key)) return 'preference';
  return 'other';
}

function familyOf(key: string, kind: StorageKind): FamilyRule {
  const known = RULES.find((rule) => rule.kind === kind && rule.matches(key));
  return (
    known ?? {
      id: `${kind}-other`,
      label: FALLBACK[kind],
      kind,
      matches: () => false,
    }
  );
}

function bytesOf(key: string, value: string): number {
  return (key.length + value.length) * 2;
}

const AREAS: readonly StorageArea[] = ['local', 'session'];

export function storageReport(): StorageReport {
  const adapter = getStorageAdapter();
  const families = new Map<string, StorageFamily>();
  const personal: StorageTotals = { keys: 0, bytes: 0 };
  const preference: StorageTotals = { keys: 0, bytes: 0 };
  const other: StorageTotals = { keys: 0, bytes: 0 };
  const total: StorageTotals = { keys: 0, bytes: 0 };
  for (const area of AREAS) {
    for (const key of adapter.keys(area)) {
      if (!key.startsWith('abh')) continue;
      const value = adapter.get(area, key) ?? '';
      const bytes = bytesOf(key, value);
      const kind = kindOf(key);
      const rule = familyOf(key, kind);
      const entry = families.get(rule.id) ?? {
        id: rule.id,
        label: translateNow(rule.label),
        kind,
        keys: 0,
        bytes: 0,
      };
      entry.keys += 1;
      entry.bytes += bytes;
      families.set(rule.id, entry);
      const bucket =
        kind === 'personal'
          ? personal
          : kind === 'preference'
            ? preference
            : other;
      bucket.keys += 1;
      bucket.bytes += bytes;
      total.keys += 1;
      total.bytes += bytes;
    }
  }
  const order = new Map(RULES.map((rule, index) => [rule.id, index]));
  const sorted = [...families.values()].sort(
    (a, b) =>
      (order.get(a.id) ?? RULES.length) - (order.get(b.id) ?? RULES.length) ||
      a.label.localeCompare(b.label),
  );
  return { families: sorted, personal, preference, other, total };
}

export function formatStorageBytes(value: number): string {
  const { language } = readSettings();
  if (value >= 1_000_000)
    return `${formatFixed(value / 1_000_000, 1, language)} MB`;
  if (value >= 1000) return `${formatFixed(value / 1000, 1, language)} KB`;
  return `${formatCount(value, language)} B`;
}

export interface ClearResult {
  keys: number;
  bytes: number;
}

export function clearLocalData({
  preferences,
}: {
  preferences: boolean;
}): ClearResult {
  const report = storageReport();
  forgetPersonal();
  let keys = report.personal.keys;
  let bytes = report.personal.bytes;
  if (preferences) {
    const adapter = getStorageAdapter();
    let removed = 0;
    for (const area of AREAS) {
      for (const key of adapter.keys(area)) {
        if (!isPreferenceKey(key)) continue;
        adapter.remove(area, key);
        removed += 1;
      }
    }
    keys += report.preference.keys;
    bytes += report.preference.bytes;
    if (removed > 0) window.dispatchEvent(new Event(FORGET_EVENT));
  }
  return { keys, bytes };
}
