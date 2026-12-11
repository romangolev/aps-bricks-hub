import { type ComponentType, lazy } from 'react';
import type { Command } from '../commands/types.js';
import type { IconName } from '../components/icons.js';
import { requestDeepSearch } from '../components/tree/deepSearchSignal.js';
import type { MessageId } from '../i18n/en.js';
import { translateNow } from '../i18n/i18n.js';
import { currentAdapter } from '../viewer/activeAdapterStore.js';
import { clearColoring } from '../viewer/modelColoring.js';
import { PANEL_SEPARATOR, type PanelId } from './panelIds.js';

export type PaneId =
  | 'tree'
  | 'viewer'
  | 'summary'
  | 'dashboard'
  | 'models'
  | 'colors'
  | 'export'
  | 'views'
  | 'search'
  | 'chart'
  | 'modelSummary'
  | 'properties'
  | 'help'
  | 'activity';

export type PlacementDirection = 'left' | 'right' | 'below';

export type Placement =
  | { kind: 'root' }
  | { kind: 'edge'; direction: PlacementDirection; size: number }
  | { kind: 'tab'; reference: PaneId }
  | {
      kind: 'beside';
      reference: PaneId;
      direction: PlacementDirection;
      size: number;
    };

export interface PaneInstances {
  component: ComponentType<{ instance: string }>;
  source: 'models' | 'user';
}

export interface PaneCommandContext {
  isOpen: (id: PaneId) => boolean;
  toggle: (id: PanelId) => void;
  create: (kind: PaneId) => void;
  focus: (id: PanelId) => void;
  toggleDisabled?: string;
  createDisabled?: string;
}

export interface PaneDefinition {
  id: PaneId;
  title: string;
  description: string;
  category: string;
  keywords: string;
  icon: IconName;
  component: ComponentType | null;
  minSize: { width: number; height: number };
  defaultPlacement: Placement;
  closable: boolean;
  requires: 'viewer' | 'none';
  opensWithModel?: boolean;
  startsClosed?: boolean;
  stackOrder?: number;
  instances?: PaneInstances;
  commands?: (ctx: PaneCommandContext) => readonly Command[];
}

type PaneSource = Omit<PaneDefinition, 'title' | 'description' | 'category'> & {
  title: MessageId;
  description: MessageId;
  category: MessageId;
};

function lazyPane<P extends object>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
  return lazy(async () => ({ default: await load() }));
}

const loadPanes = () => import('./panes.js');

export const TREE_WIDTH_DEFAULT = 320;

