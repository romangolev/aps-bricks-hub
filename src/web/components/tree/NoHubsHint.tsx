import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { childrenQueryOptions, sessionQueryOptions } from '../../api/hooks.js';
import { ROOT_SCOPE } from '../../api/scope.js';
import { useT } from '../../i18n/i18n.js';
import { useModalApi } from '../../modal/modalApi.js';
import { BSH_KEYS, defineRecord } from '../../storage.js';
import { Button } from '../../ui/Button.js';
import { EmptyDescription } from '../../ui/Empty.js';
import { Icon } from '../icons.js';
import { StateBlock } from '../StateBlock.js';

export const CUSTOM_INTEGRATION_HELP_URL =
  'https://help.autodesk.com/cloudhelp/ENU/Docs-Admin/files/hub-administration/Custom_Integrations.html';

type CopyStatus = 'idle' | 'copied' | 'failed';

function legacyCopy(text: string): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

async function writeClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return legacyCopy(text);
    }
  }
  return legacyCopy(text);
}

export function CopyField({ label, value }: { label: string; value: string }) {
  const t = useT();
  const id = useId();
  const [status, setStatus] = useState<CopyStatus>('idle');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    const ok = await writeClipboard(value);
    setStatus(ok ? 'copied' : 'failed');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 2500);
  };

  return (
    <div className="no-hubs__client">
      <span id={id} className="no-hubs__client-label">
        {label}
      </span>
      <div className="no-hubs__client-row">
        <code className="no-hubs__client-id">{value}</code>
        <Button size="small" onClick={() => void copy()} aria-describedby={id}>
          <Icon name={status === 'copied' ? 'check' : 'item'} size={14} />
          {t('noHubs.copy')}
        </Button>
        {status === 'copied' ? (
          <span className="no-hubs__copied" aria-hidden="true">
            {t('noHubs.copied')}
          </span>
        ) : null}
      </div>
      <span className="visually-hidden" role="status" aria-live="polite">
        {status === 'copied'
          ? t('noHubs.copied')
          : status === 'failed'
            ? t('noHubs.copyFailed', { field: label })
            : ''}
      </span>
    </div>
  );
}

function ProvisionFields({ clientId }: { clientId?: string }) {
  const t = useT();
  return clientId ? (
    <CopyField label={t('noHubs.clientId')} value={clientId} />
  ) : null;
}

export interface NoHubsHintProps {
  onCheckAgain: () => void;
}

const GUIDE_SEEN = defineRecord<boolean>({
  key: BSH_KEYS.personal.setupGuideSeen,
  initial: false,
  sanitize: (parsed) => parsed === true,
});

export function NoHubsHint({ onCheckAgain }: NoHubsHintProps) {
  const t = useT();
  const modal = useModalApi();
  useEffect(() => {
    if (modal && !GUIDE_SEEN.read()) {
      GUIDE_SEEN.write(true);
      modal.open('setup.guide');
    }
  }, [modal]);
  const { data: session } = useQuery({
    ...sessionQueryOptions,
    enabled: false,
  });
  const clientId = session?.appClientId;

  return (
    <StateBlock
      variant="empty"
      className="no-hubs"
      icon="hub"
      title={t('noHubs.title')}
      titleAs="h3"
    >
      <EmptyDescription>{t('noHubs.intro')}</EmptyDescription>
      <ol className="no-hubs__steps">
        <li>{t('noHubs.adminStep')}</li>
        <li>{t('noHubs.memberStep')}</li>
      </ol>
      <ProvisionFields clientId={clientId} />
      <div className="no-hubs__actions">
        <Button size="small" onClick={onCheckAgain}>
          {t('noHubs.checkAgain')}
        </Button>
        {modal ? (
          <Button size="small" onClick={() => modal.open('setup.guide')}>
            {t('setup.open')}
          </Button>
        ) : null}
        <a
          className="no-hubs__link"
          href={CUSTOM_INTEGRATION_HELP_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('noHubs.howTo')}{' '}
          <span className="visually-hidden">{t('noHubs.opensInNewTab')}</span>
        </a>
      </div>
    </StateBlock>
  );
}

export const HINT_DISMISSED_KEY = BSH_KEYS.personal.hubHint;

const DISMISSED = defineRecord<string[]>({
  key: HINT_DISMISSED_KEY,
  initial: [],
  sanitize: (parsed) =>
    Array.isArray(parsed)
      ? parsed.filter((owner): owner is string => typeof owner === 'string')
      : [],
});

export interface PersonalHubNoticeProps {
  onCheckAgain: () => void;
}

export function PersonalHubNotice({ onCheckAgain }: PersonalHubNoticeProps) {
  const t = useT();
  const { data: session } = useQuery({
    ...sessionQueryOptions,
    enabled: false,
  });
  const { data: hubs } = useQuery({
    ...childrenQueryOptions(ROOT_SCOPE),
    enabled: false,
  });
  const owner = session?.name ?? 'anonymous';
  const [dismissed, setDismissed] = useState<string[]>(() => DISMISSED.read());

  const personalOnly =
    hubs !== undefined &&
    hubs.length > 0 &&
    hubs.every((hub) => hub.hubType === 'personal');
  if (!personalOnly || dismissed.includes(owner)) {
    return null;
  }

  const dismiss = () => {
    const next = [...dismissed, owner];
    setDismissed(next);
    DISMISSED.write(next);
    document
      .querySelector<HTMLInputElement>('.doc-tree__search input')
      ?.focus();
  };

  const clientId = session?.appClientId;

  return (
    <section className="hub-notice" aria-labelledby="hub-notice-title">
      <div className="hub-notice__head">
        <h3 id="hub-notice-title" className="hub-notice__title">
          {t('noHubs.personalTitle')}
        </h3>
        <Button size="small" onClick={dismiss}>
          {t('ui.dismiss')}
        </Button>
      </div>
      <ol className="no-hubs__steps">
        <li>{t('noHubs.adminStep')}</li>
        <li>{t('noHubs.memberStep')}</li>
      </ol>
      <ProvisionFields clientId={clientId} />
      <div className="no-hubs__actions">
        <Button size="small" onClick={onCheckAgain}>
          {t('noHubs.checkAgain')}
        </Button>
        <a
          className="no-hubs__link"
          href={CUSTOM_INTEGRATION_HELP_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('noHubs.howTo')}{' '}
          <span className="visually-hidden">{t('noHubs.opensInNewTab')}</span>
        </a>
      </div>
    </section>
  );
}
