import { Icon } from '../components/icons.js';
import { formatCount } from '../extensions/exportCommon.js';
import {
  DEFAULT_HEALTH_KPI_OPTIONS,
  type HealthKpiOptions,
  type HealthKpiTile,
  sanitizeHealthKpiOptions,
} from '../extensions/healthKpis.js';
import { useT } from '../i18n/i18n.js';
import { defineRecord } from '../storage.js';
import './panels.css';

export const HEALTH_KPI_SETTINGS = defineRecord<HealthKpiOptions>({
  key: 'app.pane.dashboard.health.v1',
  initial: DEFAULT_HEALTH_KPI_OPTIONS,
  sanitize: sanitizeHealthKpiOptions,
});

const TONE_ICONS = {
  good: 'check',
  bad: 'alert',
} as const;

export interface HealthKpisProps {
  tiles: readonly HealthKpiTile[];
  onSelect: (tile: HealthKpiTile) => void;
}

function percentOf(share: number): string {
  return `${Math.round(share * 100)}%`;
}

export function HealthKpis({ tiles, onSelect }: HealthKpisProps) {
  const t = useT();
  if (tiles.length === 0) return null;
  return (
    <section className="app-kpis" aria-label={t('kpi.modelHealth')}>
      <h3 className="app-kpis__title">{t('kpi.modelHealth')}</h3>
      <ul className="app-kpis__list">
        {tiles.map((tile) => {
          const elements = tile.id === 'elements';
          const shown = elements
            ? formatCount(tile.value)
            : percentOf(tile.share);
          const detail = elements
            ? tile.text
            : `${formatCount(tile.value)} · ${tile.text}`;
          const body = (
            <>
              <span className="app-kpi__label">
                {tile.tone !== 'neutral' ? (
                  <Icon
                    name={TONE_ICONS[tile.tone]}
                    size={14}
                    className="app-kpi__icon"
                  />
                ) : null}
                {tile.label}
              </span>
              <span className="app-kpi__value">{shown}</span>
              <span className="app-kpi__detail">{detail}</span>
            </>
          );
          return (
            <li key={tile.id} className="app-kpis__item">
              {tile.offenders.length > 0 ? (
                <button
                  type="button"
                  className="app-kpi"
                  data-tone={tile.tone}
                  aria-label={`${tile.label}: ${shown}. ${detail}`}
                  onClick={() => onSelect(tile)}
                >
                  {body}
                </button>
              ) : (
                <div className="app-kpi" data-tone={tile.tone}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
