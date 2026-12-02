import { SettingsField } from '../components/SettingsForm.js';
import { SwitchRow } from '../components/SwitchRow.js';
import type { ChartPaletteId } from '../extensions/dashboardData.js';
import { useT } from '../i18n/i18n.js';
import {
  CHART_PALETTE_IDS,
  CHART_PALETTE_LABELS,
  useChartSettings,
} from '../panels/chartSettings.js';
import { Select, SelectOption } from '../ui/Select.js';

export function ChartSettingsSection() {
  const t = useT();
  const [settings, update] = useChartSettings();
  return (
    <section className="settings__section" aria-labelledby="settings-charts">
      <h3 id="settings-charts" className="settings__heading">
        {t('settings.charts')}
      </h3>
      <SettingsField
        label={t('chartSettings.palette')}
        hint={t('chartSettings.paletteHint')}
      >
        {(id) => (
          <>
            <Select
              id={id}
              value={settings.palette}
              onValueChange={(next) =>
                update((prev) => ({
                  ...prev,
                  palette: next as ChartPaletteId,
                }))
              }
            >
              {CHART_PALETTE_IDS.map((id) => (
                <SelectOption key={id} value={id}>
                  {CHART_PALETTE_LABELS[id]}
                </SelectOption>
              ))}
            </Select>
          </>
        )}
      </SettingsField>
      <SwitchRow
        label={t('chartSettings.patterns')}
        description={t('chartSettings.patternsHint')}
        checked={settings.patterns}
        onChange={() =>
          update((prev) => ({ ...prev, patterns: !prev.patterns }))
        }
      />
      <SwitchRow
        label={t('chartSettings.dataTable')}
        description={t('chartSettings.dataTableHint')}
        checked={settings.dataTable}
        onChange={() =>
          update((prev) => ({ ...prev, dataTable: !prev.dataTable }))
        }
      />
    </section>
  );
}
