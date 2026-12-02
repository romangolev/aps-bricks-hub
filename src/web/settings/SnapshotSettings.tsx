import { SettingsField } from '../components/SettingsForm.js';
import { SwitchRow } from '../components/SwitchRow.js';
import type { MessageId } from '../i18n/en.js';
import { useT } from '../i18n/i18n.js';
import { usePersisted } from '../storage.js';
import { NumberField } from '../ui/NumberField.js';
import { Select, SelectOption } from '../ui/Select.js';
import {
  MAX_ADVANCE_SECONDS,
  MAX_SIDE,
  MIN_CUSTOM_WIDTH,
  SNAPSHOT,
  type SnapshotResolution,
} from '../viewer/snapshot.js';

const RESOLUTIONS: readonly { id: SnapshotResolution; label: MessageId }[] = [
  { id: '1x', label: 'snapshots.resolutionPane' },
  { id: '2x', label: 'snapshots.resolutionDouble' },
  { id: 'custom', label: 'snapshots.resolutionCustom' },
];

export function SnapshotSettings() {
  const t = useT();
  const [settings, update] = usePersisted(SNAPSHOT);
  return (
    <section className="settings__section" aria-labelledby="settings-snapshot">
      <h3 id="settings-snapshot" className="settings__heading">
        {t('settings.snapshots')}
      </h3>
      <SettingsField
        label={t('snapshots.resolution')}
        hint={t('snapshots.resolutionHint', { max: MAX_SIDE })}
      >
        {(id) => (
          <Select
            id={id}
            value={settings.resolution}
            onValueChange={(next) =>
              update((prev) => ({
                ...prev,
                resolution: next as SnapshotResolution,
              }))
            }
          >
            {RESOLUTIONS.map((item) => (
              <SelectOption key={item.id} value={item.id}>
                {t(item.label)}
              </SelectOption>
            ))}
          </Select>
        )}
      </SettingsField>
      {settings.resolution === 'custom' ? (
        <SettingsField label={t('snapshots.customWidth')}>
          {(id) => (
            <NumberField
              id={id}
              key={settings.customWidth}
              min={MIN_CUSTOM_WIDTH}
              max={MAX_SIDE}
              value={settings.customWidth}
              onValueCommitted={(customWidth) =>
                update((prev) => ({ ...prev, customWidth }))
              }
            />
          )}
        </SettingsField>
      ) : null}
      <SwitchRow
        label={t('snapshots.caption')}
        description={t('snapshots.captionHint')}
        checked={settings.overlay}
        onChange={() => update((prev) => ({ ...prev, overlay: !prev.overlay }))}
      />
      <SettingsField
        label={t('snapshots.advance')}
        hint={t('snapshots.advanceHint')}
      >
        {(id) => (
          <NumberField
            id={id}
            key={settings.advanceSeconds}
            min={0}
            max={MAX_ADVANCE_SECONDS}
            value={settings.advanceSeconds}
            onValueCommitted={(advanceSeconds) =>
              update((prev) => ({ ...prev, advanceSeconds }))
            }
          />
        )}
      </SettingsField>
    </section>
  );
}
