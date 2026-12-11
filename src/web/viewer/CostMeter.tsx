import { MAX_COMBINED_MODELS } from '../../shared/combined.js';
import { translateNow, useT } from '../i18n/i18n.js';
import { formatParts, summarizeCost } from './costSummary.js';
import type { ModelInfo } from './modelSet.js';
import type { ViewerAdapter } from './ViewerAdapter.js';
import './viewer.css';

export interface CostMeterProps {
  adapter: ViewerAdapter | null;
  models: readonly ModelInfo[];
  warningOnly?: boolean;
}

export function costOf(
  adapter: ViewerAdapter | null,
  models: readonly ModelInfo[],
) {
  const weights = models
    .filter((model) => model.status === 'ready')
    .map((model) => adapter?.getModelWeight(model.id) ?? null);
  return summarizeCost(models.length, weights);
}

export function partsDetail(
  adapter: ViewerAdapter | null,
  models: readonly ModelInfo[],
): string | null {
  const { parts } = costOf(adapter, models);
  return parts === null
    ? null
    : translateNow('cost.parts', { parts: formatParts(parts) });
}

export function CostMeter({ adapter, models, warningOnly }: CostMeterProps) {
  const t = useT();
  const cost = costOf(adapter, models);
  if (warningOnly && !cost.warning) return null;
  return (
    <div className="app-viewer-cost" data-warn={cost.warning !== null}>
      {warningOnly ? null : (
        <span className="app-viewer-cost__count">
          {t('cost.count', { count: cost.count, max: MAX_COMBINED_MODELS })}
        </span>
      )}
      {!warningOnly && cost.parts !== null ? (
        <span className="app-viewer-cost__parts" title={t('cost.partsHint')}>
          {t('cost.parts', { parts: formatParts(cost.parts) })}
        </span>
      ) : null}
      {cost.warning ? (
        <span className="app-viewer-cost__warning" role="status">
          {cost.warning}
        </span>
      ) : null}
    </div>
  );
}
