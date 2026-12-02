import { useEffect, useState } from 'react';
import { useSession, useSessionExpiry, useSignIn } from '../api/hooks.js';
import { useT } from '../i18n/i18n.js';
import { useSettings } from '../settings/SettingsContext.js';
import { Button } from '../ui/Button.js';
import { Icon } from './icons.js';

const TICK_MS = 15_000;

export function minutesLeft(expiresAt: number, now: number): number {
  return Math.max(0, Math.ceil((expiresAt - now) / 60_000));
}

export function SessionBanner() {
  const session = useSession();
  const ended = useSessionExpiry();
  const signIn = useSignIn();
  const t = useT();
  const { settings } = useSettings();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, []);
  const expiresInMs = session.data?.expiresInMs;
  const expiresAt =
    expiresInMs === undefined ? undefined : session.dataUpdatedAt + expiresInMs;
  const expired = ended || (expiresAt !== undefined && expiresAt <= now);
  const warn = settings.sessionWarnMinutes;
  const soon =
    !expired &&
    warn > 0 &&
    expiresAt !== undefined &&
    expiresAt - now <= warn * 60_000;
  if (!expired && !soon) return null;
  return (
    <div
      className="session-banner"
      data-state={expired ? 'ended' : 'soon'}
      role={expired ? 'alert' : 'status'}
    >
      <span className="session-banner__message">
        <Icon name="alert" size={16} />
        {expired
          ? t('session.ended')
          : t('session.endsSoon', {
              minutes: minutesLeft(expiresAt as number, now),
            })}
      </span>
      <Button
        variant="primary"
        onClick={() => signIn.mutate()}
        disabled={signIn.isPending}
      >
        {t('session.signInAgain')}
      </Button>
    </div>
  );
}
