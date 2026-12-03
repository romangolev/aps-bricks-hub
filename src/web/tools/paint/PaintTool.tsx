import { useMemo, useState } from 'react';
import { formatShortcut } from '../../commands/shortcuts.js';
import {
  resetViewerShortcuts,
  VIEWER_SHORTCUT_KEYS,
  viewerShortcuts,
} from '../../commands/viewerShortcutMap.js';
import type { FormDefinition } from '../../components/SettingsForm.js';
import { SettingsForm } from '../../components/SettingsForm.js';
import {
  DEFAULT_PAINT_INTENSITY,
  DEFAULT_PAINT_PALETTE,
  DEFAULT_PAINT_PALETTE_ID,
  MAX_PAINT_SWATCHES,
  NEW_SWATCH_COLOR,
  PAINT_PALETTES,
  PALETTE_ICON,
  paletteToPresets,
  resetPaint,
  resetPaintLabel,
  resolvePaintPalette,
} from '../../extensions/paintBrushes.js';
import { formatCount, localeOf } from '../../i18n/format.js';
import { translateNow, useT } from '../../i18n/i18n.js';
import { useSettings } from '../../settings/SettingsContext.js';
import { usePersisted } from '../../storage.js';
import { Button } from '../../ui/Button.js';
import { Kbd } from '../../ui/Kbd.js';
import { usePublishedAdapter } from '../../viewer/activeAdapterStore.js';
import { claimGhosting, releaseGhosting } from '../../viewer/ghosting.js';
import type { Rgba, ViewerAdapter } from '../../viewer/ViewerAdapter.js';
import {
  type ToolContext,
  type ToolContribution,
  ViewerTool,
} from '../kernel/ViewerTool.js';
import {
  canRedoPaint,
  canUndoPaint,
  clearPaintState,
  DEFAULT_HISTORY_DEPTH,
  forgetAppliedPaint,
  MAX_HISTORY_DEPTH,
  MAX_HISTORY_ENTRIES,
  paintHistoryEntries,
  paintSwatch,
  recordPaint,
  redoPaint,
  replayPaint,
  undoPaint,
} from './paintHistory.js';
import { PAINT_SETTINGS, type PaintSettings } from './paintSettings.js';

export const PAINT_FORM: FormDefinition<PaintSettings> = {
  get title() {
    return translateNow('tools.paint.formTitle');
  },
  get intro() {
    return translateNow('tools.paint.intro');
  },
  fields: [
    {
      key: 'paletteId',
      kind: 'select',
      get label() {
        return translateNow('tools.paint.palette');
      },
      options: PAINT_PALETTES.map((palette) => ({
        value: palette.id,
        get label() {
          return palette.label;
        },
      })),
      get hint() {
        return translateNow('tools.paint.paletteHint');
      },
    },
    {
      key: 'palette',
      kind: 'list',
      get label() {
        return translateNow('tools.paint.customSwatches');
      },
      itemType: 'color',
      newItem: NEW_SWATCH_COLOR,
      min: 1,
      max: MAX_PAINT_SWATCHES,
      get addLabel() {
        return translateNow('tools.paint.addSwatch');
      },
      itemLabel: (index) =>
        translateNow('tools.paint.swatchN', { n: index + 1 }),
      removeLabel: (index) =>
        translateNow('tools.paint.removeSwatchN', { n: index + 1 }),
      get hint() {
        return translateNow('tools.paint.customSwatchesHint');
      },
    },
    {
      key: 'intensity',
      kind: 'number',
      get label() {
        return translateNow('tools.paint.intensity');
      },
      min: 0.1,
      max: 1,
      slider: { step: 0.05, format: (value) => `${Math.round(value * 100)}%` },
      get hint() {
        return translateNow('tools.paint.intensityHint');
      },
    },
    {
      key: 'ghostRest',
      kind: 'toggle',
      get label() {
        return translateNow('tools.paint.ghostRest');
      },
      get hint() {
        return translateNow('tools.paint.ghostRestHint');
      },
    },
    {
      key: 'restoreOnOpen',
      kind: 'toggle',
      get label() {
        return translateNow('tools.paint.restoreOnOpen');
      },
      get hint() {
        return translateNow('tools.paint.restoreOnOpenHint');
      },
    },
    {
      key: 'historyDepth',
      kind: 'number',
      get label() {
        return translateNow('tools.paint.historyDepth');
      },
      min: 1,
      max: MAX_HISTORY_DEPTH,
      get hint() {
        return translateNow('tools.paint.historyDepthHint', {
          depth: DEFAULT_HISTORY_DEPTH,
        });
      },
    },
  ],
  reset: {
    get label() {
      return translateNow('tools.paint.reset');
    },
    patch: {
      paletteId: DEFAULT_PAINT_PALETTE_ID,
      palette: [...DEFAULT_PAINT_PALETTE],
      intensity: DEFAULT_PAINT_INTENSITY,
      ghostRest: true,
      restoreOnOpen: true,
      historyDepth: DEFAULT_HISTORY_DEPTH,
    },
  },
};

