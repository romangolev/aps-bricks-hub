import { flag, isRecord } from '../../shared/guards.js';
import type {
  Aggregate,
  ChartPaletteId,
  ChartType,
} from '../extensions/dashboardData.js';
import type { ElementAction } from '../extensions/elementActions.js';
import type { MessageId } from '../i18n/en.js';
import { lazyLabels } from '../i18n/lazyLabels.js';
import {
  APP_KEYS,
  defineRecord,
  type PersistedRecord,
  usePersisted,
} from '../storage.js';

export const CHART_PALETTE_IDS = [
  'default',
  'okabe-ito',
  'viridis',
  'contrast',
] as const satisfies readonly ChartPaletteId[];

export const CHART_PALETTE_LABELS = lazyLabels({
  default: 'chart.paletteDefault',
  'okabe-ito': 'chart.paletteOkabeIto',
  viridis: 'chart.paletteViridis',
  contrast: 'chart.paletteContrast',
} as const satisfies Record<ChartPaletteId, MessageId>);

export const AGGREGATE_KEYS = {
  count: 'dashboard.aggregateCount',
  sum: 'dashboard.aggregateSum',
  avg: 'dashboard.aggregateAvg',
  min: 'dashboard.aggregateMin',
  max: 'dashboard.aggregateMax',
} as const satisfies Record<Aggregate, MessageId>;

export const AGGREGATE_PAST_KEYS = {
  count: 'dashboard.aggregateCount',
  sum: 'dashboard.pastSum',
  avg: 'dashboard.pastAvg',
  min: 'dashboard.pastMin',
  max: 'dashboard.pastMax',
} as const satisfies Record<Aggregate, MessageId>;

export const ELEMENT_ACTION_KEYS = {
  select: 'elementAction.select',
  isolate: 'elementAction.isolate',
  hide: 'elementAction.hide',
  zoom: 'elementAction.zoom',
} as const satisfies Record<ElementAction, MessageId>;

export const CHART_TYPE_KEYS = {
  bar: 'dashboard.typeBar',
  hbar: 'dashboard.typeHbar',
  doughnut: 'dashboard.typeDoughnut',
  table: 'dashboard.typeTable',
} as const satisfies Record<ChartType, MessageId>;

export interface ChartSettings {
  palette: ChartPaletteId;
  patterns: boolean;
  dataTable: boolean;
}

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  palette: 'default',
  patterns: false,
  dataTable: false,
};

export const CHART_SETTINGS: PersistedRecord<ChartSettings> =
  defineRecord<ChartSettings>({
    key: APP_KEYS.preference.charts,
    initial: DEFAULT_CHART_SETTINGS,
    sanitize: (raw) => {
      const source = isRecord(raw) ? raw : {};
      return {
        palette:
          CHART_PALETTE_IDS.find((id) => id === source.palette) ??
          DEFAULT_CHART_SETTINGS.palette,
        patterns: flag(source.patterns, DEFAULT_CHART_SETTINGS.patterns),
        dataTable: flag(source.dataTable, DEFAULT_CHART_SETTINGS.dataTable),
      };
    },
  });

export function useChartSettings() {
  return usePersisted(CHART_SETTINGS);
}