const PANE_SOURCES: readonly PaneSource[] = [
  {
    id: 'tree',
    title: 'pane.tree.title',
    description: 'pane.tree.description',
    category: 'pane.category.workspace',
    keywords: 'tree files hubs projects folders versions browse',
    icon: 'folder',
    component: lazyPane(() => loadPanes().then((m) => m.TreePane)),
    minSize: { width: 260, height: 160 },
    defaultPlacement: {
      kind: 'edge',
      direction: 'left',
      size: TREE_WIDTH_DEFAULT,
    },
    closable: false,
    requires: 'none',
    commands: (ctx) => [
      {
        id: 'pane.focus.tree',
        title: translateNow('pane.goToDocuments'),
        group: translateNow('command.group.panes'),
        icon: 'folder',
        menu: 'hook',
        run: () => ctx.focus('tree'),
      },
      {
        id: 'docs.search.deep',
        title: translateNow('docs.searchProject'),
        group: translateNow('command.group.documents'),
        icon: 'search',
        keywords: 'deep search whole project files filters',
        menu: 'hook',
        run: () => {
          ctx.focus('tree');
          requestDeepSearch();
        },
      },
    ],
  },
  {
    id: 'viewer',
    title: 'pane.viewer.title',
    description: 'pane.viewer.description',
    category: 'pane.category.viewer',
    keywords: 'model 3d view scene autodesk',
    icon: 'model',
    component: null,
    minSize: { width: 360, height: 280 },
    defaultPlacement: { kind: 'root' },
    closable: true,
    requires: 'none',
    instances: {
      component: lazyPane(() => loadPanes().then((m) => m.ModelPaneBody)),
      source: 'models',
    },
    stackOrder: 0,
  },
  {
    id: 'summary',
    title: 'pane.summary.title',
    description: 'pane.summary.description',
    category: 'pane.category.viewer',
    keywords: 'properties overview totals key values model',
    icon: 'table',
    component: lazyPane(() => loadPanes().then((m) => m.SummaryPane)),
    minSize: { width: 280, height: 160 },
    defaultPlacement: {
      kind: 'beside',
      reference: 'viewer',
      direction: 'right',
      size: 340,
    },
    closable: true,
    requires: 'viewer',
    stackOrder: 2,
  },
  {
    id: 'dashboard',
    title: 'pane.dashboard.title',
    description: 'pane.dashboard.description',
    category: 'pane.category.analysis',
    keywords: 'chart charts graph properties analysis',
    icon: 'chart',
    component: lazyPane(() => loadPanes().then((m) => m.DashboardPane)),
    minSize: { width: 320, height: 120 },
    defaultPlacement: {
      kind: 'beside',
      reference: 'viewer',
      direction: 'below',
      size: 220,
    },
    closable: true,
    requires: 'viewer',
    stackOrder: 1,
  },
  {
    id: 'models',
    title: 'pane.models.title',
    description: 'pane.models.description',
    category: 'pane.category.viewer',
    keywords: 'layers loaded combined scene list',
    icon: 'layers',
    component: lazyPane(() => loadPanes().then((m) => m.ModelsPane)),
    minSize: { width: 240, height: 160 },
    defaultPlacement: { kind: 'tab', reference: 'tree' },
    closable: true,
    requires: 'viewer',
  },
  {
    id: 'views',
    title: 'pane.views.title',
    description: 'pane.views.description',
    category: 'pane.category.viewer',
    keywords: 'sheets views plans levels 3d 2d start favorite',
    icon: 'model',
    component: lazyPane(() => loadPanes().then((m) => m.ViewsPane)),
    minSize: { width: 240, height: 160 },
    defaultPlacement: { kind: 'tab', reference: 'models' },
    closable: true,
    requires: 'viewer',
  },
  {
    id: 'colors',
    title: 'pane.colors.title',
    description: 'pane.colors.description',
    category: 'pane.category.analysis',
    keywords: 'color colour legend theme paint property rules',
    icon: 'layers',
    component: lazyPane(() => loadPanes().then((m) => m.ColorsPane)),
    minSize: { width: 260, height: 160 },
    defaultPlacement: { kind: 'tab', reference: 'models' },
    closable: true,
    requires: 'viewer',
    opensWithModel: false,
    commands: (_ctx) => [
      {
        id: 'colors.clear',
        title: translateNow('colors.clearModel'),
        group: translateNow('command.group.viewer'),
        icon: 'layers',
        menu: 'hook',
        run: () => {
          const adapter = currentAdapter();
          if (adapter) clearColoring(adapter);
        },
      },
    ],
  },
  {
    id: 'export',
    title: 'pane.export.title',
    description: 'pane.export.description',
    category: 'pane.category.data',
    keywords: 'export excel csv json table properties download',
    icon: 'table',
    component: lazyPane(() => loadPanes().then((m) => m.ExportPane)),
    minSize: { width: 300, height: 160 },
    defaultPlacement: {
      kind: 'beside',
      reference: 'viewer',
      direction: 'right',
      size: 380,
    },
    closable: true,
    requires: 'viewer',
    opensWithModel: false,
  },
  {
    id: 'search',
    title: 'pane.search.title',
    description: 'pane.search.description',
    category: 'pane.category.data',
    keywords: 'find search elements query selection set filter',
    icon: 'search',
    component: lazyPane(() => loadPanes().then((m) => m.SearchPane)),
    minSize: { width: 260, height: 160 },
    defaultPlacement: {
      kind: 'beside',
      reference: 'viewer',
      direction: 'right',
      size: 320,
    },
    closable: true,
    requires: 'viewer',
    opensWithModel: false,
    commands: (ctx) => [
      {
        id: 'pane.focus.search',
        title: translateNow('pane.search.title'),
        group: translateNow('command.group.panes'),
        icon: 'search',
        keywords: 'find element',
        menu: 'hook',
        run: () =>
          ctx.isOpen('search') ? ctx.focus('search') : ctx.toggle('search'),
      },
    ],
  },
  {
    id: 'chart',
    title: 'pane.chart.title',
    description: 'pane.chart.description',
    category: 'pane.category.analysis',
    keywords: 'graph dashboard properties analysis add',
    icon: 'chart',
    component: null,
    minSize: { width: 320, height: 120 },
    defaultPlacement: {
      kind: 'beside',
      reference: 'viewer',
      direction: 'below',
      size: 220,
    },
    closable: true,
    requires: 'viewer',
    instances: {
      component: lazyPane(() => loadPanes().then((m) => m.DashboardPane)),
      source: 'user',
    },
  },
  {
    id: 'modelSummary',
    title: 'pane.modelSummary.title',
    description: 'pane.modelSummary.description',
    category: 'pane.category.data',
    keywords: 'properties overview totals key values add',
    icon: 'table',
    component: null,
    minSize: { width: 280, height: 160 },
    defaultPlacement: {
      kind: 'beside',
      reference: 'viewer',
      direction: 'right',
      size: 340,
    },
    closable: true,
    requires: 'viewer',
    instances: {
      component: lazyPane(() => loadPanes().then((m) => m.SummaryPane)),
      source: 'user',
    },
  },
  {
    id: 'properties',
    title: 'pane.properties.title',
    description: 'pane.properties.description',
    category: 'pane.category.data',
    keywords: 'selection elements attributes metadata add',
    icon: 'item',
    component: null,
    minSize: { width: 240, height: 160 },
    defaultPlacement: {
      kind: 'beside',
      reference: 'viewer',
      direction: 'right',
      size: 320,
    },
    closable: true,
    requires: 'viewer',
    instances: {
      component: lazyPane(() =>
        loadPanes().then((m) => m.PropertiesInstancePane),
      ),
      source: 'user',
    },
  },
  {
    id: 'help',
    title: 'pane.help.title',
    description: 'pane.help.description',
    category: 'pane.category.workspace',
    keywords: 'help shortcuts keys documentation about',
    icon: 'help',
    component: lazyPane(() =>
      import('../help/HelpPane.js').then((m) => m.HelpPane),
    ),
    minSize: { width: 260, height: 160 },
    defaultPlacement: { kind: 'tab', reference: 'tree' },
    closable: true,
    requires: 'none',
    startsClosed: true,
  },
  {
    id: 'activity',
    title: 'pane.activity.title',
    description: 'pane.activity.description',
    category: 'pane.category.workspace',
    keywords: 'errors log history notifications export',
    icon: 'alert',
    component: lazyPane(() =>
      import('../tasks/ActivityPane.js').then((m) => m.ActivityPane),
    ),
    minSize: { width: 260, height: 160 },
    defaultPlacement: { kind: 'tab', reference: 'tree' },
    closable: true,
    requires: 'none',
    startsClosed: true,
  },
];

