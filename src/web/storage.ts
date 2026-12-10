import { useCallback, useEffect, useRef, useState } from 'react';
import {
  browserAdapter,
  type StorageAdapter,
  type StorageArea,
} from './storageAdapter.js';

export const ABH_KEYS = {
  personal: {
    layout: 'abh.layout.v2',
    openModels: 'abh.models.open',
    lastSession: 'abh.models.session.v1',
    modelOwner: 'abh.models.owner',
    recentModels: 'abh.models.recent',
    pinned: 'abh.docs.pinned',
    hiddenModels: 'abh.models.hidden',
    modelTints: 'abh.models.tints.v1',
    modelViews: 'abh.models.views.v1',
    hubHint: 'abh.hint.hubs.dismissed.v1',
    setupGuideSeen: 'abh.setup.guide.seen.v1',
    onboardingHints: 'abh.hint.onboarding.v1',
    summaryView: 'abh.summary.view.v1',
    summaryProperties: 'abh.summary.properties.v1',
    summaryAction: 'abh.summary.action.v1',
    dashboardAction: 'abh.dashboard.action.v1',
    dashboardView: 'abh.dashboard.view.v1',
    saved: 'abh.saved.v1',
    recentCommands: 'abh.commands.recent.v1',
    layoutInstances: 'abh.layout.instances.v1',
    workspaces: 'abh.workspaces.v1',
  },
  preference: {
    settings: 'abh-settings-v1',
    layoutLocked: 'abh.layout.locked',
    treeView: 'abh.tree.view',
    snapshot: 'abh.snapshot.v1',
    notifications: 'abh.notify.v1',
    commandPins: 'abh.commands.pinned.v1',
    viewerKeys: 'abh.commands.viewer.keys.v1',
    shareInclude: 'abh.share.v1',
    charts: 'abh.charts.v1',
    topbar: 'abh.topbar.v1',
  },
} as const;

export const ABH_RETIRED_PERSONAL_KEYS: readonly string[] = [
  'abh.summary.scope.v1',
];

export const ABH_PREFIXES = {
  pane: 'abh.pane.',
  paint: 'abh.paint.',
  tool: 'abh.tool.',
  models: 'abh.models.',
  summary: 'abh.summary.',
  dashboard: 'abh.dashboard.',
  hint: 'abh.hint.',
} as const;

export const ABH_PERSONAL_PREFIXES: readonly string[] = [
  ABH_PREFIXES.pane,
  ABH_PREFIXES.paint,
];

export const ABH_PREFERENCE_PREFIXES: readonly string[] = [ABH_PREFIXES.tool];

export const FORGET_EVENT = 'abh:forget';

let adapter: StorageAdapter = browserAdapter;

export function setStorageAdapter(next: StorageAdapter): StorageAdapter {
  const previous = adapter;
  adapter = next;
  return previous;
}

export function getStorageAdapter(): StorageAdapter {
  return adapter;
}

const personalKeys = new Set<string>([
  ...Object.values(ABH_KEYS.personal),
  ...ABH_RETIRED_PERSONAL_KEYS,
]);
const preferenceKeys = new Set<string>(Object.values(ABH_KEYS.preference));

export function isPersonalKey(key: string): boolean {
  return (
    personalKeys.has(key) ||
    ABH_PERSONAL_PREFIXES.some((prefix) => key.startsWith(prefix))
  );
}

export function isPreferenceKey(key: string): boolean {
  return (
    preferenceKeys.has(key) ||
    ABH_PREFERENCE_PREFIXES.some((prefix) => key.startsWith(prefix))
  );
}

export interface Codec<T> {
  encode: (value: T) => string;
  decode: (text: string) => unknown;
}

export const RAW_STRING: Codec<string> = {
  encode: (value) => value,
  decode: (text) => text,
};

const JSON_CODEC: Codec<unknown> = {
  encode: (value) => JSON.stringify(value),
  decode: (text) => JSON.parse(text),
};

export interface RecordSpec<T> {
  key: string;
  initial: T;
  sanitize: (raw: unknown) => T;
  area?: StorageArea;
  codec?: Codec<T>;
  cache?: boolean;
}

export interface PersistedRecord<T> {
  readonly key: string;
  readonly initial: T;
  readonly sanitize: (raw: unknown) => T;
  readonly watch?: readonly string[];
  read(): T;
  has(): boolean;
  write(value: T): boolean;
  remove(): void;
}

type Listener = (value: unknown) => void;

const listeners = new Map<string, Set<Listener>>();

function subscribe(key: string, listener: Listener): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  const active = set;
  active.add(listener);
  return () => {
    active.delete(listener);
  };
}

function notify(key: string, value: unknown): void {
  queueMicrotask(() => {
    for (const listener of [...(listeners.get(key) ?? [])]) listener(value);
  });
}

