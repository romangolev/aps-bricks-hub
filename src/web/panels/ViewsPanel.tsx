import { useEffect, useId, useState } from 'react';
import { StateBlock } from '../components/StateBlock.js';
import { useT } from '../i18n/i18n.js';
import { usePersisted } from '../storage.js';
import { useModels } from '../viewer/useModels.js';
import type { ViewerAdapter, ViewNode } from '../viewer/ViewerAdapter.js';
import {
  orderViews,
  switchView,
  VIEW_PREFS,
  viewPrefsFor,
  withFavorite,
  withHidden,
  withStartView,
} from '../viewer/views.js';
import { useResolvedAdapter } from './useScopedRows.js';
import './panels.css';
import { Button } from '../ui/Button.js';
import { Card, CardHeader, CardTitle } from '../ui/Card.js';
import { Select, SelectOption } from '../ui/Select.js';
import { ToggleButton } from '../ui/ToggleButton.js';

export interface ViewsPanelProps {
  adapter?: ViewerAdapter | null;
}

interface ListedViews {
  modelId: string;
  views: ViewNode[];
}

export function ViewsPanel({ adapter: override }: ViewsPanelProps) {
  const t = useT();
  const titleId = useId();
  const adapter = useResolvedAdapter(override);
  const models = useModels(adapter);
  const [prefs, setPrefs] = usePersisted(VIEW_PREFS);
  const [selected, setSelected] = useState<string | null>(null);
  const [listed, setListed] = useState<ListedViews | null>(null);
  const [pending, setPending] = useState<ViewNode | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [notice, setNotice] = useState('');
  const ready = models.filter((model) => model.status === 'ready');
  const model =
    ready.find((entry) => entry.id === selected) ?? ready[0] ?? null;
  const modelId = model?.id ?? null;
  const modelView = model?.view ?? '';

  useEffect(() => {
    if (!adapter || !modelId) {
      setListed(null);
      return;
    }
    let cancelled = false;
    adapter.listViews(modelId).then(
      (views) => {
        if (!cancelled) setListed({ modelId, views });
      },
      () => {
        if (!cancelled) setListed({ modelId, views: [] });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [adapter, modelId, modelView]);

  if (!adapter || !model) {
    return (
      <Card className="app-views" aria-labelledby={titleId}>
        <CardHeader>
          <CardTitle id={titleId}>{t('views.title')}</CardTitle>
        </CardHeader>
        <StateBlock
          variant="empty"
          title={t('views.noModelTitle')}
          message={t('views.noModelMessage')}
          compact
        />
      </Card>
    );
  }

  const urn = model.urn;
  const prefsForModel = viewPrefsFor(urn, prefs);
  const startView = prefsForModel.start;
  const views: ViewNode[] | null =
    listed && listed.modelId === modelId ? listed.views : null;
  const ordered = orderViews(views ?? [], prefsForModel);

  const toggleFavorite = (view: ViewNode, on: boolean) =>
    setPrefs((current) => withFavorite(current, urn, view.id, on));

  const toggleHidden = (view: ViewNode, on: boolean) =>
    setPrefs((current) => withHidden(current, urn, view.id, on));

  const toggleStart = (view: ViewNode) =>
    setPrefs((current) =>
      withStartView(current, urn, startView === view.id ? null : view.id),
    );

  const confirm = async () => {
    if (!pending) return;
    const target = pending;
    setPending(null);
    const result = await switchView(adapter, model.id, target);
    setNotice(
      result === 'dimension'
        ? t('views.dimensionNotice')
        : result === 'failed'
          ? t('views.switchFailed')
          : '',
    );
  };

  const row = (view: ViewNode) => {
    const favorite = prefsForModel.favorites.includes(view.id);
    const hidden = prefsForModel.hidden.includes(view.id);
    const start = startView === view.id;
    return (
      <li key={view.id} className="app-models__row" data-current={view.current}>
        <span className="app-muted">{view.role === '2d' ? '2D' : '3D'}</span>
        <span className="app-models__main">
          <span className="app-models__name">
            <span className="app-models__label">{view.name}</span>
            {view.current ? (
              <span className="app-muted">{t('views.current')}</span>
            ) : null}
            {start ? (
              <span className="app-muted">{t('views.start')}</span>
            ) : null}
          </span>
        </span>
        <span className="app-models__actions">
          <Button
            aria-label={t('views.openAria', { name: view.name })}
            disabled={view.current || hidden}
            onClick={() => {
              setNotice('');
              setPending(view);
            }}
          >
            {t('views.open')}
          </Button>
          <ToggleButton
            aria-label={t(
              favorite ? 'views.unfavoriteAria' : 'views.favoriteAria',
              { name: view.name },
            )}
            pressed={favorite}
            onClick={() => toggleFavorite(view, !favorite)}
          >
            {favorite ? t('views.unfavorite') : t('views.favorite')}
          </ToggleButton>
          <ToggleButton
            aria-label={t(hidden ? 'views.showAria' : 'views.hideAria', {
              name: view.name,
            })}
            pressed={hidden}
            onClick={() => toggleHidden(view, !hidden)}
          >
            {hidden ? t('views.show') : t('views.hide')}
          </ToggleButton>
          <ToggleButton
            aria-label={t(
              start ? 'views.clearStartAria' : 'views.setStartAria',
              { name: view.name },
            )}
            pressed={start}
            onClick={() => toggleStart(view)}
          >
            {start ? t('views.clearStart') : t('views.setStart')}
          </ToggleButton>
        </span>
      </li>
    );
  };

  const sections = [
    { key: 'favorites', title: t('views.favorites'), views: ordered.favorites },
    { key: 'views3d', title: t('views.views3d'), views: ordered.views3d },
    { key: 'sheets', title: t('views.sheets'), views: ordered.sheets },
  ];

  return (
    <Card className="app-views" aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle id={titleId}>{t('views.title')}</CardTitle>
      </CardHeader>
      {ready.length > 1 ? (
        <label className="app-models__ghost">
          <span>{t('views.model')}</span>
          <Select
            className="app-select"
            aria-label={t('views.model')}
            value={model.id}
            onValueChange={(next) => {
              setSelected(next);
              setPending(null);
              setNotice('');
            }}
          >
            {ready.map((entry) => (
              <SelectOption key={entry.id} value={entry.id}>
                {entry.name}
              </SelectOption>
            ))}
          </Select>
        </label>
      ) : null}
      {pending ? (
        <div className="app-models__tools">
          <p className="app-muted" role="alert">
            {t('views.switchConfirm', { name: pending.name })}
          </p>
          <Button onClick={() => void confirm()}>
            {t('views.switchView')}
          </Button>
          <Button onClick={() => setPending(null)}>{t('common.cancel')}</Button>
        </div>
      ) : null}
      {notice ? (
        <p className="app-error" role="status">
          {notice}
        </p>
      ) : null}
      {views === null ? (
        <StateBlock variant="loading" message={t('views.reading')} compact />
      ) : views.length === 0 ? (
        <StateBlock
          variant="empty"
          title={t('views.noViewsTitle')}
          message={t('views.noViewsMessage')}
          compact
        />
      ) : (
        <>
          {sections.map((section) =>
            section.views.length > 0 ? (
              <div key={section.key}>
                <h3 className="app-models__subtitle">{section.title}</h3>
                <ul className="app-models__list">{section.views.map(row)}</ul>
              </div>
            ) : null,
          )}
          {ordered.hidden.length > 0 ? (
            <>
              <div className="app-models__tools">
                <Button
                  aria-expanded={showHidden}
                  onClick={() => setShowHidden((on) => !on)}
                >
                  {t(showHidden ? 'views.hideHidden' : 'views.showHidden', {
                    count: ordered.hidden.length,
                  })}
                </Button>
              </div>
              {showHidden ? (
                <ul className="app-models__list">{ordered.hidden.map(row)}</ul>
              ) : null}
            </>
          ) : null}
        </>
      )}
      <p className="app-muted">{t('views.footer')}</p>
    </Card>
  );
}
