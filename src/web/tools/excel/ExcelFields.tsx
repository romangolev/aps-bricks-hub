import { useContext } from 'react';
import { SettingsField } from '../../components/SettingsForm.js';
import { SwitchRow } from '../../components/SwitchRow.js';
import {
  COLUMN_FORMAT_LABELS,
  COLUMN_FORMATS,
  CONFIRM_ABOVE_MAX,
  type ColumnFormat,
  type CsvDelimiter,
  DECIMAL_LABELS,
  DELIMITER_LABELS,
  type DecimalMark,
  EMPTY_LABELS,
  type EmptyLabel,
  type ExportFormat,
  type ExportScope,
  FORMAT_LABELS,
  SCOPE_LABELS,
} from '../../extensions/exportFormats.js';
import { formatCount } from '../../i18n/format.js';
import { useT } from '../../i18n/i18n.js';
import { LayoutContext } from '../../layout/layoutContext.js';
import { PropertyPicker } from '../../panels/PropertyPicker.js';
import { SelectionSets } from '../../panels/SelectionSets.js';
import { usePropertyCatalog } from '../../panels/usePropertyCatalog.js';
import { useSettings } from '../../settings/SettingsContext.js';
import type { Language } from '../../settings/settings.js';
import { usePersisted } from '../../storage.js';
import { Button } from '../../ui/Button.js';
import { Input } from '../../ui/Input.js';
import { NumberField } from '../../ui/NumberField.js';
import { Select, SelectOption } from '../../ui/Select.js';
import { usePublishedAdapter } from '../../viewer/activeAdapterStore.js';
import { useModelColoring } from '../../viewer/modelColoring.js';
import { modelScopeOptions, resolveScope } from '../../viewer/modelScope.js';
import { type ScopeCount, useScopeCount } from '../../viewer/scopeCount.js';
import { useSelectionSets, withSetLabels } from '../../viewer/selectionSets.js';
import { useModels } from '../../viewer/useModels.js';
import { useActiveViewer } from '../../viewer/ViewerContext.js';
import { EXCEL_SETTINGS, type ExcelToolSettings } from './excelSettings.js';
import { PresetFields } from './PresetFields.js';

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  labels: Record<T, string>;
  onChange: (value: T) => void;
}

function SelectField<T extends string>({
  label,
  value,
  labels,
  onChange,
}: SelectFieldProps<T>) {
  return (
    <SettingsField label={label}>
      {(id) => (
        <>
          <Select
            id={id}
            value={value}
            onValueChange={(next) => onChange(next as T)}
          >
            {(Object.keys(labels) as T[]).map((key) => (
              <SelectOption key={key} value={key}>
                {labels[key]}
              </SelectOption>
            ))}
          </Select>
        </>
      )}
    </SettingsField>
  );
}

function rowsMessage(
  count: ScopeCount,
  t: ReturnType<typeof useT>,
  language: Language,
): string {
  switch (count.status) {
    case 'ready':
      return t('tools.excel.rowsReady', {
        n: formatCount(count.count, language),
      });
    case 'none':
      return t('tools.excel.rowsNone');
    case 'large':
      return t('tools.excel.rowsLarge');
    case 'error':
      return t('tools.excel.rowsError');
    default:
      return t('tools.excel.rowsCounting');
  }
}

function withFormat(
  formats: Record<string, ColumnFormat>,
  name: string,
  format: ColumnFormat,
): Record<string, ColumnFormat> {
  const next = { ...formats };
  if (format === 'auto') delete next[name];
  else next[name] = format;
  return next;
}

