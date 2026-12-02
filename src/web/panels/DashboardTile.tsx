import { useState } from 'react';
import { Icon } from '../components/icons.js';
import { Menu, type MenuEntry } from '../components/Menu.js';
import { StateBlock } from '../components/StateBlock.js';
import {
  CHART_TYPES,
  type ChartData,
  type ChartType,
} from '../extensions/dashboardData.js';
import {
  chartTitle,
  type DashboardChart,
  MAX_CHART_NAME,
} from '../extensions/dashboardPresets.js';
import { localeOf } from '../i18n/format.js';
import { useT } from '../i18n/i18n.js';
import type { Language } from '../settings/settings.js';
import { Input } from '../ui/Input.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/Table.js';
import { ChartCanvas, type ChartKind, ChartTable } from './ChartCanvas.js';
import {
  AGGREGATE_KEYS,
  AGGREGATE_PAST_KEYS,
  CHART_TYPE_KEYS,
} from './chartSettings.js';

const CANVAS_KIND: Record<Exclude<ChartType, 'table'>, ChartKind> = {
  bar: 'bar',
  hbar: 'hbar',
  doughnut: 'doughnut',
};

type T = ReturnType<typeof useT>;

export function chartLabel(chart: ChartData, type: ChartType, t: T): string {
  const aggregate = chart.aggregate ?? 'count';
  const property = chart.property;
  const measure = `${chart.measure ?? chart.property}${chart.unit ? ` (${chart.unit})` : ''}`;
  if (type === 'table') {
    return aggregate === 'count'
      ? t('dashboard.labelTableCount', { property })
      : t('dashboard.labelTableMeasure', {
          aggregate: t(AGGREGATE_KEYS[aggregate]),
          measure,
          property,
        });
  }
  const shape =
    type === 'hbar' ? 'Hbar' : type === 'doughnut' ? 'Doughnut' : 'Bar';
  if (aggregate === 'count') {
    return t(`dashboard.label${shape}Count`, { property });
  }
  return t(`dashboard.label${shape}Measure`, {
    aggregate: t(AGGREGATE_PAST_KEYS[aggregate]),
    measure,
    property,
  });
}

export interface ChartActions {
  setProperty: (property: string) => void;
  setType: (type: ChartType) => void;
  toggleLabels: () => void;
  rename: () => void;
  remove: () => void;
}

export function chartMenuItems(
  chart: DashboardChart,
  properties: readonly string[],
  actions: ChartActions,
  t: T,
): MenuEntry[] {
  const choices = properties.includes(chart.property)
    ? properties
    : [chart.property, ...properties];
  return [
    ...choices.map((name) => ({
      id: `property:${name}`,
      label: t('dashboard.groupBy', { property: name }),
      checked: chart.property === name,
      onSelect: () => actions.setProperty(name),
    })),
    { kind: 'separator', id: 'type-sep' },
    ...CHART_TYPES.map((type) => ({
      id: `type:${type}`,
      label: t('dashboard.chartType', { type: t(CHART_TYPE_KEYS[type]) }),
      checked: chart.chartType === type,
      onSelect: () => actions.setType(type),
    })),
    { kind: 'separator', id: 'labels-sep' },
    {
      id: 'data-labels',
      label: t('dashboard.showDataLabels'),
      checked: chart.dataLabels,
      disabled: chart.chartType === 'table',
      onSelect: actions.toggleLabels,
    },
    {
      id: 'rename',
      label: t('dashboard.renameChart'),
      onSelect: actions.rename,
    },
    {
      id: 'remove',
      label: t('dashboard.removeChart'),
      onSelect: actions.remove,
    },
  ];
}

interface ChartTileProps {
  spec: DashboardChart;
  chart: ChartData | null;
  properties: readonly string[];
  language: Language;
  exportName: string;
  highlight?: ReadonlySet<string>;
  pngTitle: boolean;
  pngLegend: boolean;
  tableOpen: boolean;
  onChange: (patch: Partial<Omit<DashboardChart, 'id'>>) => void;
  onRemove: () => void;
  onSelectLabel: (label: string) => void;
  onColorModel: (colors: readonly string[]) => void;
}

