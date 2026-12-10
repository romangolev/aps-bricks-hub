import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useRef, useState } from 'react';
import { memberLabel } from '../api/modelTitles.js';
import { StateBlock } from '../components/StateBlock.js';
import {
  MAX_SEARCH_RESULTS,
  runElementSearch,
  SEARCH_SPEC,
  type SearchOutcome,
} from '../extensions/elementSearch.js';
import { formatCount } from '../i18n/format.js';
import { useT } from '../i18n/i18n.js';
import { useSettings } from '../settings/SettingsContext.js';
import { usePersisted } from '../storage.js';
import { notify } from '../tasks/notifications.js';
import { startTask } from '../tasks/taskStore.js';
import type { ModelInfo } from '../viewer/modelSet.js';
import { elementId, saveSelectionSet } from '../viewer/selectionSets.js';
import { stableKeysFor } from '../viewer/setResolution.js';
import { useModels } from '../viewer/useModels.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';
import { PropertyPicker } from './PropertyPicker.js';
import { setMessages } from './SelectionSets.js';
import { useResolvedAdapter } from './useScopedRows.js';
import './panels.css';
import { Button } from '../ui/Button.js';
import { Card, CardHeader, CardTitle } from '../ui/Card.js';
import { Input } from '../ui/Input.js';

export interface SearchResultsPanelProps {
  adapter?: ViewerAdapter | null;
}

const ROW_HEIGHT = 28;

function labelOf(model: ModelInfo): string {
  return memberLabel(model.id, { file: model.name, v: model.version });
}

