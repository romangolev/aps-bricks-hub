import type { MessageId } from './en.js';
import { translateNow } from './i18n.js';

export function lazyLabels<K extends string>(
  ids: Readonly<Record<K, MessageId>>,
): Record<K, string> {
  const labels = {} as Record<K, string>;
  for (const key of Object.keys(ids) as K[]) {
    Object.defineProperty(labels, key, {
      enumerable: true,
      get: () => translateNow(ids[key]),
    });
  }
  return labels;
}
