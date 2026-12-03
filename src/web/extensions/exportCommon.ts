import { formatCount as formatLocalCount } from '../i18n/format.js';
import { translateNow } from '../i18n/i18n.js';
import { joinList } from '../i18n/joinList.js';
import { readSettings } from '../settings/settings.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';

export function formatCount(value: number): string {
  return formatLocalCount(Math.round(value), readSettings().language);
}

export function joinNotes(notes: readonly string[]): string {
  return joinList(notes, readSettings().language, 'unit');
}

export function exportFailed(reason?: string): string {
  return reason
    ? translateNow('export.failedWithReason', { reason })
    : translateNow('export.failed');
}

export function missingModels(adapter: ViewerAdapter): string[] {
  return adapter
    .getModels()
    .filter((model) => model.status !== 'ready')
    .map((model) => model.name);
}

export function tick(): Promise<void> {
  if (typeof MessageChannel === 'undefined') {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      channel.port2.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

export function tooLargeReason(maxBytes: number): string {
  return translateNow('export.tooLarge', {
    size: Math.round(maxBytes / (1024 * 1024)),
  });
}
