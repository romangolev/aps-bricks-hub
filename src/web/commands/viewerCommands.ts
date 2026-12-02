import { hexToRgba, resolvePaintPalette } from '../extensions/paintBrushes.js';
import { translateNow } from '../i18n/i18n.js';
import { notify } from '../tasks/notifications.js';
import {
  clearPaintState,
  NOTHING_TO_REDO_MESSAGE,
  NOTHING_TO_UNDO_MESSAGE,
  REDO_PAINT_MESSAGE,
  recordPaint,
  redoPaint,
  UNDO_PAINT_MESSAGE,
  undoPaint,
} from '../tools/paint/paintHistory.js';
import { PAINT_SETTINGS } from '../tools/paint/paintSettings.js';
import { listSets, saveSelectionSet } from '../viewer/selectionSets.js';
import { selectSet, stableKeysFor } from '../viewer/setResolution.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';
import {
  goToViewpoint,
  listViewpoints,
  nextViewpointName,
  saveViewpoint,
  VIEWPOINT_MESSAGES,
} from '../viewer/viewpoints.js';
import type { Command } from './types.js';
import { viewerShortcuts } from './viewerShortcutMap.js';

export function viewerCommands(adapter: ViewerAdapter | null): Command[] {
  const noModel = adapter ? undefined : translateNow('command.openModelFirst');
  const needsSelection =
    noModel ??
    (adapter && adapter.getModelSelection().length === 0
      ? translateNow('command.selectFirst')
      : undefined);
  const bindings = new Map(
    viewerShortcuts().map((shortcut) => [shortcut.command, shortcut.keys]),
  );
  const make = (
    id: string,
    title: string,
    disabled: string | undefined,
    run: (viewer: ViewerAdapter) => void | Promise<void>,
  ): Command => {
    const commandId = `viewer.${id}`;
    const keys = bindings.get(commandId);
    return {
      id: commandId,
      title,
      group: translateNow('command.group.viewer'),
      scope: 'viewer',
      ...(keys ? { keys: [keys] } : {}),
      ...(disabled ? { disabled } : {}),
      run: () => (adapter ? run(adapter) : undefined),
    };
  };
  return [
    make(
      'selectAll',
      translateNow('command.viewer.selectAll'),
      noModel,
      async (viewer) => viewer.selectModelIds(await viewer.getVisible()),
    ),
    make(
      'invertSelection',
      translateNow('command.viewer.invertSelection'),
      needsSelection,
      async (viewer) => {
        const selected = new Set(
          viewer
            .getModelSelection()
            .map(({ modelId, dbId }) => `${modelId}:${dbId}`),
        );
        const visible = await viewer.getVisible();
        viewer.selectModelIds(
          visible.filter(
            ({ modelId, dbId }) => !selected.has(`${modelId}:${dbId}`),
          ),
        );
      },
    ),
    make(
      'isolate',
      translateNow('command.viewer.isolate'),
      needsSelection,
      (viewer) => viewer.isolateModelIds(viewer.getModelSelection()),
    ),
    make(
      'hide',
      translateNow('command.viewer.hide'),
      needsSelection,
      (viewer) => viewer.hideModelIds(viewer.getModelSelection()),
    ),
    make('showAll', translateNow('command.viewer.showAll'), noModel, (viewer) =>
      viewer.showAll(),
    ),
    make(
      'clearSelection',
      translateNow('command.viewer.clearSelection'),
      noModel,
      (viewer) => viewer.clearSelection(),
    ),
    make('fit', translateNow('command.viewer.fit'), needsSelection, (viewer) =>
      viewer.fitToView(),
    ),
    make(
      'saveSet',
      translateNow('command.viewer.saveSet'),
      needsSelection,
      async (viewer) => {
        const name = translateNow('command.viewer.defaultSetName', {
          number: listSets().length + 1,
        });
        const items = viewer.getModelSelection();
        const result = saveSelectionSet(
          name,
          items,
          await stableKeysFor(viewer, items),
        );
        notify(
          result === 'ok'
            ? translateNow('command.viewer.setSaved', { name })
            : translateNow('command.viewer.setSaveFailed'),
          { tone: result === 'ok' ? 'success' : 'error' },
        );
      },
    ),
    make(
      'saveViewpoint',
      translateNow('command.viewer.saveViewpoint'),
      noModel,
      (viewer) => {
        const name = nextViewpointName();
        const result = saveViewpoint(name, viewer.getState());
        notify(
          result === 'ok'
            ? translateNow('command.viewer.viewpointSaved', { name })
            : VIEWPOINT_MESSAGES[result],
          { tone: result === 'ok' ? 'success' : 'error' },
        );
      },
    ),
    ...listViewpoints().map((point) =>
      make(
        `viewpoint.${point.id}`,
        translateNow('command.viewer.goToViewpoint', { name: point.name }),
        noModel,
        async (viewer) => {
          await goToViewpoint(viewer, point.id);
        },
      ),
    ),
    ...listSets().map((set) =>
      make(
        `selectSet.${set.id}`,
        translateNow('command.viewer.selectSet', { name: set.name }),
        noModel,
        async (viewer) => {
          await selectSet(viewer, set.id);
        },
      ),
    ),
    make(
      'paint',
      translateNow('command.viewer.paint'),
      needsSelection,
      (viewer) => {
        const settings = PAINT_SETTINGS.read();
        const [first] = resolvePaintPalette(
          settings.paletteId,
          settings.palette,
        );
        if (first) {
          recordPaint(
            viewer,
            hexToRgba(first, settings.intensity),
            settings.historyDepth,
          );
        }
      },
    ),
    make(
      'undoPaint',
      translateNow('command.viewer.undoPaint'),
      noModel,
      (viewer) => {
        notify(
          undoPaint(viewer) ? UNDO_PAINT_MESSAGE : NOTHING_TO_UNDO_MESSAGE,
          {
            tone: 'info',
          },
        );
      },
    ),
    make(
      'redoPaint',
      translateNow('command.viewer.redoPaint'),
      noModel,
      (viewer) => {
        notify(
          redoPaint(viewer) ? REDO_PAINT_MESSAGE : NOTHING_TO_REDO_MESSAGE,
          {
            tone: 'info',
          },
        );
      },
    ),
    make(
      'resetPaint',
      translateNow('command.viewer.resetPaint'),
      noModel,
      (viewer) => clearPaintState(viewer),
    ),
  ];
}
