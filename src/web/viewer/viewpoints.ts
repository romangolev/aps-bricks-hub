import { useMemo } from 'react';
import { isRecord } from '../../shared/guards.js';
import { translateNow } from '../i18n/i18n.js';
import { joinList } from '../i18n/joinList.js';
import { lazyLabels } from '../i18n/lazyLabels.js';
import { readSettings } from '../settings/settings.js';
import {
  defineSavedKind,
  type SavedKindItem,
  useSavedKindItems,
} from '../store/savedKinds.js';
import type {
  RestoreReport,
  ViewerAdapter,
  ViewerState,
} from './ViewerAdapter.js';
import { sanitizeViewerState } from './viewerState.js';

export const VIEWPOINT_KIND = 'viewpoint';

type ViewpointData = { state: ViewerState };

export const VIEWPOINTS = defineSavedKind<ViewpointData>({
  kind: VIEWPOINT_KIND,
  version: 1,
  label: 'Viewpoint',
  sanitize: (raw) => {
    const state = sanitizeViewerState(isRecord(raw) ? raw.state : null);
    return state ? { state } : null;
  },
});

export interface Viewpoint {
  id: string;
  name: string;
  updatedAt: number;
  state: ViewerState;
}

export type SaveViewpointResult = 'ok' | 'empty' | 'failed';

export type GoResult = 'ok' | 'partial' | 'unavailable' | 'missing' | 'failed';

export const VIEWPOINT_MESSAGES = lazyLabels<
  Exclude<SaveViewpointResult, 'ok'>
>({
  empty: 'viewpoints.openModelFirst',
  failed: 'viewpoints.saveFailed',
});

function toViewpoint(item: SavedKindItem<ViewpointData>): Viewpoint {
  return {
    id: item.id,
    name: item.name,
    updatedAt: item.updatedAt,
    state: item.data.state,
  };
}

export function listViewpoints(): Viewpoint[] {
  return VIEWPOINTS.list().map(toViewpoint);
}

export function useViewpoints(): Viewpoint[] {
  const items = useSavedKindItems(VIEWPOINTS);
  return useMemo(() => items.map(toViewpoint), [items]);
}

export function nextViewpointName(): string {
  const used = new Set(listViewpoints().map((point) => point.name));
  const nameOf = (n: number) => translateNow('viewpoints.defaultName', { n });
  let number = 1;
  while (used.has(nameOf(number))) number += 1;
  return nameOf(number);
}

export function saveViewpoint(
  name: string,
  state: ViewerState,
): SaveViewpointResult {
  if (!state.camera && Object.keys(state.models).length === 0) return 'empty';
  return VIEWPOINTS.save(name, { state }) ? 'ok' : 'failed';
}

export function renameViewpoint(id: string, name: string): boolean {
  return VIEWPOINTS.rename(id, name);
}

export function deleteViewpoint(id: string): boolean {
  return VIEWPOINTS.remove(id);
}

export function moveViewpoint(id: string, delta: -1 | 1): boolean {
  return VIEWPOINTS.move(id, delta);
}

export interface GoOutcome {
  result: GoResult;
  text: string;
}

export async function goToViewpoint(
  adapter: ViewerAdapter,
  id: string,
): Promise<GoOutcome> {
  const point = listViewpoints().find((entry) => entry.id === id);
  if (!point)
    return { result: 'missing', text: translateNow('viewpoints.deleted') };
  const wanted = Object.keys(point.state.models);
  const models = adapter
    .getModels()
    .filter((model) => model.status === 'ready');
  const open = new Set(models.map((model) => model.id));
  const shown = new Set(
    models.filter((model) => model.visible).map((model) => model.id),
  );
  const closed = wanted.filter((modelId) => !open.has(modelId));
  const hidden = wanted.filter(
    (modelId) => open.has(modelId) && !shown.has(modelId),
  );
  if (wanted.length > 0 && closed.length + hidden.length === wanted.length) {
    return {
      result: 'unavailable',
      text: translateNow(
        closed.length > 0
          ? 'viewpoints.unavailableClosed'
          : 'viewpoints.unavailableHidden',
        { name: point.name },
      ),
    };
  }
  let report: RestoreReport;
  try {
    report = await adapter.restoreState(point.state);
  } catch {
    return {
      result: 'failed',
      text: translateNow('viewpoints.restoreFailed', { name: point.name }),
    };
  }
  const skipped = [
    closed.length > 0 ? translateNow('viewpoints.skip.closed') : '',
    hidden.length > 0 ? translateNow('viewpoints.skip.hidden') : '',
    report.skippedModels.length > 0 ? translateNow('viewpoints.skip.tree') : '',
    report.viewerFailed ? translateNow('viewpoints.skip.camera') : '',
  ].filter(Boolean);
  return skipped.length > 0
    ? {
        result: 'partial',
        text: translateNow('viewpoints.partial', {
          name: point.name,
          parts: joinList(skipped, readSettings().language),
        }),
      }
    : { result: 'ok', text: point.name };
}
