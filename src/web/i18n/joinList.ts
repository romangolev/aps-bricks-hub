import type { Language } from '../settings/settings.js';
import { localeOf } from './format.js';

export function joinList(
  items: readonly string[],
  language: Language,
  type: 'conjunction' | 'unit' = 'conjunction',
): string {
  return new Intl.ListFormat(localeOf(language), {
    style: 'long',
    type,
  }).format(items);
}