export const PANES: readonly PaneDefinition[] = PANE_SOURCES.map((source) => ({
  ...source,
  get title() {
    return translateNow(source.title);
  },
  get description() {
    return translateNow(source.description);
  },
  get category() {
    return translateNow(source.category);
  },
}));

const BY_ID = new Map(PANES.map((pane) => [pane.id, pane]));

export function isPaneId(value: unknown): value is PaneId {
  return typeof value === 'string' && BY_ID.has(value as PaneId);
}

export function paneById(id: PaneId): PaneDefinition {
  const pane = BY_ID.get(id);
  if (!pane) {
    throw new Error(`Unknown pane ${id}`);
  }
  return pane;
}

export function isRequired(id: PaneId): boolean {
  return !paneById(id).closable;
}

export const PANE_IDS: readonly PaneId[] = PANES.map((pane) => pane.id);

export { instancePanelId, type PanelId } from './panelIds.js';

export interface ParsedPanel {
  kind: PaneId;
  instance: string | null;
}

export function parsePanelId(id: unknown): ParsedPanel | null {
  if (typeof id !== 'string') return null;
  if (isPaneId(id)) return { kind: id, instance: null };
  const at = id.indexOf(PANEL_SEPARATOR);
  if (at <= 0) return null;
  const kind = id.slice(0, at);
  const instance = id.slice(at + 1);
  if (!isPaneId(kind) || !instance || !paneById(kind).instances) return null;
  return { kind, instance };
}

