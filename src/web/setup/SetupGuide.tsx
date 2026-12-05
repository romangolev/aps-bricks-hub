import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { APP_NOT_PROVISIONED } from '../../shared/types.js';
import { childrenQueryOptions, sessionQueryOptions } from '../api/hooks.js';
import { ROOT_SCOPE } from '../api/scope.js';
import {
  CopyField,
  CUSTOM_INTEGRATION_HELP_URL,
} from '../components/tree/NoHubsHint.js';
import { translateNow, useT } from '../i18n/i18n.js';
import type { ModalBodyProps, ModalDefinition } from '../modal/types.js';
import { Button } from '../ui/Button.js';
import { IntegrationIllustration } from './IntegrationIllustration.js';

type Check =
  | 'idle'
  | 'checking'
  | 'teamHubs'
  | 'personalOnly'
  | 'empty'
  | 'notProvisioned'
  | 'failed';

export function SetupGuide({ close }: ModalBodyProps) {
  const t = useT();
  const { data: session } = useQuery({
    ...sessionQueryOptions,
    enabled: false,
  });
  const hubs = useQuery({
    ...childrenQueryOptions(ROOT_SCOPE),
    enabled: false,
  });
  const [check, setCheck] = useState<Check>('idle');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = async () => {
    setCheck('checking');
    const result = await hubs.refetch().catch(() => null);
    if (!mounted.current) return;
    if (!result || result.isError) {
      const code = (result?.error as { code?: string } | null)?.code;
      setCheck(code === APP_NOT_PROVISIONED ? 'notProvisioned' : 'failed');
      return;
    }
    const list = result.data ?? [];
    setCheck(
      list.length === 0
        ? 'empty'
        : list.some((hub) => hub.hubType !== 'personal')
          ? 'teamHubs'
          : 'personalOnly',
    );
  };

  return (
    <div className="setup">
      <p className="setup__intro">{t('setup.intro')}</p>
      <ol className="setup__steps">
        {session?.name ? (
          <li className="setup__step" data-done="true">
            <h3>
              {t('setup.signedInTitle')}{' '}
              <span className="visually-hidden">{t('setup.stepDone')}</span>
            </h3>
            <p>{t('setup.signedInBody', { name: session.name })}</p>
          </li>
        ) : null}
        <li className="setup__step">
          <h3>{t('setup.personalTitle')}</h3>
          <p>{t('setup.personalBody')}</p>
        </li>
        <li className="setup__step">
          <h3>{t('setup.teamTitle')}</h3>
          <p>{t('setup.teamBody')}</p>
          {session?.appClientId ? (
            <CopyField
              label={t('noHubs.clientId')}
              value={session.appClientId}
            />
          ) : null}
          <IntegrationIllustration label={t('setup.illustration')} />
          <ol className="setup__legend">
            <li>{t('setup.legend1')}</li>
            <li>{t('setup.legend2')}</li>
            <li>{t('setup.legend3')}</li>
          </ol>
          <p className="setup__note">{t('setup.adminOnly')}</p>
          <a
            className="no-hubs__link"
            href={CUSTOM_INTEGRATION_HELP_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('noHubs.howTo')}{' '}
            <span className="visually-hidden">{t('noHubs.opensInNewTab')}</span>
          </a>
        </li>
        <li className="setup__step">
          <h3>{t('setup.checkTitle')}</h3>
          <p>{t('setup.checkBody')}</p>
          <div className="no-hubs__actions">
            <Button
              size="small"
              onClick={() => void run()}
              disabled={check === 'checking'}
            >
              {t('noHubs.checkAgain')}
            </Button>
            <Button size="small" onClick={close}>
              {t('ui.close')}
            </Button>
          </div>
          <p className="setup__status" role="status" aria-live="polite">
            {check === 'idle' || check === 'checking'
              ? ''
              : t(`setup.result.${check}`)}
          </p>
        </li>
      </ol>
    </div>
  );
}

export const SETUP_GUIDE_MODAL: ModalDefinition = {
  id: 'setup.guide',
  get title() {
    return translateNow('setup.title');
  },
  size: 'lg',
  Body: SetupGuide,
};