export function SearchResultsPanel({ adapter }: SearchResultsPanelProps) {
  const t = useT();
  const { language } = useSettings().settings;
  const resolved = useResolvedAdapter(adapter);
  const [spec, setSpec] = usePersisted(SEARCH_SPEC);
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);
  const [status, setStatus] = useState<'idle' | 'searching' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [showAttributes, setShowAttributes] = useState(false);
  const [saveName, setSaveName] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const models = useModels(resolved);
  const signature = models
    .map((model) => `${model.id}:${model.status}:${model.visible ? 1 : 0}`)
    .join('|');
  const signatureRef = useRef(signature);
  const outcomeRef = useRef(outcome);
  outcomeRef.current = outcome;

  const labels = new Map(models.map((model) => [model.id, labelOf(model)]));

  useEffect(() => {
    if (signatureRef.current === signature) return;
    signatureRef.current = signature;
    if (outcomeRef.current) setStale(true);
  }, [signature]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const search = async () => {
    if (!resolved || !spec.text.trim()) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus('searching');
    setError(null);
    const task = startTask({
      label: t('search.searching'),
      cancel: () => controller.abort(),
    });
    try {
      const result = await runElementSearch(resolved, spec, controller.signal);
      if (controller.signal.aborted) {
        task.finish(t('search.cancelled'));
        if (controllerRef.current === controller) setStatus('idle');
        return;
      }
      setOutcome(result);
      setStale(false);
      setStatus('idle');
      task.finish(
        t('search.results', {
          count: result.items.length,
          num: formatCount(result.items.length, language),
        }),
      );
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        task.finish(t('search.cancelled'));
        if (controllerRef.current === controller) setStatus('idle');
        return;
      }
      const message = err instanceof Error ? err.message : t('search.failed');
      setError(message);
      setStatus('error');
      task.fail(err);
    }
  };

  const save = async () => {
    if (!resolved || !outcome || !saveName?.trim()) return;
    let stable: Map<string, string>;
    try {
      stable = await stableKeysFor(resolved, outcome.items);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : t('search.saveFailed'), {
        tone: 'error',
      });
      return;
    }
    const result = saveSelectionSet(saveName, outcome.items, stable);
    if (result === 'ok') {
      notify(t('search.savedSet', { name: saveName.trim() }), {
        tone: 'success',
      });
      setSaveName(null);
    } else {
      notify(setMessages(language)[result], { tone: 'error' });
    }
  };

  const items = outcome?.items ?? [];
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });
  const none = items.length === 0;
  const failed = outcome?.failedModels ?? [];

  return (
    <Card className="abh-search" aria-label={t('search.title')}>
      <CardHeader className="abh-search__header">
        <CardTitle>{t('search.title')}</CardTitle>
        <span className="abh-muted">
          {outcome
            ? t('search.results', {
                count: items.length,
                num: formatCount(items.length, language),
              })
            : ''}
        </span>
      </CardHeader>
      <form
        className="abh-search__form"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <Input
          type="search"
          aria-label={t('search.title')}
          placeholder={t('search.placeholder')}
          value={spec.text}
          onChange={(event) =>
            setSpec((current) => ({ ...current, text: event.target.value }))
          }
        />
        <Button type="submit" disabled={!resolved || !spec.text.trim()}>
          {t('search.submit')}
        </Button>
        <Button
          aria-expanded={showAttributes}
          disabled={!resolved}
          onClick={() => setShowAttributes((open) => !open)}
        >
          {t('search.attributes')}
        </Button>
      </form>
      <div className="abh-search__actions">
        <Button
          disabled={!resolved || none}
          onClick={() => resolved?.selectModelIds(items)}
        >
          {t('search.selectAll')}
        </Button>
        <Button
          disabled={!resolved || none}
          onClick={() => resolved?.isolateModelIds(items)}
        >
          {t('models.isolate')}
        </Button>
        <Button
          disabled={!resolved || none}
          onClick={() => resolved?.fitToView(items)}
        >
          {t('search.fit')}
        </Button>
        <Button
          disabled={!resolved || none}
          onClick={() =>
            setSaveName((current) => (current === null ? '' : null))
          }
        >
          {t('search.saveAsSet')}
        </Button>
      </div>
      {saveName !== null ? (
        <form
          className="abh-search__save"
          aria-label={t('search.saveAsSet')}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <Input
            type="text"
            aria-label={t('search.setName')}
            placeholder={t('search.setNamePlaceholder')}
            value={saveName}
            onChange={(event) => setSaveName(event.target.value)}
          />
          <Button type="submit" disabled={!saveName.trim()}>
            {t('common.save')}
          </Button>
        </form>
      ) : null}
      {showAttributes && resolved ? (
        <PropertyPicker
          adapter={resolved}
          value={spec.attributes}
          onChange={(attributes) =>
            setSpec((current) => ({ ...current, attributes: [...attributes] }))
          }
          minimum={0}
        />
      ) : null}
      {!resolved ? (
        <StateBlock
          variant="empty"
          title={t('properties.noModelTitle')}
          message={t('search.noModelMessage')}
        />
      ) : null}
      {status === 'searching' ? (
        <StateBlock
          variant="loading"
          message={t('search.searching')}
          rows={3}
        />
      ) : null}
      {status === 'error' ? (
        <StateBlock
          variant="error"
          message={t('search.error')}
          detail={error ?? undefined}
          action={{ label: t('models.retry'), onClick: () => void search() }}
        />
      ) : null}
      {resolved && status === 'idle' && !outcome ? (
        <StateBlock
          variant="empty"
          title={t('search.idleTitle')}
          message={t('search.idleMessage')}
        />
      ) : null}
      {resolved && status === 'idle' && outcome && none ? (
        <StateBlock
          variant="empty"
          title={t('search.noMatchTitle')}
          message={t('search.noMatchMessage')}
        />
      ) : null}
      {outcome?.truncated ? (
        <p className="abh-search__notice">
          {t('search.truncated', {
            count: MAX_SEARCH_RESULTS,
            num: formatCount(MAX_SEARCH_RESULTS, language),
          })}
        </p>
      ) : null}
      {failed.length > 0 ? (
        <p className="abh-search__notice">
          {t('search.notSearched', {
            names: failed.map((id) => labels.get(id) ?? id).join(', '),
          })}
        </p>
      ) : null}
      {stale ? (
        <div className="abh-search__stale" role="status">
          <span>{t('search.stale')}</span>
          <Button onClick={() => void search()}>{t('search.again')}</Button>
        </div>
      ) : null}
      {items.length > 0 ? (
        <div
          className="abh-search__list"
          ref={scrollRef}
          role="listbox"
          aria-label={t('search.resultsList')}
        >
          <div
            className="abh-search__spacer"
            style={{ height: virtualizer.getTotalSize() }}
          >
            {virtualizer.getVirtualItems().map((virtual) => {
              const item = items[virtual.index];
              if (!item) return null;
              const name = outcome?.names.get(elementId(item));
              return (
                <button
                  key={elementId(item)}
                  type="button"
                  role="option"
                  aria-selected={false}
                  className="abh-search__row"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtual.start}px)`,
                  }}
                  onClick={() => {
                    if (!resolved) return;
                    resolved.selectModelIds([item]);
                    resolved.fitToView([item]);
                  }}
                >
                  <span
                    className="abh-search__name"
                    title={name ?? `#${item.dbId}`}
                  >
                    {name ?? `#${item.dbId}`}
                  </span>
                  <span className="abh-search__model">
                    {labels.get(item.modelId) ?? item.modelId}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
