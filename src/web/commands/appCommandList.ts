import {
  applySummaryPreset,
  BUILT_IN_SUMMARY_PRESETS,
  SUMMARY_PRESETS,
  type SummaryPresetData,
} from '../extensions/summaryPresets.js';
import { translateNow } from '../i18n/i18n.js';
import { MODALS } from '../modal/registry.js';
import {
  listSettingsSections,
  openSettingsSection,
} from '../settings/settingsSections.js';
import { notify } from '../tasks/notifications.js';
import type { Theme } from '../theme/theme.js';
import { TOOLS } from '../tools/index.js';
import type { Command } from './types.js';
import { viewerCommands } from './viewerCommands.js';

export interface AppCommandState {
  theme: Theme;
  toggleTheme: () => void;
  signedIn: boolean;
  signingOut: boolean;
  signOut: () => void;
}

export function appCommands(state: AppCommandState): Command[] {
  const toolModals = new Set(TOOLS.all().map((tool) => tool.modalId));
  const presetCommand = (
    id: string,
    name: string,
    data: SummaryPresetData,
  ): Command => ({
    id,
    title: translateNow('summaryPreset.applyCommand', { name }),
    group: translateNow('command.group.summary'),
    icon: 'table',
    keywords: 'preset summary properties filter sort',
    run: () => {
      const applied = applySummaryPreset(data);
      notify(
        applied
          ? translateNow('summaryPreset.applied', { name })
          : translateNow('summaryPreset.applyFailed', { name }),
        { tone: applied ? 'success' : 'error' },
      );
    },
  });
  const presetCommands: Command[] = [
    ...BUILT_IN_SUMMARY_PRESETS.map((starter) =>
      presetCommand(
        `summary.preset.starter.${starter.id}`,
        starter.name,
        starter.data,
      ),
    ),
    ...SUMMARY_PRESETS.list().map((item) =>
      presetCommand(`summary.preset.${item.id}`, item.name, item.data),
    ),
  ];
  const windows = MODALS.filter((modal) => !toolModals.has(modal.id)).map(
    (modal): Command => ({
      id: `settings.${modal.id}`,
      title:
        modal.id === 'settings'
          ? translateNow('command.openSettings')
          : modal.title,
      group: translateNow('command.group.settings'),
      icon: 'settings',
      ...(modal.id === 'settings'
        ? {
            keywords:
              'preferences appearance theme density text size language units local data',
          }
        : {}),
      run: (host) => host.openModal(modal.id),
    }),
  );
  const sections = listSettingsSections().map(
    (section): Command => ({
      id: `settings.section.${section.id}`,
      title: translateNow('settings.sectionCommand', {
        section: section.label(),
      }),
      group: translateNow('command.group.settings'),
      icon: section.icon,
      ...(section.keywords ? { keywords: section.keywords } : {}),
      run: (host) => {
        openSettingsSection(section.id);
        host.openModal('settings');
      },
    }),
  );
  const signOutReason = !state.signedIn
    ? translateNow('account.notSignedIn')
    : state.signingOut
      ? translateNow('account.signingOut')
      : undefined;
  return [
    {
      id: 'theme.toggle',
      title: translateNow(
        state.theme === 'dark' ? 'command.themeToLight' : 'command.themeToDark',
      ),
      group: translateNow('command.group.appearance'),
      keywords: 'dark light mode',
      keys: ['mod+alt+t'],
      run: () => state.toggleTheme(),
    },
    ...windows,
    ...sections,
    ...presetCommands,
    ...viewerCommands(null),
    ...TOOLS.commands(null, TOOLS.snapshot()),
    {
      id: 'account.signout',
      title: translateNow('userMenu.signOut'),
      group: translateNow('command.group.account'),
      icon: 'logout',
      ...(signOutReason ? { disabled: signOutReason } : {}),
      run: () => state.signOut(),
    },
  ];
}
