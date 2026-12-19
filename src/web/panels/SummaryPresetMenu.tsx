import { type ChangeEvent, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/icons.js';
import { Menu, type MenuEntry } from '../components/Menu.js';
import { ifcAwareProperties } from '../extensions/catalogDefaults.js';
import { saveBlob } from '../extensions/download.js';
import {
  type SummaryView,
  viewPropertyNames,
} from '../extensions/modelSummary.js';
import {
  BUILT_IN_SUMMARY_PRESETS,
  missingPresetProperties,
  presetToSpec,
  SUMMARY_PRESET_KIND,
  SUMMARY_PRESETS,
  type SummarySpecPart,
  saveSummaryPreset,
  summaryPresetKey,
} from '../extensions/summaryPresets.js';
import { useT } from '../i18n/i18n.js';
import { useSavedKindItems } from '../store/savedKinds.js';
import {
  exportSaved,
  importSaved,
  MAX_IMPORT_BYTES,
} from '../store/savedStore.js';
import { notify } from '../tasks/notifications.js';
import { Button } from '../ui/Button.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';
import { promptPresetName } from './PresetNamePrompt.js';
import { usePropertyCatalog } from './usePropertyCatalog.js';

export const SUMMARY_PRESET_EXPORT_FILE = 'app-summary-presets.json';

const NO_GAPS = (): string[] => [];

const STARTERS = BUILT_IN_SUMMARY_PRESETS.flatMap((starter) => {
  const spec = presetToSpec(starter.data);
  return spec ? [{ starter, spec }] : [];
});

interface SummaryPresetMenuProps {
  properties: readonly string[];
  view: SummaryView;
  apply: (spec: SummarySpecPart, missing: string[]) => void;
  gaps?: (names: readonly string[]) => string[];
}

export function SummaryPresetMenu({
  properties,
  view,
  apply,
  gaps = NO_GAPS,
}: SummaryPresetMenuProps) {
  const t = useT();
  const saved = useSavedKindItems(SUMMARY_PRESETS);
  const [lastId, setLastId] = useState<string | null>(null);
  const current = summaryPresetKey(properties, view);
  const keyOf = (spec: SummarySpecPart) =>
    summaryPresetKey(spec.properties, spec.view);
  const own = useMemo(
    () =>
      saved.flatMap((item) => {
        const spec = presetToSpec(item.data);
        return spec ? [{ item, spec }] : [];
      }),
    [saved],
  );
  const builtin = STARTERS.find(({ spec }) => keyOf(spec) === current);
  const ownMatch = own.find(({ spec }) => keyOf(spec) === current);
  const target = ownMatch?.item ?? saved.find((item) => item.id === lastId);
  const label =
    builtin?.starter.name ?? ownMatch?.item.name ?? t('summaryPreset.custom');

  const missingIn = (spec: SummarySpecPart) =>
    gaps(viewPropertyNames(spec.properties, spec.view.columns));

  const note = (spec: SummarySpecPart) => {
    const missing = missingIn(spec);
    return missing.length > 0
      ? {
          description: t('summaryPreset.notInModel', {
            names: missing.join(', '),
          }),
        }
      : {};
  };

  const choose = (name: string, spec: SummarySpecPart, id: string | null) => {
    setLastId(id);
    const missing = missingIn(spec);
    apply(spec, missing);
    notify(
      missing.length > 0
        ? t('summaryPreset.appliedMissing', {
            name,
            names: missing.join(', '),
          })
        : t('summaryPreset.applied', { name }),
      { tone: 'success' },
    );
  };

  const saveAs = () =>
    promptPresetName({
      title: t('summaryPreset.saveAsTitle'),
      confirm: t('summaryPreset.saveConfirm'),
      onSubmit: (name) => {
        const item = saveSummaryPreset(name, properties, view);
        if (item) setLastId(item.id);
        else notify(t('summaryPreset.saveFailed'), { tone: 'error' });
      },
    });

  const entries = (): MenuEntry[] => [
    ...STARTERS.map(({ starter, spec }) => ({
      id: `builtin:${starter.id}`,
      label: starter.name,
      checked: builtin?.starter.id === starter.id,
      ...note(spec),
      onSelect: () => choose(starter.name, spec, null),
    })),
    ...(own.length > 0
      ? [
          { kind: 'separator' as const, id: 'mine' },
          ...own.map(({ item, spec }) => ({
            id: `mine:${item.id}`,
            label: item.name,
            checked: ownMatch?.item.id === item.id,
            ...note(spec),
            onSelect: () => choose(item.name, spec, item.id),
          })),
        ]
      : []),
    { kind: 'separator' as const, id: 'actions-sep' },
    {
      id: 'save-as',
      label: t('summaryPreset.saveAs'),
      icon: 'plus' as const,
      onSelect: saveAs,
    },
    ...(target
      ? [
          {
            id: 'update',
            label: t('summaryPreset.update', { name: target.name }),
            onSelect: () => {
              if (
                !saveSummaryPreset(target.name, properties, view, target.id)
              ) {
                notify(t('summaryPreset.saveFailed'), { tone: 'error' });
              }
            },
          },
          {
            id: 'rename',
            label: t('summaryPreset.rename'),
            onSelect: () =>
              promptPresetName({
                title: t('summaryPreset.renameTitle'),
                confirm: t('common.rename'),
                initial: target.name,
                onSubmit: (name) => {
                  if (!SUMMARY_PRESETS.rename(target.id, name)) {
                    notify(t('summaryPreset.renameFailed'), { tone: 'error' });
                  }
                },
              }),
          },
          {
            id: 'delete',
            label: t('common.delete'),
            onSelect: () => {
              if (SUMMARY_PRESETS.remove(target.id)) {
                setLastId(null);
              } else {
                notify(t('summaryPreset.deleteFailed'), { tone: 'error' });
              }
            },
          },
        ]
      : []),
  ];

  return (
    <Menu
      label={t('summaryPreset.menu')}
      triggerVariant="button"
      triggerClassName="app-presets-trigger"
      align="start"
      trigger={
        <>
          <Icon name="layers" size={13} />
          <span>{t('summaryPreset.presets')}</span>
          <span className="app-presets-trigger__value" title={label}>
            {label}
          </span>
          <Icon name="chevron" size={11} />
        </>
      }
      items={entries}
    />
  );
}

export function SummaryPresetSection({
  adapter,
  properties,
  view,
  apply,
}: Omit<SummaryPresetMenuProps, 'gaps'> & { adapter: ViewerAdapter | null }) {
  const t = useT();
  const catalog = usePropertyCatalog(adapter);
  const fileInput = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState('');
  const known =
    catalog.status === 'ready' ? catalog.catalog.map((info) => info.name) : [];
  const gaps = (names: readonly string[]) =>
    known.length > 0
      ? missingPresetProperties(
          ifcAwareProperties(names, catalog.catalog),
          known,
        )
      : [];

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      notify(t('savedItems.tooLarge'), { tone: 'error' });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      notify(t('savedItems.unreadable'), { tone: 'error' });
      return;
    }
    const result = importSaved(text);
    notify(
      result.error ?? t('savedItems.imported', { count: result.accepted }),
      {
        tone: result.error ? 'error' : 'success',
      },
    );
  };

  return (
    <fieldset className="settings__section">
      <legend className="settings__heading">{t('summaryPreset.legend')}</legend>
      <SummaryPresetMenu
        properties={properties}
        view={view}
        gaps={gaps}
        apply={(spec, missing) => {
          apply(spec, missing);
          setNote(
            missing.length > 0
              ? t('summaryPreset.missingNote', {
                  names: missing.join(', '),
                })
              : '',
          );
        }}
      />
      <p className="settings__hint">{t('summaryPreset.hint')}</p>
      {note ? (
        <p className="settings__hint" role="status">
          {note}
        </p>
      ) : null}
      <div className="settings__actions">
        <Button
          onClick={() =>
            saveBlob(
              new Blob([exportSaved(SUMMARY_PRESET_KIND)], {
                type: 'application/json',
              }),
              SUMMARY_PRESET_EXPORT_FILE,
            )
          }
        >
          {t('summaryPreset.export')}
        </Button>
        <Button onClick={() => fileInput.current?.click()}>
          {t('summaryPreset.import')}
        </Button>
        <input
          ref={fileInput}
          type="file"
          aria-label={t('summaryPreset.fileAria')}
          accept="application/json,.json"
          className="visually-hidden"
          onChange={onFile}
        />
      </div>
    </fieldset>
  );
}
