import { useState } from 'react';
import { ItemList, ItemRow } from '../../components/ItemList.js';
import { useT } from '../../i18n/i18n.js';
import { useSavedKindItems } from '../../store/savedKinds.js';
import { MAX_NAME_LENGTH } from '../../store/savedStore.js';
import { Button } from '../../ui/Button.js';
import { Input } from '../../ui/Input.js';
import {
  BUILT_IN_EXPORT_PRESETS,
  builtInSettings,
  EXPORT_PRESETS,
  type ExportPresetSettings,
  presetFromSettings,
  presetSettings,
} from './exportPresets.js';

interface PresetFieldsProps {
  current: ExportPresetSettings;
  apply: (settings: ExportPresetSettings) => void;
  catalog?: readonly string[];
}

export function PresetFields({
  current,
  apply,
  catalog = [],
}: PresetFieldsProps) {
  const t = useT();
  const items = useSavedKindItems(EXPORT_PRESETS);
  const [name, setName] = useState('');
  const [failed, setFailed] = useState(false);

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const saved = EXPORT_PRESETS.save(trimmed, presetFromSettings(current));
    setFailed(saved === null);
    if (saved) setName('');
  };

  return (
    <fieldset className="settings__section">
      <legend className="settings__heading">{t('tools.excel.presets')}</legend>
      <div className="settings__actions">
        <Input
          type="text"
          aria-label={t('tools.excel.presetNameLabel')}
          placeholder={t('tools.excel.presetNamePlaceholder')}
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') save();
          }}
        />
        <Button disabled={!name.trim()} onClick={save}>
          {t('tools.excel.savePreset')}
        </Button>
      </div>
      {failed ? (
        <p role="alert" className="settings__hint">
          {t('tools.excel.presetSaveFailed')}
        </p>
      ) : null}
      <ItemList label={t('tools.excel.builtInPresets')}>
        {BUILT_IN_EXPORT_PRESETS.map((preset) => {
          const needsCatalog =
            preset.everyColumn === true && catalog.length === 0;
          return (
            <ItemRow key={preset.id}>
              <span>{preset.name}</span>
              <Button
                size="small"
                aria-label={t('tools.excel.applyNamed', { name: preset.name })}
                disabled={needsCatalog}
                onClick={() => apply(builtInSettings(preset, catalog))}
              >
                {t('tools.excel.apply')}
              </Button>
            </ItemRow>
          );
        })}
      </ItemList>
      {catalog.length === 0 ? (
        <p className="settings__hint">
          {t('tools.excel.everythingNeedsModel')}
        </p>
      ) : null}
      {items.length === 0 ? (
        <p className="settings__hint">{t('tools.excel.noPresets')}</p>
      ) : (
        <ItemList>
          {items.map((item) => (
            <ItemRow key={`${item.id}:${item.name}`}>
              <span>{item.name}</span>
              <Button
                size="small"
                aria-label={t('tools.excel.applyNamed', { name: item.name })}
                onClick={() => apply(presetSettings(item.data))}
              >
                {t('tools.excel.apply')}
              </Button>
              <Button
                size="small"
                aria-label={t('tools.excel.deleteNamed', { name: item.name })}
                onClick={() => {
                  EXPORT_PRESETS.remove(item.id);
                }}
              >
                {t('tools.excel.delete')}
              </Button>
            </ItemRow>
          ))}
        </ItemList>
      )}
    </fieldset>
  );
}
