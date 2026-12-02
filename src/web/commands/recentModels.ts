import type { ModelContext } from '../api/modelContext.js';
import { listRecentModels } from '../api/modelStore.js';
import { modelTabTitle } from '../api/modelTitles.js';
import { translateNow } from '../i18n/i18n.js';
import { readSettings } from '../settings/settings.js';
import type { Command } from './types.js';

export function recentModelCommands(
  openModel: (urn: string, context: ModelContext) => void,
  models: ReadonlyArray<{ urn: string } & ModelContext> = listRecentModels(),
): Command[] {
  return models
    .slice(0, readSettings().recentsLength)
    .map(({ urn, ...context }) => ({
      id: `model.recent.${urn}`,
      title: translateNow('recentModels.open', {
        label: modelTabTitle(urn, context).label,
      }),
      group: translateNow('command.group.recentModels'),
      keywords: 'jump recent model',
      icon: 'model',
      run: () => openModel(urn, context),
    }));
}
