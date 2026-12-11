import { isRecord } from '../../shared/guards.js';
import type { MessageId } from '../i18n/en.js';
import { translateNow } from '../i18n/i18n.js';
import { APP_KEYS, defineRecord } from '../storage.js';
import { parseShortcut } from './shortcuts.js';

export interface ViewerShortcut {
  command: string;
  keys: string;
  label: string;
}

function shortcut(
  command: string,
  keys: string,
  label: MessageId,
): ViewerShortcut {
  return {
    command,
    keys,
    get label() {
      return translateNow(label);
    },
  };
}

export const DEFAULT_VIEWER_SHORTCUTS: readonly ViewerShortcut[] = [
  shortcut('viewer.isolate', 'i', 'command.viewer.isolate'),
  shortcut('viewer.hide', 'h', 'command.viewer.hide'),
  shortcut('viewer.showAll', 'shift+h', 'command.viewer.showAll'),
  shortcut('viewer.invertSelection', 'mod+i', 'command.viewer.invertSelection'),
  shortcut('viewer.undoPaint', 'mod+z', 'command.viewer.undoPaint'),
  shortcut('viewer.redoPaint', 'mod+shift+z', 'command.viewer.redoPaint'),
  shortcut('viewer.paint', 'mod+alt+b', 'command.viewer.paint'),
  shortcut('viewer.resetPaint', 'mod+alt+shift+r', 'command.viewer.resetPaint'),
];

export const RESERVED_SHORTCUTS: readonly string[] = [
  'mod+k',
  'mod+alt+t',
  'mod+alt+p',
  'mod+alt+l',
];

const COMMANDS = new Set(DEFAULT_VIEWER_SHORTCUTS.map((it) => it.command));
const RESERVED = new Set(RESERVED_SHORTCUTS);
const MODIFIERS = new Set([
  'mod',
  'ctrl',
  'cmd',
  'meta',
  'alt',
  'option',
  'shift',
]);

export function normalizeShortcut(keys: string): string | null {
  const parts = keys
    .toLowerCase()
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  if (new Set(parts).size !== parts.length) return null;
  if (parts.filter((part) => !MODIFIERS.has(part)).length !== 1) return null;
  const normalized = parts.join('+');
  return parseShortcut(normalized) ? normalized : null;
}

export function readViewerShortcutOverrides(
  raw: unknown,
): Record<string, string> {
  const source = isRecord(raw) ? raw : {};
  const effective = new Map(
    DEFAULT_VIEWER_SHORTCUTS.map((shortcut) => [
      shortcut.command,
      shortcut.keys,
    ]),
  );
  const out: Record<string, string> = {};
  for (const shortcut of DEFAULT_VIEWER_SHORTCUTS) {
    const value = source[shortcut.command];
    if (typeof value !== 'string') continue;
    const keys = normalizeShortcut(value);
    if (!keys || RESERVED.has(keys) || keys === shortcut.keys) continue;
    const taken = [...effective.entries()].some(
      ([command, bound]) => command !== shortcut.command && bound === keys,
    );
    if (taken) continue;
    effective.set(shortcut.command, keys);
    out[shortcut.command] = keys;
  }
  return out;
}

export const VIEWER_SHORTCUT_KEYS = defineRecord<Record<string, string>>({
  key: APP_KEYS.preference.viewerKeys,
  initial: {},
  sanitize: readViewerShortcutOverrides,
});

export function viewerShortcuts(
  overrides: Record<string, string> = VIEWER_SHORTCUT_KEYS.read(),
): ViewerShortcut[] {
  return DEFAULT_VIEWER_SHORTCUTS.map((shortcut) => ({
    command: shortcut.command,
    label: shortcut.label,
    keys: overrides[shortcut.command] ?? shortcut.keys,
  }));
}

export function viewerShortcutKeys(command: string): string | undefined {
  return viewerShortcuts().find((shortcut) => shortcut.command === command)
    ?.keys;
}

export type ShortcutCheck =
  | { ok: true; keys: string }
  | {
      ok: false;
      reason: 'unknown' | 'invalid' | 'reserved' | 'taken';
      by?: string;
    };

export function checkViewerShortcut(
  command: string,
  keys: string,
  overrides: Record<string, string> = VIEWER_SHORTCUT_KEYS.read(),
): ShortcutCheck {
  if (!COMMANDS.has(command)) return { ok: false, reason: 'unknown' };
  const normalized = normalizeShortcut(keys);
  if (!normalized) return { ok: false, reason: 'invalid' };
  if (RESERVED.has(normalized)) return { ok: false, reason: 'reserved' };
  const owner = viewerShortcuts(overrides).find(
    (shortcut) => shortcut.command !== command && shortcut.keys === normalized,
  );
  if (owner) return { ok: false, reason: 'taken', by: owner.label };
  return { ok: true, keys: normalized };
}

export function setViewerShortcut(command: string, keys: string): boolean {
  const check = checkViewerShortcut(command, keys);
  if (!check.ok) return false;
  const next = readViewerShortcutOverrides({
    ...VIEWER_SHORTCUT_KEYS.read(),
    [command]: check.keys,
  });
  if (!VIEWER_SHORTCUT_KEYS.write(next)) return false;
  return (next[command] ?? viewerShortcutKeys(command)) === check.keys;
}

export function resetViewerShortcut(command: string): void {
  const overrides = VIEWER_SHORTCUT_KEYS.read();
  if (!(command in overrides)) return;
  const rest = { ...overrides };
  delete rest[command];
  if (Object.keys(rest).length === 0) {
    VIEWER_SHORTCUT_KEYS.remove();
    return;
  }
  VIEWER_SHORTCUT_KEYS.write(rest);
}

export function resetViewerShortcuts(): void {
  VIEWER_SHORTCUT_KEYS.remove();
}
