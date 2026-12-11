import { type ChangeEvent, useRef, useState } from 'react';
import { saveBlob } from '../extensions/download.js';
import { formatCount, formatFixed } from '../i18n/format.js';
import { useT } from '../i18n/i18n.js';
import { usePersisted } from '../storage.js';
import {
  exportSaved,
  importSaved,
  MAX_IMPORT_BYTES,
  MAX_ITEMS,
  MAX_TOTAL_BYTES,
  SAVED,
  type SavedItem,
  savedBytes,
} from '../store/savedStore.js';
import { notify } from '../tasks/notifications.js';
import { Button } from '../ui/Button.js';
import { useSettings } from './SettingsContext.js';
import type { Language } from './settings.js';

export const SAVED_EXPORT_FILE = 'app-saved.json';

interface Notice {
  text: string;
  error: boolean;
}

function counts(items: readonly SavedItem[], empty: string): string {
  const byKind = new Map<string, number>();
  for (const item of items) {
    byKind.set(item.kind, (byKind.get(item.kind) ?? 0) + 1);
  }
  if (!byKind.size) return empty;
  return [...byKind].map(([kind, n]) => `${kind}: ${n}`).join(', ');
}

function bytesLabel(value: number, language: Language): string {
  if (value >= 1_000_000)
    return `${formatFixed(value / 1_000_000, 1, language)} MB`;
  if (value >= 1000)
    return `${formatCount(Math.round(value / 1000), language)} KB`;
  return `${formatCount(value, language)} B`;
}

export function SavedItemsSettings() {
  const t = useT();
  const { language } = useSettings().settings;
  const input = useRef<HTMLInputElement>(null);
  const [items] = usePersisted(SAVED);
  const [notice, setNotice] = useState<Notice | null>(null);

  const report = (next: Notice) => {
    setNotice(next);
    notify(next.text, { tone: next.error ? 'error' : 'success' });
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const target = event.target;
    const file = target.files?.[0];
    target.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      report({ text: t('savedItems.tooLarge'), error: true });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      report({ text: t('savedItems.unreadable'), error: true });
      return;
    }
    const result = importSaved(text);
    if (result.error) {
      report({ text: result.error, error: true });
      return;
    }
    const parts = [t('savedItems.imported', { count: result.accepted })];
    if (result.rejected) {
      parts.push(t('savedItems.skipped', { count: result.rejected }));
    }
    if (result.older) {
      parts.push(t('savedItems.older', { count: result.older }));
    }
    if (result.dropped) {
      parts.push(
        t('savedItems.dropped', { count: result.dropped, max: MAX_ITEMS }),
      );
    }
    report({ text: parts.join(' '), error: false });
  };

  return (
    <section className="settings__section" aria-labelledby="settings-saved">
      <h3 id="settings-saved" className="settings__heading">
        {t('settings.savedItems')}
      </h3>
      <p className="settings__hint">
        {t('savedItems.hint', {
          counts: counts(items, t('savedItems.none')),
          used: bytesLabel(savedBytes(), language),
          max: bytesLabel(MAX_TOTAL_BYTES, language),
        })}
      </p>
      <div className="settings__actions">
        <Button
          onClick={() =>
            saveBlob(
              new Blob([exportSaved()], { type: 'application/json' }),
              SAVED_EXPORT_FILE,
            )
          }
        >
          {t('savedItems.export')}
        </Button>
        <Button onClick={() => input.current?.click()}>
          {t('savedItems.import')}
        </Button>
        <input
          ref={input}
          type="file"
          aria-label={t('savedItems.fileLabel')}
          accept="application/json,.json"
          className="visually-hidden"
          onChange={onFile}
        />
      </div>
      <p
        role={notice?.error ? 'alert' : 'status'}
        className="settings__hint"
        data-error={notice?.error ? 'true' : undefined}
      >
        {notice?.text}
      </p>
    </section>
  );
}
