import { SettingsField } from '../components/SettingsForm.js';
import { SwitchRow } from '../components/SwitchRow.js';
import { useT } from '../i18n/i18n.js';
import { NumberField } from '../ui/NumberField.js';
import { Select, SelectOption } from '../ui/Select.js';
import {
  TOAST_POSITIONS,
  type ToastPosition,
  useNotificationSettings,
} from './notificationSettings.js';

const POSITION_LABELS = {
  'bottom-right': 'notifications.position.bottomRight',
  'bottom-left': 'notifications.position.bottomLeft',
  'top-right': 'notifications.position.topRight',
  'top-left': 'notifications.position.topLeft',
} as const satisfies Record<ToastPosition, string>;

export function NotificationSettingsSection() {
  const t = useT();
  const [settings, update] = useNotificationSettings();
  return (
    <div className="settings__section">
      <SettingsField label={t('notifications.toastPosition')}>
        {(id) => (
          <Select
            id={id}
            value={settings.position}
            onValueChange={(next) =>
              update((prev) => ({
                ...prev,
                position: next as ToastPosition,
              }))
            }
          >
            {TOAST_POSITIONS.map((position) => (
              <SelectOption key={position} value={position}>
                {t(POSITION_LABELS[position])}
              </SelectOption>
            ))}
          </Select>
        )}
      </SettingsField>
      <SettingsField
        label={t('notifications.toastDuration')}
        hint={t('notifications.toastDurationHint')}
      >
        {(id) => (
          <NumberField
            id={id}
            key={settings.durationMs}
            min={0}
            max={60}
            value={Math.round(settings.durationMs / 1000)}
            onValueCommitted={(seconds) =>
              update((prev) => ({ ...prev, durationMs: seconds * 1000 }))
            }
          />
        )}
      </SettingsField>
      <SwitchRow
        label={t('notifications.quietMode')}
        description={t('notifications.quietModeHint')}
        checked={settings.quiet}
        onChange={() => update((prev) => ({ ...prev, quiet: !prev.quiet }))}
      />
    </div>
  );
}
