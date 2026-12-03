import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/i18n.js';
import { Button } from '../ui/Button.js';
import { Checkbox } from '../ui/Checkbox.js';
import { FieldLabel } from '../ui/Field.js';
import {
  clearLocalData,
  formatStorageBytes,
  storageReport,
} from './storageAudit.js';

function readoutLines(report: ReturnType<typeof storageReport>) {
  return report.families.filter((family) => family.keys > 0);
}

export function LocalDataSettings() {
  const t = useT();
  const report = storageReport();
  const [confirming, setConfirming] = useState(false);
  const [preferences, setPreferences] = useState(false);
  const [notice, setNotice] = useState('');
  const confirmRef = useRef<HTMLFieldSetElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const wasConfirming = useRef(false);
  const families = readoutLines(report);
  const canClear =
    report.personal.keys > 0 || (preferences && report.preference.keys > 0);

  useEffect(() => {
    if (confirming) {
      wasConfirming.current = true;
      confirmRef.current?.focus();
      return;
    }
    if (wasConfirming.current) {
      wasConfirming.current = false;
      if (triggerRef.current && !triggerRef.current.disabled) {
        triggerRef.current.focus();
      } else {
        statusRef.current?.focus();
      }
    }
  }, [confirming]);

  const clear = () => {
    const result = clearLocalData({ preferences });
    setConfirming(false);
    const cleared = t('localData.cleared', {
      count: result.keys,
      size: formatStorageBytes(result.bytes),
    });
    const prefs = preferences
      ? t('localData.prefsReset')
      : t('localData.prefsKept');
    setNotice(`${cleared} ${prefs}`);
  };

  return (
    <section
      className="settings__section"
      aria-labelledby="settings-local-data"
    >
      <h3 id="settings-local-data" className="settings__heading">
        {t('settings.localData')}
      </h3>
      <p className="settings__hint">
        {t('localData.summary', {
          count: report.total.keys,
          total: formatStorageBytes(report.total.bytes),
          personal: formatStorageBytes(report.personal.bytes),
          preference: formatStorageBytes(report.preference.bytes),
        })}
      </p>
      {families.length > 0 ? (
        <ul
          className="settings__readout"
          aria-label={t('localData.usageLabel')}
        >
          {families.map((family) => (
            <li key={family.id} className="settings__readout-row">
              <span className="settings__readout-name">
                {family.kind === 'other'
                  ? t('localData.familyNotCleared', { name: family.label })
                  : family.label}
              </span>
              <span>
                {t('storage.familyUsage', {
                  count: family.keys,
                  size: formatStorageBytes(family.bytes),
                })}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="settings__hint">{t('localData.empty')}</p>
      )}
      {confirming ? (
        <fieldset
          ref={confirmRef}
          tabIndex={-1}
          className="settings__confirm"
          aria-label={t('localData.confirmLabel')}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            setConfirming(false);
          }}
        >
          <p className="settings__total">
            {t('localData.confirmClear', {
              count: report.personal.keys,
              size: formatStorageBytes(report.personal.bytes),
            })}
          </p>
          <FieldLabel layout="inline">
            <Checkbox
              checked={preferences}
              disabled={report.preference.keys === 0}
              onChange={(event) => setPreferences(event.target.checked)}
            />
            {t('localData.alsoResetPrefs', {
              count: report.preference.keys,
              size: formatStorageBytes(report.preference.bytes),
            })}
          </FieldLabel>
          <div className="settings__actions">
            <Button variant="primary" disabled={!canClear} onClick={clear}>
              {t('localData.clearConfirm')}
            </Button>
            <Button onClick={() => setConfirming(false)}>
              {t('ui.cancel')}
            </Button>
          </div>
        </fieldset>
      ) : (
        <div className="settings__actions">
          <Button
            ref={triggerRef}
            disabled={report.total.keys === 0}
            onClick={() => setConfirming(true)}
          >
            {t('localData.clear')}
          </Button>
        </div>
      )}
      <p ref={statusRef} role="status" tabIndex={-1} className="settings__hint">
        {notice}
      </p>
    </section>
  );
}