export function ChartTile({
  spec,
  chart,
  properties,
  language,
  exportName,
  highlight,
  pngTitle,
  pngLegend,
  tableOpen,
  onChange,
  onRemove,
  onSelectLabel,
  onColorModel,
}: ChartTileProps) {
  const t = useT();
  const [renaming, setRenaming] = useState(false);
  const title = chartTitle(spec);
  const items = chartMenuItems(
    spec,
    properties,
    {
      setProperty: (property) => onChange({ property }),
      setType: (chartType) => onChange({ chartType }),
      toggleLabels: () => onChange({ dataLabels: !spec.dataLabels }),
      rename: () => setRenaming(true),
      remove: onRemove,
    },
    t,
  );
  const heading = renaming ? (
    <Input
      type="text"
      className="bsh-chart__rename"
      aria-label={t('dashboard.chartName')}
      maxLength={MAX_CHART_NAME}
      defaultValue={title}
      ref={(el) => {
        if (el && document.activeElement !== el) {
          el.focus();
          el.select();
        }
      }}
      onBlur={(e) => {
        const next = e.target.value.trim();
        onChange({ name: next && next !== spec.property ? next : undefined });
        setRenaming(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') setRenaming(false);
      }}
    />
  ) : (
    <h3 className="bsh-chart__title" title={title}>
      {title}
    </h3>
  );

  if (!chart || chart.data.length === 0 || chart.mixed || chart.unavailable) {
    const message = !chart
      ? {
          title: t('dashboard.noValuesTitle'),
          text: t('dashboard.noValuesText', { property: spec.property }),
        }
      : chart.mixed
        ? {
            title: t('dashboard.mixedUnitsTitle'),
            text: t('dashboard.mixedUnitsText', {
              units: (chart.units ?? []).join(', '),
            }),
          }
        : chart.unavailable
          ? {
              title: chart.measure
                ? t('dashboard.noNumericTitle')
                : t('dashboard.chooseNumericTitle'),
              text: chart.measure
                ? t('dashboard.needsNumbers', {
                    aggregate: t(
                      AGGREGATE_KEYS[chart.aggregate ?? 'count'],
                    ).toLocaleLowerCase(localeOf(language)),
                    measure: chart.measure,
                  })
                : t('dashboard.chooseNumericText'),
            }
          : {
              title: t('dashboard.noValuesTitle'),
              text: t('dashboard.noValuesText', { property: spec.property }),
            };
    return (
      <div className="bsh-tile">
        <div className="bsh-chart__tools">
          {heading}
          <TileMenu items={items} label={title} />
        </div>
        <StateBlock
          variant="empty"
          compact
          title={message.title}
          message={message.text}
        />
      </div>
    );
  }

  return (
    <div className="bsh-tile">
      {spec.chartType === 'table' ? (
        <ChartTable
          chart={chart}
          label={chartLabel(chart, 'table', t)}
          title={heading}
          menuItems={items}
          highlight={highlight}
          onSelectLabel={onSelectLabel}
          onColorModel={onColorModel}
        />
      ) : (
        <>
          <ChartCanvas
            kind={CANVAS_KIND[spec.chartType]}
            chart={chart}
            label={chartLabel(chart, spec.chartType, t)}
            title={heading}
            pngName={title}
            menuItems={items}
            dataLabels={spec.dataLabels}
            exportName={exportName}
            highlight={highlight}
            pngTitle={pngTitle}
            pngLegend={pngLegend}
            onSelectLabel={onSelectLabel}
            onColorModel={onColorModel}
          />
          <TileData chart={chart} language={language} open={tableOpen} />
        </>
      )}
    </div>
  );
}

function TileMenu({ items, label }: { items: MenuEntry[]; label: string }) {
  const t = useT();
  return (
    <Menu
      label={t('chart.optionsFor', { name: label })}
      title={t('chart.options')}
      trigger={<Icon name="more" size={16} />}
      items={() => items}
    />
  );
}

function TileData({
  chart,
  language,
  open,
}: {
  chart: ChartData;
  language: Language;
  open: boolean;
}) {
  const t = useT();
  const numeric = chart.aggregate && chart.aggregate !== 'count';
  return (
    <details className="bsh-details" open={open}>
      <summary>{t('dashboard.dataTable')}</summary>
      <Table className="bsh-table">
        <caption className="bsh-sr-only">
          {chart.measure
            ? t('dashboard.labelTableMeasure', {
                aggregate: t(AGGREGATE_KEYS[chart.aggregate ?? 'count']),
                measure: chart.measure,
                property: chart.property,
              })
            : t('dashboard.labelTableCount', { property: chart.property })}
        </caption>
        <TableHeader>
          <TableRow>
            <TableHead>{chart.property}</TableHead>
            {numeric && chart.aggregate ? (
              <TableHead numeric>
                {t(AGGREGATE_KEYS[chart.aggregate])}
                {chart.unit ? ` (${chart.unit})` : ''}
              </TableHead>
            ) : null}
            {chart.series?.map((series) => (
              <TableHead key={series.modelId} numeric>
                {series.label}
              </TableHead>
            ))}
            <TableHead numeric>{t('chart.count')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {chart.data.map((d, index) => (
            <TableRow key={d.label}>
              <TableCell>{d.label}</TableCell>
              {numeric ? (
                <TableCell numeric>
                  {d.value === undefined
                    ? '—'
                    : d.value.toLocaleString(localeOf(language), {
                        maximumFractionDigits: 2,
                      })}
                </TableCell>
              ) : null}
              {chart.series?.map((series) => (
                <TableCell key={series.modelId} numeric>
                  {series.counts[index] ?? 0}
                </TableCell>
              ))}
              <TableCell numeric>{d.count}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </details>
  );
}