export class PaintTool extends ViewerTool<PaintSettings> {
  readonly id = 'paint';
  readonly settings = PAINT_SETTINGS;
  readonly form = PAINT_FORM;

  get title(): string {
    return translateNow('tools.paint.title');
  }

  get description(): string {
    return translateNow('tools.paint.description');
  }

  contribute(ctx: ToolContext, settings: PaintSettings): ToolContribution {
    const { adapter } = ctx;
    return {
      paint: {
        id: ctx.id('paint'),
        tooltip: translateNow('paint.tooltip'),
        swatches: paletteToPresets(
          resolvePaintPalette(settings.paletteId, settings.palette),
          settings.intensity,
        ).map((preset) => ({
          id: ctx.id(preset.id),
          icon: PALETTE_ICON,
          label: preset.label,
          swatch: preset.swatch,
          color: preset.color,
        })),
        reset: { id: ctx.id('paint-reset'), label: resetPaintLabel() },
        selectHint: translateNow('paint.selectHint'),
        resetHint: translateNow('paint.resetHint'),
        onPaint: (color: Rgba) =>
          recordPaint(adapter, color, settings.historyDepth),
        onReset: () => clearPaintState(adapter),
      },
    };
  }

  override toolbarSignature(settings: PaintSettings): unknown {
    return [
      settings.enabled,
      settings.paletteId,
      settings.palette,
      settings.intensity,
      settings.ghostRest,
    ];
  }

  override onModelsReady(
    adapter: ViewerAdapter,
    settings: PaintSettings,
  ): void {
    if (!settings.enabled || !settings.restoreOnOpen) {
      forgetAppliedPaint(adapter);
      return;
    }
    replayPaint(adapter).catch(() => {});
  }

  override onSettingsChanged(
    adapter: ViewerAdapter,
    previous: PaintSettings | undefined,
    next: PaintSettings,
  ): void {
    if (next.enabled && !next.ghostRest) releaseGhosting(adapter, 'paint');
    else claimGhosting(adapter, 'paint');
    if (!next.enabled) return;
    if (!previous?.enabled && next.restoreOnOpen) {
      replayPaint(adapter).catch(() => {});
    }
  }

  protected override renderFields() {
    return <PaintFields />;
  }

  override onDisabled(adapter: ViewerAdapter): void {
    forgetAppliedPaint(adapter);
    resetPaint(adapter);
  }
}

