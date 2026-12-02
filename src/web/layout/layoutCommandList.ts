import type { Command } from '../commands/types.js';
import { translateNow } from '../i18n/i18n.js';
import { notify } from '../tasks/notifications.js';
import { dockOnlyReason, lockedReason } from './layoutApply.js';
import type { LayoutApi } from './layoutContext.js';
import { type PaneCommandContext, paneCommands } from './paneRegistry.js';

export function paneCommandContext(layout: LayoutApi): PaneCommandContext {
  const editable = layout.locked
    ? lockedReason()
    : layout.mode === 'dock'
      ? undefined
      : dockOnlyReason();
  const createReason = layout.locked
    ? lockedReason()
    : layout.canAddInstance
      ? undefined
      : translateNow('command.openModelFirst');
  return {
    isOpen: layout.isOpen,
    toggle: layout.togglePane,
    create: layout.addInstance,
    focus: layout.focusPane,
    ...(editable ? { toggleDisabled: editable } : {}),
    ...(createReason ? { createDisabled: createReason } : {}),
  };
}

export function layoutCommands(layout: LayoutApi): Command[] {
  const docked = layout.mode === 'dock';
  const reason = (disabled: string | undefined) =>
    disabled ? { disabled } : {};
  return [
    ...paneCommands(paneCommandContext(layout)),
    {
      id: 'layout.present',
      title: translateNow(
        layout.presenting ? 'layoutCmd.exitPresent' : 'layoutCmd.present',
      ),
      group: translateNow('command.group.layout'),
      keywords: 'presentation fullscreen',
      keys: ['mod+alt+p'],
      menu: 'present',
      ...reason(
        layout.presenting
          ? undefined
          : !docked
            ? dockOnlyReason()
            : layout.canPresent
              ? undefined
              : translateNow('command.openModelFirst'),
      ),
      run: () => layout.setPresenting(!layout.presenting),
    },
    {
      id: 'layout.lock',
      title: translateNow(
        layout.locked ? 'layoutCmd.unlock' : 'layoutCmd.lock',
      ),
      group: translateNow('command.group.layout'),
      keys: ['mod+alt+l'],
      menu: 'lock',
      run: () => layout.setLocked(!layout.locked),
    },
    {
      id: 'tabs.reopen',
      title: translateNow('tab.reopenClosed'),
      group: translateNow('command.group.tabs'),
      keywords: 'undo close restore model',
      menu: 'hook',
      ...reason(
        layout.canReopen() ? undefined : translateNow('layoutCmd.noClosedTabs'),
      ),
      run: () => {
        layout.reopenClosed();
      },
    },
    {
      id: 'tabs.closeOthers',
      title: translateNow('tab.closeOthers'),
      group: translateNow('command.group.tabs'),
      keywords: 'pinned tabs close all but this model',
      menu: 'hook',
      ...reason(
        layout.activeModel ? undefined : translateNow('command.openModelFirst'),
      ),
      run: () => layout.closeOthers(),
    },
    {
      id: 'layout.reset',
      title: translateNow('layout.reset'),
      group: translateNow('command.group.layout'),
      menu: 'reset',
      ...reason(layout.locked ? lockedReason() : undefined),
      run: () => layout.resetLayout(),
    },
    {
      id: 'layout.undo',
      title: translateNow('layoutCmd.undo'),
      group: translateNow('command.group.layout'),
      keywords: 'back revert move close collapse',
      keys: ['mod+z'],
      scope: 'dock',
      ...reason(
        layout.locked
          ? lockedReason()
          : !docked
            ? dockOnlyReason()
            : layout.canUndo
              ? undefined
              : translateNow('layoutCmd.nothingToUndo'),
      ),
      run: () => {
        if (!layout.undoLayout()) return;
        notify(translateNow('layoutCmd.restored'), {
          action: {
            label: translateNow('layoutCmd.redoAction'),
            run: () => void layout.redoLayout(),
          },
        });
      },
    },
    {
      id: 'layout.redo',
      title: translateNow('layoutCmd.redo'),
      group: translateNow('command.group.layout'),
      keys: ['mod+shift+z', 'mod+y'],
      scope: 'dock',
      ...reason(
        layout.locked
          ? lockedReason()
          : !docked
            ? dockOnlyReason()
            : layout.canRedo
              ? undefined
              : translateNow('layoutCmd.nothingToRedo'),
      ),
      run: () => void layout.redoLayout(),
    },
    {
      id: 'layout.workspace.save',
      title: translateNow('workspace.saveAs'),
      group: translateNow('command.group.workspaces'),
      keywords: 'preset arrangement named',
      menu: 'hook',
      ...reason(docked ? undefined : dockOnlyReason()),
      run: () => layout.workspaces.openDialog({ kind: 'save' }),
    },
    {
      id: 'layout.workspace.import',
      title: translateNow('workspace.importMenu'),
      group: translateNow('command.group.workspaces'),
      keywords: 'paste drop file json',
      menu: 'hook',
      ...reason(
        layout.locked ? lockedReason() : docked ? undefined : dockOnlyReason(),
      ),
      run: () => layout.workspaces.openDialog({ kind: 'import' }),
    },
    {
      id: 'layout.workspace.download',
      title: translateNow('workspace.download'),
      group: translateNow('command.group.workspaces'),
      keywords: 'export file json workspace',
      menu: 'hook',
      run: () => layout.workspaces.download(),
    },
    {
      id: 'layout.workspace.copy',
      title: translateNow('workspace.copyJson'),
      group: translateNow('command.group.workspaces'),
      keywords: 'export clipboard workspace',
      menu: 'hook',
      run: () => layout.workspaces.copyJson(),
    },
    {
      id: 'layout.workspace.link',
      title: translateNow('workspace.copyLink'),
      group: translateNow('command.group.workspaces'),
      keywords: 'share url compressed',
      menu: 'hook',
      ...reason(docked ? undefined : dockOnlyReason()),
      run: () => layout.workspaces.copyLink(),
    },
    {
      id: 'layout.workspace.revert',
      title: translateNow('workspace.revert'),
      group: translateNow('command.group.workspaces'),
      keywords: 'undo workspace previous',
      menu: 'hook',
      ...reason(
        layout.locked
          ? lockedReason()
          : !docked
            ? dockOnlyReason()
            : layout.workspaces.canRevert
              ? undefined
              : translateNow('layoutCmd.nothingToRevert'),
      ),
      run: () => layout.workspaces.revert(),
    },
  ];
}
