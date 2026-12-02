import type { OpenModelsState, OpenModelsStore } from '../api/openModels.js';
import type { MenuEntry } from '../components/Menu.js';
import { translateNow } from '../i18n/i18n.js';

export function modelTabEntries(
  store: Pick<
    OpenModelsStore,
    'setView' | 'closeOthers' | 'reopenClosed' | 'canReopen'
  >,
  state: OpenModelsState,
  urn: string,
): MenuEntry[] {
  const entry = state.models.find((model) => model.urn === urn);
  if (!entry) return [];
  const remember = entry.remember !== false;
  const pinned = entry.pinned === true;
  const others = state.models.filter(
    (model) => model.urn !== urn && !model.pinned,
  ).length;
  const canReopen = store.canReopen();
  return [
    {
      id: 'tab.remember',
      label: translateNow('tab.remember'),
      description: translateNow('tab.rememberHint'),
      checked: remember,
      onSelect: () => store.setView(urn, { remember: !remember }),
    },
    {
      id: 'tab.pin',
      label: translateNow('tab.pin'),
      description: translateNow('tab.pinHint'),
      checked: pinned,
      onSelect: () => store.setView(urn, { pinned: !pinned }),
    },
    {
      id: 'tab.closeOthers',
      label: translateNow('tab.closeOthers'),
      description:
        others > 0
          ? translateNow('tab.closeOthersHint')
          : translateNow('tab.noOtherTabs'),
      ...(others > 0 ? {} : { disabled: true }),
      onSelect: () => store.closeOthers(urn),
    },
    {
      id: 'tab.reopen',
      label: translateNow('tab.reopenClosed'),
      description: canReopen
        ? translateNow('tab.reopenHint')
        : translateNow('layoutCmd.noClosedTabs'),
      ...(canReopen ? {} : { disabled: true }),
      onSelect: () => {
        store.reopenClosed();
      },
    },
  ];
}
