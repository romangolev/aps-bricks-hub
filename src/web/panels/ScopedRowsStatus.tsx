import { StateBlock } from '../components/StateBlock.js';
import { formatCount } from '../i18n/format.js';
import { useT } from '../i18n/i18n.js';
import { useSettings } from '../settings/SettingsContext.js';
import { Button } from '../ui/Button.js';
import { Progress } from '../ui/Progress.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';
import { FailedModels, UnavailableModels } from './ModelScope.js';
import type { ScopedRows } from './useScopedRows.js';

export function ScopedRowsStatus({
  state,
  resolved,
}: {
  state: ScopedRows;
  resolved: ViewerAdapter | null;
}) {
  const t = useT();
  const { language } = useSettings().settings;
  return (
    <>
      {state.status === 'hidden' ? (
        <StateBlock
          variant="empty"
          compact
          title={t('rowsStatus.hiddenTitle')}
          message={t('rowsStatus.hiddenMessage')}
        />
      ) : null}
      {resolved && state.status === 'loading' ? (
        <div className="abh-summary__progress">
          <Progress
            label={t('rowsStatus.reading')}
            max={state.progress?.total || 100}
            value={state.progress?.total ? state.progress.loaded : null}
          />
          <span role="status">
            {state.progress && state.progress.total > 0
              ? t(
                  state.progress.partial
                    ? 'rowsStatus.progressPartial'
                    : 'rowsStatus.progress',
                  {
                    loaded: formatCount(state.progress.loaded, language),
                    total: formatCount(state.progress.total, language),
                  },
                )
              : t('rowsStatus.reading')}
          </span>
          {state.partialRows.length > 0 && state.progress ? (
            <span role="status">
              {t('rowsStatus.partialRows', {
                loaded: formatCount(state.partialRows.length, language),
                total: formatCount(state.progress.total, language),
              })}
            </span>
          ) : null}
          <Button onClick={state.cancel}>{t('common.cancel')}</Button>
        </div>
      ) : null}
      {state.status === 'ready' || state.status === 'cancelled' ? (
        <>
          <UnavailableModels models={state.models.unavailable} />
          <FailedModels
            names={state.failed}
            unavailable={state.models.unavailable}
          />
        </>
      ) : null}
      {resolved && state.status === 'ready' && state.pending ? (
        <StateBlock
          variant="loading"
          compact
          message={t('rowsStatus.reading')}
          rows={3}
        />
      ) : null}
      {state.status === 'ready' && state.stale ? (
        <div className="abh-summary__partial" role="status">
          <span>{t('rowsStatus.stale')}</span>
          <Button onClick={state.refresh}>{t('common.refresh')}</Button>
        </div>
      ) : null}
      {state.status === 'error' ? (
        <StateBlock
          variant="error"
          compact
          message={t('rowsStatus.error')}
          detail={state.message}
          action={{ label: t('models.retry'), onClick: state.refresh }}
        />
      ) : null}
      {state.status === 'cancelled' ? (
        <div className="abh-summary__partial" role="status">
          <span>
            {state.total > 0
              ? t('rowsStatus.cancelledPartial')
              : t('rowsStatus.cancelledEmpty')}
          </span>
          <Button onClick={state.refresh}>{t('rowsStatus.readAgain')}</Button>
        </div>
      ) : null}
    </>
  );
}