export function paneKind(id: unknown): PaneId | null {
  return parsePanelId(id)?.kind ?? null;
}

export function isInstancePanel(id: unknown): boolean {
  return Boolean(parsePanelId(id)?.instance);
}

export function definitionOf(id: PanelId): PaneDefinition {
  const kind = paneKind(id);
  if (!kind) throw new Error(`Unknown panel ${id}`);
  return paneById(kind);
}

export function followersOf(kind: PaneId): PaneId[] {
  return PANES.filter((pane) => pane.requires === kind && !pane.instances).map(
    (pane) => pane.id,
  );
}

export function isFollower(id: PaneId): boolean {
  const pane = paneById(id);
  return pane.requires !== 'none' && !pane.instances;
}

export function isUserFamily(kind: PaneId): boolean {
  return paneById(kind).instances?.source === 'user';
}

export function stackablePanes(): PaneDefinition[] {
  return PANES.filter((pane) => pane.stackOrder !== undefined).sort(
    (a, b) => (a.stackOrder ?? 0) - (b.stackOrder ?? 0),
  );
}

export function userFamilies(): PaneDefinition[] {
  return PANES.filter((pane) => pane.instances?.source === 'user');
}

export function isUserInstance(id: unknown): boolean {
  const parsed = parsePanelId(id);
  return Boolean(parsed?.instance && isUserFamily(parsed.kind));
}

export const FOLLOWERS: readonly PaneId[] = PANE_IDS.filter(isFollower);

function toggleCommand(
  pane: PaneDefinition,
  ctx: PaneCommandContext,
): Command | null {
  if (!pane.closable || pane.instances) return null;
  return {
    id: `pane.toggle.${pane.id}`,
    title: translateNow(
      ctx.isOpen(pane.id) ? 'paneCmd.close' : 'paneCmd.open',
      { title: pane.title },
    ),
    group: translateNow('command.group.panes'),
    icon: pane.icon,
    keywords: 'show hide toggle',
    menu: 'toggle',
    pane: pane.id,
    ...(ctx.toggleDisabled ? { disabled: ctx.toggleDisabled } : {}),
    run: () => ctx.toggle(pane.id),
  };
}

function createCommand(
  pane: PaneDefinition,
  ctx: PaneCommandContext,
): Command | null {
  if (pane.instances?.source !== 'user') return null;
  return {
    id: `pane.new.${pane.id}`,
    title: translateNow(`paneCmd.new.${pane.id}` as MessageId),
    group: translateNow('command.group.panes'),
    icon: pane.icon,
    menu: 'create',
    pane: pane.id,
    ...(ctx.createDisabled ? { disabled: ctx.createDisabled } : {}),
    run: () => ctx.create(pane.id),
  };
}

export function paneCommandsFor(
  pane: PaneDefinition,
  ctx: PaneCommandContext,
): Command[] {
  const commands = [toggleCommand(pane, ctx), createCommand(pane, ctx)].filter(
    (command): command is Command => command !== null,
  );
  for (const command of pane.commands?.(ctx) ?? []) {
    const at = commands.findIndex((entry) => entry.id === command.id);
    if (at >= 0) commands[at] = command;
    else commands.push(command);
  }
  return commands;
}

export function paneCommands(ctx: PaneCommandContext): Command[] {
  const commands = PANES.flatMap((pane) => paneCommandsFor(pane, ctx));
  const ids = new Set(commands.map((command) => command.id));
  for (const pane of PANES) {
    const id = `pane.focus.${pane.id}`;
    if (!pane.closable || pane.instances || ids.has(id)) continue;
    if (!ctx.isOpen(pane.id)) continue;
    commands.push({
      id,
      title: translateNow('panes.focusPane', { title: pane.title }),
      group: translateNow('command.group.panes'),
      icon: pane.icon,
      keywords: 'go to show activate',
      run: () => ctx.focus(pane.id),
    });
  }
  return commands;
}

export function hasPlainPanel(id: PaneId): boolean {
  return paneById(id).component !== null;
}

export function isPanelClosable(id: PanelId): boolean {
  const parsed = parsePanelId(id);
  if (!parsed) return false;
  const definition = paneById(parsed.kind);
  return parsed.instance ? Boolean(definition.instances) : definition.closable;
}
