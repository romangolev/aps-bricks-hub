import { StateBlock } from '../components/StateBlock.js';
import { saveBlob } from '../extensions/download.js';
import { formatDateTime } from '../i18n/format.js';
import { useT } from '../i18n/i18n.js';
import { useSettings } from '../settings/SettingsContext.js';
import { Button } from '../ui/Button.js';
import { activityFile } from './activityExport.js';
import {
  type Notification,
  type NotificationStore,
  notifications,
} from './notifications.js';
import { useNotifications } from './useNotifications.js';

const TONE_LABEL = {
  info: 'activity.tone.info',
  success: 'activity.tone.success',
  warning: 'activity.tone.warning',
  error: 'activity.tone.error',
} as const satisfies Record<Notification['tone'], string>;

export function ActivityPane({
  store = notifications,
}: {
  store?: NotificationStore;
}) {
  const t = useT();
  const { log } = useNotifications(store);
  const { language } = useSettings().settings;
  const empty = log.length === 0;
  return (
    <div
      className="pane-activity"
      style={{
        display: 'flex',
        height: '100%',
        minHeight: 0,
        flexDirection: 'column',
      }}
    >
      <div
        className="pane-activity__toolbar"
        style={{
          display: 'flex',
          flex: '0 0 auto',
          gap: 'var(--space-2)',
          padding: 'var(--space-2) var(--space-3)',
          borderBottom: 'var(--border-hairline)',
        }}
      >
        <Button
          size="small"
          disabled={empty}
          onClick={() => {
            const file = activityFile(log);
            saveBlob(
              new Blob([file.text], { type: 'application/json' }),
              file.name,
            );
          }}
        >
          {t('activity.downloadLog')}
        </Button>
        <Button size="small" disabled={empty} onClick={() => store.clearLog()}>
          {t('activity.clearLog')}
        </Button>
      </div>
      {empty ? (
        <StateBlock
          variant="empty"
          title={t('activity.emptyTitle')}
          message={t('activity.emptyMessage')}
          icon="alert"
          compact
        />
      ) : (
        <ol
          className="activity-log"
          style={{
            display: 'flex',
            flex: '1 1 auto',
            flexDirection: 'column',
            gap: 'var(--space-2)',
            margin: 0,
            padding: 'var(--space-2) var(--space-3)',
            listStyle: 'none',
            overflowY: 'auto',
          }}
        >
          {log.map((entry) => (
            <li
              key={entry.id}
              className="activity-log__row"
              data-tone={entry.tone}
              style={{
                display: 'flex',
                gap: 'var(--space-2)',
                alignItems: 'baseline',
                fontSize: 'var(--text-13)',
              }}
            >
              <time
                dateTime={new Date(entry.createdAt).toISOString()}
                style={{
                  flex: '0 0 auto',
                  color: 'var(--color-fog)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatDateTime(entry.createdAt, language)}
              </time>
              <span
                className="activity-log__tone"
                style={{ flex: '0 0 auto', color: 'var(--color-fog)' }}
              >
                {t(TONE_LABEL[entry.tone])}
              </span>
              <span className="activity-log__message" style={{ minWidth: 0 }}>
                {entry.message}
              </span>
              {entry.detail ? (
                <span
                  className="activity-log__detail"
                  style={{ color: 'var(--color-fog)' }}
                >
                  {entry.detail}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