export function defineRecord<T>(spec: RecordSpec<T>): PersistedRecord<T> {
  const { key, initial, sanitize, area = 'local' } = spec;
  const codec = (spec.codec ?? JSON_CODEC) as Codec<T>;
  let cached: { text: string; value: T } | null = null;
  const decode = (text: string | null): unknown => {
    if (text === null) return undefined;
    try {
      return codec.decode(text);
    } catch {
      return undefined;
    }
  };
  const peek = (): unknown => decode(adapter.get(area, key));
  return {
    key,
    initial,
    sanitize,
    read() {
      if (spec.cache) {
        const text = adapter.get(area, key);
        if (text !== null && cached?.text === text) return cached.value;
        const raw = decode(text);
        if (raw === undefined || text === null) return initial;
        cached = { text, value: sanitize(raw) };
        return cached.value;
      }
      const raw = peek();
      return raw === undefined ? initial : sanitize(raw);
    },
    has: () => peek() !== undefined,
    write(value) {
      const stored = adapter.set(area, key, codec.encode(value));
      if (stored) notify(key, value);
      return stored;
    },
    remove() {
      adapter.remove(area, key);
      notify(key, initial);
    },
  };
}

const familyDrops: Array<() => void> = [];

export interface RecordFamilySpec<T, A> {
  prefix: string;
  keyOf: (arg: A) => string;
  initial: T;
  sanitize: (raw: unknown) => T;
}

export interface RecordFamily<T, A> {
  get(arg: A): PersistedRecord<T>;
  forget(arg: A): void;
}

export function defineRecordFamily<T, A>(
  spec: RecordFamilySpec<T, A>,
): RecordFamily<T, A> {
  if (!ABH_PERSONAL_PREFIXES.includes(spec.prefix)) {
    throw new Error(`Unregistered personal prefix: ${spec.prefix}`);
  }
  const cache = new Map<string, PersistedRecord<T>>();
  familyDrops.push(() => cache.clear());
  const record = (key: string) =>
    cache.get(key) ?? defineRecord({ ...spec, key });
  const keyFor = (arg: A): string => {
    const key = spec.keyOf(arg);
    if (!key.startsWith(spec.prefix)) {
      throw new Error(`Key ${key} is outside prefix ${spec.prefix}`);
    }
    return key;
  };
  return {
    get(arg) {
      const key = keyFor(arg);
      const hit = record(key);
      cache.set(key, hit);
      return hit;
    },
    forget(arg) {
      const key = keyFor(arg);
      record(key).remove();
      cache.delete(key);
    },
  };
}

const forgetHooks: Array<() => void> = [];

export function onForgetPersonal(hook: () => void): void {
  forgetHooks.push(hook);
}

export function forgetPersonal(): void {
  for (const which of ['local', 'session'] as const) {
    for (const key of adapter.keys(which)) {
      if (isPersonalKey(key)) adapter.remove(which, key);
    }
    for (const key of personalKeys) adapter.remove(which, key);
  }
  for (const drop of familyDrops) drop();
  for (const hook of forgetHooks) hook();
  window.dispatchEvent(new Event(FORGET_EVENT));
}

export function usePersisted<T>(
  record: PersistedRecord<T>,
): [T, (next: T | ((prev: T) => T)) => void, () => void] {
  const [value, setState] = useState<T>(() => record.read());
  const valueRef = useRef(value);
  const [seenKey, setSeenKey] = useState(record.key);
  if (seenKey !== record.key) {
    const next = record.read();
    valueRef.current = next;
    setSeenKey(record.key);
    setState(next);
  }
  const setValue = useCallback((next: T) => {
    valueRef.current = next;
    setState(next);
  }, []);
  useEffect(() => {
    const onForget = () => {
      if (isPersonalKey(record.key)) {
        setValue(record.initial);
        return;
      }
      const next = record.read();
      if (JSON.stringify(next) !== JSON.stringify(valueRef.current)) {
        setValue(next);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === record.key ||
        (event.key !== null && record.watch?.includes(event.key))
      ) {
        setValue(record.read());
      }
    };
    const offs = [subscribe(record.key, (next) => setValue(next as T))];
    for (const key of record.watch ?? []) {
      offs.push(
        subscribe(key, () => {
          const next = record.read();
          if (JSON.stringify(next) !== JSON.stringify(valueRef.current)) {
            setValue(next);
          }
        }),
      );
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener(FORGET_EVENT, onForget);
    return () => {
      for (const off of offs) off();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(FORGET_EVENT, onForget);
    };
  }, [record, setValue]);
  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      const resolved =
        typeof next === 'function'
          ? (next as (p: T) => T)(valueRef.current)
          : next;
      setValue(resolved);
      if (!record.write(resolved)) notify(record.key, resolved);
    },
    [record, setValue],
  );
  const reset = useCallback(() => update(record.initial), [update, record]);
  return [value, update, reset];
}
