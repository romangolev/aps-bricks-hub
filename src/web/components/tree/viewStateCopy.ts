import {
  type ViewState,
  viewableFor,
  viewStateOf,
} from '../../../shared/viewState.js';
import type { MessageId } from '../../i18n/en.js';
import { translateNow } from '../../i18n/i18n.js';

export interface ViewStateCopy {
  readonly label: string;
  readonly reason: string;
}

function copyOf(
  label: MessageId,
  reason: MessageId,
  withAction = false,
): ViewStateCopy {
  return {
    get label() {
      return translateNow(label);
    },
    get reason() {
      return translateNow(
        reason,
        withAction ? { action: translateNow('viewState.action') } : undefined,
      );
    },
  };
}

export const VIEW_STATE_COPY: Record<ViewState, ViewStateCopy> = {
  ready: copyOf('viewState.ready.label', 'viewState.ready.reason'),
  unknown: copyOf('viewState.unknown.label', 'viewState.unknown.reason'),
  processing: copyOf(
    'viewState.processing.label',
    'viewState.processing.reason',
  ),
  failed: copyOf('viewState.failed.label', 'viewState.failed.reason', true),
  'no-geometry': copyOf(
    'viewState.noGeometry.label',
    'viewState.noGeometry.reason',
    true,
  ),
  'not-translated': copyOf(
    'viewState.notTranslated.label',
    'viewState.notTranslated.reason',
    true,
  ),
};

export function reasonFor(state: ViewState, checked?: boolean): string {
  return state === 'unknown' && checked === false
    ? translateNow('viewState.notChecked')
    : VIEW_STATE_COPY[state].reason;
}

export { viewStateOf };

export function blockedNotice(node: {
  kind: string;
  viewState?: ViewState;
}): string | null {
  if (node.kind !== 'version') {
    return null;
  }
  const state = viewStateOf(node);
  return viewableFor(state) ? null : VIEW_STATE_COPY[state].reason;
}