function PaintFields() {
  const t = useT();
  const { language } = useSettings().settings;
  const [settings, setSettings] = usePersisted(PAINT_SETTINGS);
  const [shortcutOverrides] = usePersisted(VIEWER_SHORTCUT_KEYS);
  const shortcuts = viewerShortcuts(shortcutOverrides);
  const adapter = usePublishedAdapter();
  const [revision, setRevision] = useState(0);
  const history = useMemo(
    () => (adapter ? paintHistoryEntries(adapter, MAX_HISTORY_ENTRIES) : []),
    [adapter, revision],
  );
  const undoable = useMemo(
    () => (adapter ? canUndoPaint(adapter) : false),
    [adapter, revision],
  );
  const redoable = useMemo(
    () => (adapter ? canRedoPaint(adapter) : false),
    [adapter, revision],
  );
  const presets = paletteToPresets(
    resolvePaintPalette(settings.paletteId, settings.palette),
    settings.intensity,
  );
  const apply = (run: (target: ViewerAdapter) => boolean) => {
    if (!adapter) return;
    run(adapter);
    setRevision((value) => value + 1);
  };
  return (
    <>
      <SettingsForm
        form={PAINT_FORM}
        value={settings}
        onChange={(patch) =>
          setSettings((current) => ({ ...current, ...patch }))
        }
      />
      <section
        className="settings__section"
        aria-label={t('tools.paint.activePalette')}
      >
        <h3 className="settings__heading">{t('tools.paint.activePalette')}</h3>
        <ul className="settings__palette">
          {presets.map((preset) => (
            <li key={preset.id} className="settings__palette-item">
              <span
                aria-hidden="true"
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 4,
                  background: preset.swatch,
                  boxShadow: 'inset 0 0 0 0.5px currentColor',
                }}
              />
              <span>{preset.marker}</span>
              <span>{preset.colorName}</span>
            </li>
          ))}
        </ul>
        <p className="settings__hint">{t('tools.paint.activePaletteHint')}</p>
      </section>
      <section
        className="settings__section"
        aria-label={t('tools.paint.history')}
      >
        <h3 className="settings__heading">{t('tools.paint.history')}</h3>
        {adapter ? (
          <>
            <div className="settings__actions">
              <Button disabled={!undoable} onClick={() => apply(undoPaint)}>
                {t('tools.paint.undo')}
              </Button>
              <Button disabled={!redoable} onClick={() => apply(redoPaint)}>
                {t('tools.paint.redo')}
              </Button>
            </div>
            {history.length > 0 ? (
              <ul className="settings__palette">
                {history.map((entry) => (
                  <li key={entry.action} className="settings__palette-item">
                    <span
                      aria-hidden="true"
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 4,
                        background: paintSwatch(entry.rgba),
                        boxShadow: 'inset 0 0 0 0.5px currentColor',
                      }}
                    />
                    <span>
                      {t('tools.paint.historyElements', {
                        count: entry.count,
                        n: formatCount(entry.count, language),
                      })}
                    </span>
                    <span className="settings__entry-state">
                      {t('tools.paint.historyModels', {
                        count: entry.models,
                        n: formatCount(entry.models, language),
                      })}
                    </span>
                    <span className="settings__entry-state">
                      {new Date(entry.at).toLocaleTimeString(
                        localeOf(language),
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="settings__hint">{t('tools.paint.noHistory')}</p>
            )}
          </>
        ) : (
          <p className="settings__hint">
            {t('tools.paint.openModelForHistory')}
          </p>
        )}
      </section>
      <section
        className="settings__section"
        aria-label={t('tools.paint.shortcuts')}
      >
        <h3 className="settings__heading">{t('tools.paint.shortcuts')}</h3>
        <ul className="settings__readout">
          {shortcuts.map((shortcut) => (
            <li key={shortcut.command} className="settings__readout-row">
              <span>{shortcut.label}</span>
              <Kbd className="settings__readout-name">
                {formatShortcut(shortcut.keys)}
              </Kbd>
            </li>
          ))}
        </ul>
        <div className="settings__actions">
          <Button onClick={() => resetViewerShortcuts()}>
            {t('tools.paint.resetShortcuts')}
          </Button>
        </div>
        <p className="settings__hint">{t('tools.paint.shortcutsHint')}</p>
      </section>
    </>
  );
}
