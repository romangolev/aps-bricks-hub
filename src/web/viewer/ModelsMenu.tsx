import { MAX_COMBINED_MODELS } from '../../shared/combined.js';
import { Icon } from '../components/icons.js';
import { Menu, type MenuEntry } from '../components/Menu.js';
import { translateNow, useT } from '../i18n/i18n.js';
import { useSettings } from '../settings/SettingsContext.js';
import { CostMeter, partsDetail } from './CostMeter.js';
import { explainFailure } from './failureExplainer.js';
import {
  farApartMessage,
  type ModelInfo,
  type ModelSpread,
} from './modelSet.js';
import type { ViewerAdapter } from './ViewerAdapter.js';

export interface ModelsMenuProps {
  adapter?: ViewerAdapter | null;
  models: readonly ModelInfo[];
  onToggle: (id: string, visible: boolean) => void;
  onRemove: (id: string) => void;
  onRetry?: (id: string) => void;
  onAdd?: () => void;
  spread?: ModelSpread | null;
  together?: boolean;
  onBringTogether?: () => void;
  onRestorePositions?: () => void;
}

function showLabel(model: ModelInfo): string {
  const key =
    model.status === 'loading'
      ? 'viewerModels.showNamedLoading'
      : model.status === 'error'
        ? 'viewerModels.showNamedFailed'
        : 'viewerModels.showNamed';
  return translateNow(key, { name: model.name });
}

function failureText(model: ModelInfo): string {
  if (!model.reason || model.reason === 'unknown') return model.error ?? '';
  const { title, text } = explainFailure(model.reason);
  return translateNow('viewerModels.failureText', { title, text });
}

export function modelsMenuEntries({
  models,
  onToggle,
  onRemove,
  onRetry,
  onAdd,
  spread,
  together,
  onBringTogether,
  onRestorePositions,
}: ModelsMenuProps): MenuEntry[] {
  const entries: MenuEntry[] = [];
  if (together && onRestorePositions) {
    entries.push({
      id: 'restore-positions',
      label: translateNow('viewerModels.restorePositions'),
      onSelect: onRestorePositions,
    });
    entries.push({ kind: 'separator', id: 'positions-separator' });
  } else if (spread?.farApart && onBringTogether) {
    entries.push({
      id: 'bring-together',
      label: translateNow('viewerModels.bringTogether'),
      onSelect: onBringTogether,
    });
    entries.push({ kind: 'separator', id: 'positions-separator' });
  }
  for (const model of models) {
    entries.push({
      id: `show:${model.id}`,
      label: showLabel(model),
      checked: model.status === 'ready' ? model.visible : false,
      disabled: model.status !== 'ready',
      onSelect: () => onToggle(model.id, !model.visible),
    });
  }
  const failed = models.filter(
    (model) => model.status === 'error' && explainFailure(model.reason).retry,
  );
  if (onRetry && failed.length > 0) {
    entries.push({ kind: 'separator', id: 'retry-separator' });
    for (const model of failed) {
      entries.push({
        id: `retry:${model.id}`,
        label: translateNow('viewerModels.retryNamed', { name: model.name }),
        onSelect: () => onRetry(model.id),
      });
    }
  }
  entries.push({ kind: 'separator', id: 'remove-separator' });
  for (const model of models) {
    entries.push({
      id: `remove:${model.id}`,
      label: translateNow('viewerModels.removeNamed', { name: model.name }),
      icon: 'close',
      onSelect: () => onRemove(model.id),
    });
  }
  if (onAdd) {
    const full = models.length >= MAX_COMBINED_MODELS;
    entries.push({ kind: 'separator', id: 'add-separator' });
    entries.push({
      id: 'add',
      label: full
        ? translateNow('viewerModels.addLimit', { max: MAX_COMBINED_MODELS })
        : translateNow('viewerModels.add'),
      disabled: full,
      onSelect: onAdd,
    });
  }
  return entries;
}

export function ModelsMenu(props: ModelsMenuProps) {
  const t = useT();
  const { language } = useSettings().settings;
  const failed = props.models.filter((model) => model.status === 'error');
  const label = t('viewerModels.menuLabel', { count: props.models.length });
  const parts = partsDetail(props.adapter ?? null, props.models);
  return (
    <div className="bsh-viewer-models">
      <Menu
        label={label}
        title={
          parts ? t('viewerModels.menuTitleWithParts', { label, parts }) : label
        }
        align="start"
        triggerClassName="bsh-viewer-models__trigger"
        trigger={
          <>
            <Icon name="layers" size={14} />
            <span>
              {t('viewerModels.triggerCount', {
                count: props.models.length,
                max: MAX_COMBINED_MODELS,
              })}
            </span>
          </>
        }
        items={() => modelsMenuEntries(props)}
      />
      <CostMeter
        adapter={props.adapter ?? null}
        models={props.models}
        warningOnly
      />
      {props.spread?.farApart ? (
        <div className="bsh-viewer-models__far" role="status">
          <p className="bsh-viewer-models__far-text">
            {farApartMessage(props.spread, language)}
          </p>
          <p className="bsh-viewer-models__far-note">
            {t('viewerModels.viewOnlyNote')}
          </p>
          {props.together && props.onRestorePositions ? (
            <button
              type="button"
              className="bsh-viewer-models__far-action"
              onClick={props.onRestorePositions}
            >
              {t('viewerModels.restorePositions')}
            </button>
          ) : props.onBringTogether ? (
            <button
              type="button"
              className="bsh-viewer-models__far-action"
              onClick={props.onBringTogether}
            >
              {t('viewerModels.bringTogether')}
            </button>
          ) : null}
        </div>
      ) : null}
      {failed.length > 0 ? (
        <ul
          className="bsh-viewer-models__errors"
          aria-label={t('viewerModels.failedList')}
        >
          {failed.map((model) => (
            <li key={model.id} className="bsh-viewer-models__error">
              <span className="bsh-viewer-models__error-name">
                {model.name}
              </span>
              <span
                className="bsh-viewer-models__error-text"
                title={model.error}
              >
                {failureText(model)}
              </span>
              <span className="bsh-viewer-models__error-actions">
                {props.onRetry && explainFailure(model.reason).retry ? (
                  <button
                    type="button"
                    className="bsh-viewer-models__remove"
                    aria-label={t('viewerModels.retryNamed', {
                      name: model.name,
                    })}
                    onClick={() => props.onRetry?.(model.id)}
                  >
                    {t('viewerModels.retry')}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="bsh-viewer-models__remove"
                  onClick={() => props.onRemove(model.id)}
                >
                  {t('viewerModels.remove')}
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