export function ExcelFields() {
  const t = useT();
  const { language } = useSettings().settings;
  const [excel, setExcel] = usePersisted(EXCEL_SETTINGS);
  const layout = useContext(LayoutContext);
  const active = useActiveViewer();
  const published = usePublishedAdapter();
  const viewer = active ?? published;
  const models = useModels(viewer);
  const modelOptions = modelScopeOptions(models);
  const scopeLabels = withSetLabels(
    SCOPE_LABELS,
    excel.scope,
    useSelectionSets(),
  );
  const { count, countNow } = useScopeCount(
    viewer,
    {
      models: resolveScope(excel.modelScope, models),
      elements: excel.scope,
    },
    excel.properties,
  );
  const catalogState = usePropertyCatalog(viewer);
  const coloring = useModelColoring(viewer);
  const catalog = [...new Set(catalogState.catalog.map((info) => info.name))];
  const groupBy =
    excel.groupBy !== null && excel.properties.includes(excel.groupBy)
      ? excel.groupBy
      : '';
  const update = (patch: Partial<ExcelToolSettings>) =>
    setExcel((current) => ({ ...current, ...patch }));
  return (
    <section className="settings__section" aria-labelledby="settings-excel">
      <h3 id="settings-excel" className="settings__heading">
        {t('tools.excel.tableExport')}
      </h3>
      {layout && !layout.isOpen('export') ? (
        <div className="settings__actions">
          <Button onClick={() => layout.togglePane('export')}>
            {t('tools.excel.openExportPane')}
          </Button>
        </div>
      ) : null}
      <p className="settings__hint">{t('tools.excel.privacyHint')}</p>
      <SelectField<ExportFormat>
        label={t('tools.excel.format')}
        value={excel.format}
        labels={FORMAT_LABELS}
        onChange={(format) => update({ format })}
      />
      <SelectField<ExportScope>
        label={t('tools.excel.rows')}
        value={excel.scope}
        labels={scopeLabels}
        onChange={(scope) => update({ scope })}
      />
      {viewer ? (
        <p className="settings__hint" role="status">
          {rowsMessage(count, t, language)}
          {count.status === 'large' ? (
            <>
              {' '}
              <button type="button" onClick={countNow}>
                {t('tools.excel.countNow')}
              </button>
            </>
          ) : null}
        </p>
      ) : null}
      {modelOptions.length > 0 ? (
        <SelectField<string>
          label={t('tools.excel.models')}
          value={resolveScope(excel.modelScope, models)}
          labels={Object.fromEntries(
            modelOptions.map((option) => [option.id, option.label]),
          )}
          onChange={(modelScope) => update({ modelScope })}
        />
      ) : null}
      <fieldset className="settings__section">
        <legend className="settings__heading">
          {t('tools.excel.columns')}
        </legend>
        <PropertyPicker
          adapter={viewer}
          value={excel.properties}
          onChange={(properties) => update({ properties })}
        />
      </fieldset>
      <details>
        <summary>{t('tools.excel.columnFormats')}</summary>
        {excel.properties.map((name) => {
          return (
            <SettingsField
              key={name}
              label={t('tools.excel.formatOf', { name })}
            >
              {(id) => (
                <>
                  <Select
                    id={id}
                    value={excel.columnFormats[name] ?? 'auto'}
                    onValueChange={(next) =>
                      update({
                        columnFormats: withFormat(
                          excel.columnFormats,
                          name,
                          next as ColumnFormat,
                        ),
                      })
                    }
                  >
                    {COLUMN_FORMATS.map((format) => (
                      <SelectOption key={format} value={format}>
                        {COLUMN_FORMAT_LABELS[format]}
                      </SelectOption>
                    ))}
                  </Select>
                </>
              )}
            </SettingsField>
          );
        })}
      </details>
      <SwitchRow
        label={t('tools.excel.colorColumns')}
        checked={excel.colorColumn}
        disabled={!coloring}
        onChange={() => update({ colorColumn: !excel.colorColumn })}
      />
      <SwitchRow
        label={t('tools.excel.legendSheet')}
        description={coloring ? undefined : t('tools.excel.legendNeedsColors')}
        checked={excel.legendSheet}
        disabled={!coloring}
        onChange={() => update({ legendSheet: !excel.legendSheet })}
      />
      <PresetFields current={excel} apply={update} catalog={catalog} />
      <SettingsField
        label={t('tools.excel.groupBy')}
        hint={t('tools.excel.groupByHint')}
      >
        {(id) => (
          <>
            <Select
              id={id}
              value={groupBy}
              onValueChange={(next) => update({ groupBy: next || null })}
            >
              <SelectOption value="">{t('tools.excel.oneSheet')}</SelectOption>
              {excel.properties.map((name) => (
                <SelectOption key={name} value={name}>
                  {name}
                </SelectOption>
              ))}
            </Select>
          </>
        )}
      </SettingsField>
      <SettingsField
        label={t('tools.excel.namePattern')}
        hint={t('tools.excel.namePatternHint')}
      >
        {(id) => (
          <>
            <Input
              id={id}
              type="text"
              value={excel.namePattern}
              onChange={(event) => update({ namePattern: event.target.value })}
            />
          </>
        )}
      </SettingsField>
      <SettingsField
        label={t('tools.excel.confirmAbove')}
        hint={
          excel.confirmAbove === 0
            ? t('tools.excel.neverAsks')
            : t('tools.excel.asksAbove', {
                n: formatCount(excel.confirmAbove, language),
              })
        }
      >
        {(id) => (
          <>
            <NumberField
              id={id}
              min={0}
              max={CONFIRM_ABOVE_MAX}
              value={excel.confirmAbove}
              onValueCommitted={(confirmAbove) => update({ confirmAbove })}
            />
          </>
        )}
      </SettingsField>
      <SelectField<CsvDelimiter>
        label={t('tools.excel.delimiter')}
        value={excel.csvDelimiter}
        labels={DELIMITER_LABELS}
        onChange={(csvDelimiter) => update({ csvDelimiter })}
      />
      <SelectField<DecimalMark>
        label={t('tools.excel.decimalMark')}
        value={excel.decimalMark}
        labels={DECIMAL_LABELS}
        onChange={(decimalMark) => update({ decimalMark })}
      />
      <SelectField<EmptyLabel>
        label={t('tools.excel.emptyCells')}
        value={excel.emptyLabel}
        labels={EMPTY_LABELS}
        onChange={(emptyLabel) => update({ emptyLabel })}
      />
      <SwitchRow
        label={t('tools.excel.includeHeader')}
        checked={excel.includeHeader}
        onChange={() => update({ includeHeader: !excel.includeHeader })}
      />
      <SwitchRow
        label={t('tools.excel.summarySheet')}
        checked={excel.summarySheet}
        onChange={() => update({ summarySheet: !excel.summarySheet })}
      />
      <SwitchRow
        label={t('tools.excel.exporterName')}
        checked={excel.exporterName}
        onChange={() => update({ exporterName: !excel.exporterName })}
      />
      <SwitchRow
        label={t('tools.excel.aboutSheet')}
        description={t('tools.excel.aboutSheetHint')}
        checked={excel.metadata}
        onChange={() => update({ metadata: !excel.metadata })}
      />
      <SelectionSets adapter={viewer} />
    </section>
  );
}
