import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { instanceSettingKey } from './layout/instanceSettings.js';
import {
  ABH_KEYS,
  ABH_PERSONAL_PREFIXES,
  defineRecord,
  defineRecordFamily,
  forgetPersonal,
  RAW_STRING,
  setStorageAdapter,
  usePersisted,
} from './storage.js';
import './tools/index.js';
import { memoryAdapter, type StorageAdapter } from './storageAdapter.js';
import { EXCEL_SETTINGS_KEY } from './tools/excel/excelSettings.js';
import { GLB_SETTINGS_KEY } from './tools/glb/GlbExportTool.js';
import { IFC_SETTINGS_KEY } from './tools/ifc/ifcSettings.js';
import { PAINT_SETTINGS_KEY } from './tools/paint/paintSettings.js';

let adapter: StorageAdapter;
let previous: StorageAdapter;

beforeEach(() => {
  adapter = memoryAdapter();
  previous = setStorageAdapter(adapter);
});

afterEach(() => {
  setStorageAdapter(previous);
});

const count = defineRecord<number>({
  key: 'test.count',
  initial: 1,
  sanitize: (raw) => (typeof raw === 'number' ? raw : 0),
});

describe('storage keys', () => {
  it('keeps every key string and version suffix', () => {
    expect(ABH_KEYS).toEqual({
      personal: {
        layout: 'abh.layout.v2',
        openModels: 'abh.models.open',
        modelOwner: 'abh.models.owner',
        recentModels: 'abh.models.recent',
        pinned: 'abh.docs.pinned',
        hiddenModels: 'abh.models.hidden',
        modelTints: 'abh.models.tints.v1',
        modelViews: 'abh.models.views.v1',
        hubHint: 'abh.hint.hubs.dismissed.v1',
        onboardingHints: 'abh.hint.onboarding.v1',
        summaryView: 'abh.summary.view.v1',
        summaryProperties: 'abh.summary.properties.v1',
        summaryAction: 'abh.summary.action.v1',
        dashboardAction: 'abh.dashboard.action.v1',
        dashboardView: 'abh.dashboard.view.v1',
        saved: 'abh.saved.v1',
        setupGuideSeen: 'abh.setup.guide.seen.v1',
        recentCommands: 'abh.commands.recent.v1',
        layoutInstances: 'abh.layout.instances.v1',
        workspaces: 'abh.workspaces.v1',
        lastSession: 'abh.models.session.v1',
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
    });
    expect(ABH_PERSONAL_PREFIXES).toEqual(['abh.pane.', 'abh.paint.']);
    expect(instanceSettingKey('chart:2')).toBe('abh.pane.chart.2.v1');
    expect([
      PAINT_SETTINGS_KEY,
      EXCEL_SETTINGS_KEY,
      GLB_SETTINGS_KEY,
      IFC_SETTINGS_KEY,
    ]).toEqual([
      'abh.tool.paint.v1',
      'abh.tool.excel.v1',
      'abh.tool.glb.v1',
      'abh.tool.ifc.v1',
    ]);
  });
});

describe('records', () => {
  it('falls back to the default and sanitizes what it reads', () => {
    expect(count.read()).toBe(1);
    expect(count.has()).toBe(false);
    adapter.set('local', 'test.count', '{');
    expect(count.read()).toBe(1);
    adapter.set('local', 'test.count', '"x"');
    expect(count.read()).toBe(0);
    expect(count.write(7)).toBe(true);
    expect(adapter.get('local', 'test.count')).toBe('7');
    expect(count.has()).toBe(true);
    count.remove();
    expect(count.read()).toBe(1);
  });

  it('keeps raw strings and the session area apart', () => {
    const raw = defineRecord<string>({
      key: 'test.raw',
      initial: '',
      sanitize: (value) => String(value),
      area: 'session',
      codec: RAW_STRING,
    });
    raw.write('plain');
    expect(adapter.get('session', 'test.raw')).toBe('plain');
    expect(adapter.get('local', 'test.raw')).toBeNull();
    expect(raw.read()).toBe('plain');
  });

  it('syncs two mounted hooks and a cross-tab change', async () => {
    const a = renderHook(() => usePersisted(count));
    const b = renderHook(() => usePersisted(count));
    await act(async () => {
      a.result.current[1](5);
      await Promise.resolve();
    });
    expect(b.result.current[0]).toBe(5);
    act(() => {
      adapter.set('local', 'test.count', '9');
      window.dispatchEvent(new StorageEvent('storage', { key: 'test.count' }));
    });
    expect(a.result.current[0]).toBe(9);
  });

  it('does not notify subscribers of a write that storage rejected', async () => {
    adapter.set = () => false;
    const seen = renderHook(() => usePersisted(count));
    await act(async () => {
      expect(count.write(5)).toBe(false);
      await Promise.resolve();
    });
    expect(seen.result.current[0]).toBe(1);
    expect(count.read()).toBe(1);
  });

  it('keeps a rejected update in memory for the session across mounted hooks', async () => {
    adapter.set = () => false;
    const a = renderHook(() => usePersisted(count));
    const b = renderHook(() => usePersisted(count));
    await act(async () => {
      a.result.current[1](5);
      await Promise.resolve();
    });
    expect(a.result.current[0]).toBe(5);
    expect(b.result.current[0]).toBe(5);
    expect(count.read()).toBe(1);
  });

  it('applies consecutive functional updates exactly once each', () => {
    const view = renderHook(() => usePersisted(count));
    const updater = vi.fn((n: number) => n + 1);
    act(() => {
      view.result.current[1](updater);
      view.result.current[1](updater);
    });
    expect(view.result.current[0]).toBe(3);
    expect(updater).toHaveBeenCalledTimes(2);
    expect(adapter.get('local', 'test.count')).toBe('3');
  });

  it('follows the record when its key changes and keeps the other key intact', () => {
    const a = defineRecord<number>({
      key: 'test.a',
      initial: 0,
      sanitize: Number,
    });
    const b = defineRecord<number>({
      key: 'test.b',
      initial: 0,
      sanitize: Number,
    });
    a.write(1);
    b.write(2);
    const view = renderHook(({ record }) => usePersisted(record), {
      initialProps: { record: a },
    });
    expect(view.result.current[0]).toBe(1);
    view.rerender({ record: b });
    expect(view.result.current[0]).toBe(2);
    act(() => view.result.current[1]((n) => n + 1));
    expect(a.read()).toBe(1);
    expect(b.read()).toBe(3);
  });

  it('refuses a family key outside its prefix', () => {
    const family = defineRecordFamily<number, string>({
      prefix: 'abh.pane.',
      keyOf: (arg) => `elsewhere.${arg}`,
      initial: 0,
      sanitize: Number,
    });
    expect(() => family.get('x')).toThrow();
    expect(() => family.forget('x')).toThrow();
  });

  it('rejects a family outside the registered prefixes', () => {
    expect(() =>
      defineRecordFamily({
        prefix: 'other.',
        keyOf: String,
        initial: 0,
        sanitize: Number,
      }),
    ).toThrow();
  });
});

describe('forget', () => {
  it('removes personal keys in both areas and prefixed keys, keeps preferences', () => {
    for (const key of Object.values(ABH_KEYS.personal)) {
      adapter.set('local', key, '"x"');
      adapter.set('session', key, '"x"');
    }
    for (const key of Object.values(ABH_KEYS.preference)) {
      adapter.set('local', key, '"x"');
    }
    adapter.set('local', 'abh.pane.chart.9.v1', '{}');
    adapter.set('session', 'abh.pane.chart.9.v1', '{}');
    adapter.set('local', 'unrelated', '1');
    forgetPersonal();
    expect(adapter.keys('session')).toEqual([]);
    expect(adapter.keys('local').sort()).toEqual(
      [
        ...Object.values(ABH_KEYS.preference).filter(
          (key) => key !== ABH_KEYS.preference.settings,
        ),
        'unrelated',
      ].sort(),
    );
  });

  it.each([
    ['truncated JSON with an author', '{"ifc":{"author":"Ada'],
    ['a number', '7'],
    ['a string', '"x"'],
    ['an array', '["Ada"]'],
  ])('drops a corrupt app-settings blob: %s', (_name, blob) => {
    adapter.set('local', ABH_KEYS.preference.settings, blob);
    forgetPersonal();
    expect(adapter.get('local', ABH_KEYS.preference.settings)).toBeNull();
  });

  it('trims a valid app-settings blob to the app fields', () => {
    adapter.set(
      'local',
      ABH_KEYS.preference.settings,
      '{"recentsLength":3,"ifc":{"author":"Ada"}}',
    );
    forgetPersonal();
    expect(adapter.get('local', ABH_KEYS.preference.settings)).toBe(
      '{"recentsLength":3}',
    );
  });
});
