import type { MessageId } from '../i18n/en.js';
import { translateNow } from '../i18n/i18n.js';
import type { FailureReason } from './modelSet.js';

export interface FailureExplanation {
  title: string;
  text: string;
  retry: boolean;
}

const EXPLANATIONS: Record<
  FailureReason,
  { title: MessageId; text: MessageId; retry: boolean }
> = {
  processing: {
    title: 'failure.processing.title',
    text: 'failure.processing.text',
    retry: true,
  },
  access: {
    title: 'failure.access.title',
    text: 'failure.access.text',
    retry: true,
  },
  missing: {
    title: 'failure.missing.title',
    text: 'failure.missing.text',
    retry: true,
  },
  dimension: {
    title: 'failure.dimension.title',
    text: 'failure.dimension.text',
    retry: false,
  },
  region: {
    title: 'failure.region.title',
    text: 'failure.region.text',
    retry: false,
  },
  'no-viewable': {
    title: 'failure.noViewable.title',
    text: 'failure.noViewable.text',
    retry: false,
  },
  unknown: {
    title: 'failure.unknown.title',
    text: 'failure.unknown.text',
    retry: true,
  },
};

export function explainFailure(
  reason: FailureReason | undefined,
): FailureExplanation {
  const entry = EXPLANATIONS[reason ?? 'unknown'];
  return {
    title: translateNow(entry.title),
    text: translateNow(entry.text),
    retry: entry.retry,
  };
}
