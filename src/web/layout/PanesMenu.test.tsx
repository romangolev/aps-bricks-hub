import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ModalProvider } from '../modal/index.js';
import { isHintDismissed } from '../onboarding/hints.js';
import { installMemoryStorage } from '../test/mockApi.js';
import { layoutCommands } from './layoutCommandList.js';
import { type LayoutApi, LayoutContext } from './layoutContext.js';
import { LayoutMenu, PanesMenu } from './PanesMenu.js';
import type { PaneId } from './paneRegistry.js';

const LAYOUT_ACTIONS = {
  'layout.workspace.save': 'Save workspace as…',
  'layout.workspace.import': 'Import layout…',
  'layout.workspace.download': 'Download layout',
  'layout.workspace.copy': 'Copy layout JSON',
  'layout.workspace.link': 'Copy layout link',
  'layout.workspace.revert': 'Revert layout',
  'layout.present': 'Present',
  'layout.lock': 'Lock layout',
  'layout.reset': 'Reset layout',
};

function fakeLayout(over: Partial<LayoutApi> = {}): LayoutApi {
  const open = new Set<PaneId>(['summary', 'dashboard', 'models']);
  return {
    mode: 'dock',
    locked: false,
    presenting: false,
    canPresent: true,
    canAddInstance: true,
    openPanes: [...open],
    isOpen: (id: PaneId) => open.has(id),
    togglePane: vi.fn(),
    addInstance: vi.fn(),
    focusPane: vi.fn(),
    setPresenting: vi.fn(),
    setLocked: vi.fn(),
    resetLayout: vi.fn(),
    activeModel: null,
    closeOthers: vi.fn(),
    reopenClosed: vi.fn(() => null),
    canReopen: () => false,
    workspaces: {
      canRevert: false,
      openDialog: vi.fn(),
      download: vi.fn(),
      copyJson: vi.fn(),
      copyLink: vi.fn(),
      revert: vi.fn(),
    },
    ...over,
  } as unknown as LayoutApi;
}

function renderMenu(over: Partial<LayoutApi> = {}) {
  const layout = fakeLayout(over);
  const view = render(
    <ModalProvider definitions={[]}>
      <LayoutContext.Provider value={layout}>
        <PanesMenu />
        <LayoutMenu />
      </LayoutContext.Provider>
    </ModalProvider>,
  );
  return { layout, ...view };
}

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: 'Panes' }));
  return screen.getByRole('dialog', { name: 'Panes' });
}

function openLayoutMenu() {
  fireEvent.click(screen.getByRole('button', { name: 'Layout' }));
  return screen.getByRole('menu', { name: 'Layout' });
}

function itemsOf(menu: HTMLElement): HTMLElement[] {
  return Array.from(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]'));
}

beforeEach(() => {
  installMemoryStorage();
});

describe('Panes menu', () => {
  it('lists panes with an icon, description and open state', () => {
    renderMenu();
    const menu = openMenu();
    const dashboard = within(menu).getByRole('menuitemcheckbox', {
      name: 'Dashboard',
    });
    expect(dashboard).toHaveAttribute('aria-checked', 'true');
    expect(
      within(menu).getByText('Chart the properties of the active model.'),
    ).toBeInTheDocument();
  });

  it('opens and closes a pane through the row action', () => {
    const { layout } = renderMenu();
    const menu = openMenu();
    fireEvent.click(
      within(menu).getByRole('menuitemcheckbox', { name: 'Dashboard' }),
    );
    expect(layout.togglePane).toHaveBeenCalledWith('dashboard');
    expect(screen.queryByRole('dialog', { name: 'Panes' })).toBeNull();
  });

  it('filters by title, description and keywords', () => {
    renderMenu();
    const menu = openMenu();
    const search = within(menu).getByRole('searchbox', {
      name: 'Search panes',
    });
    fireEvent.change(search, { target: { value: 'hub' } });
    expect(
      within(menu).getByText(
        'Browse hubs, projects, folders and model versions.',
      ),
    ).toBeInTheDocument();
    expect(
      within(menu).queryByRole('menuitemcheckbox', { name: 'Dashboard' }),
    ).toBeNull();

    fireEvent.change(search, { target: { value: 'graph' } });
    expect(
      within(menu).getByRole('menuitemcheckbox', { name: 'Dashboard' }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole('menuitem', { name: 'New chart' }),
    ).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'selection attributes' } });
    expect(
      within(menu).getByRole('menuitem', { name: 'New properties' }),
    ).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(within(menu).getByText('No panes match')).toBeInTheDocument();
  });

  it('adds another instance from the row action', () => {
    const { layout } = renderMenu();
    const menu = openMenu();
    fireEvent.change(
      within(menu).getByRole('searchbox', { name: 'Search panes' }),
      { target: { value: 'chart' } },
    );
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'New chart' }));
    expect(layout.addInstance).toHaveBeenCalledWith('chart');
  });

  it('goes to Documents from its row', () => {
    const { layout } = renderMenu();
    const menu = openMenu();
    fireEvent.click(
      within(menu).getByRole('menuitem', { name: 'Go to Documents' }),
    );
    expect(layout.focusPane).toHaveBeenCalledWith('tree');
  });

  it('offers one action per pane and no layout actions', () => {
    renderMenu();
    const menu = openMenu();
    const items = itemsOf(menu);
    const kinds = items.map((item) => item.dataset.kind);
    expect(kinds).not.toContain(undefined);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(menu.querySelectorAll('button')).toHaveLength(1);
    const names = items.map((item) => item.getAttribute('aria-label'));
    expect(names).not.toContain('Focus Dashboard');
    expect(names).not.toContain('Search project files');
    for (const label of Object.values(LAYOUT_ACTIONS)) {
      expect(within(menu).queryByText(label)).toBeNull();
    }
  });

  it('groups the rows by category without a query', () => {
    renderMenu();
    const menu = openMenu();
    expect(
      Array.from(menu.querySelectorAll('.panes-menu__heading')).map(
        (heading) => heading.textContent,
      ),
    ).toEqual(['Workspace', 'Viewer', 'Analysis', 'Data']);
  });

  it('opens from the keyboard, moves through the rows and closes with Escape', async () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Panes' });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const menu = screen.getByRole('dialog', { name: 'Panes' });
    expect(menu).toHaveAttribute('data-slot', 'menu-popup');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const search = within(menu).getByRole('searchbox', {
      name: 'Search panes',
    });
    await waitFor(() => expect(search).toHaveFocus());
    const items = itemsOf(menu);
    const first = within(menu).getByRole('menuitem', {
      name: 'Go to Documents',
    });
    expect(items[0]).toBe(first);
    await waitFor(() =>
      expect(search).toHaveAttribute('aria-activedescendant', first.id),
    );
    expect(first).toHaveAttribute('data-highlighted');
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    await waitFor(() =>
      expect(search).toHaveAttribute('aria-activedescendant', items[1]?.id),
    );
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    await waitFor(() =>
      expect(search).toHaveAttribute('aria-activedescendant', first.id),
    );
    fireEvent.keyDown(search, { key: 'End' });
    await waitFor(() =>
      expect(search).toHaveAttribute('aria-activedescendant', items.at(-1)?.id),
    );
    fireEvent.keyDown(search, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Panes' })).toBeNull(),
    );
    expect(trigger).toHaveFocus();
  });

  it('runs the highlighted match with Enter after typing', async () => {
    const { layout } = renderMenu();
    const menu = openMenu();
    const search = within(menu).getByRole('searchbox', {
      name: 'Search panes',
    });
    fireEvent.change(search, { target: { value: 'excel csv' } });
    const match = within(menu).getByRole('menuitemcheckbox', {
      name: 'Export',
    });
    expect(itemsOf(menu)).toEqual([match]);
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    await waitFor(() =>
      expect(search).toHaveAttribute('aria-activedescendant', match.id),
    );
    fireEvent.keyDown(search, { key: 'Enter' });
    await waitFor(() =>
      expect(layout.togglePane).toHaveBeenCalledWith('export'),
    );
  });

  it('closes on an outside click without taking focus back', async () => {
    renderMenu();
    const outside = document.createElement('button');
    document.body.append(outside);
    openMenu();
    fireEvent.pointerDown(outside);
    fireEvent.mouseDown(outside);
    fireEvent.click(outside);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Panes' })).toBeNull(),
    );
    expect(screen.getByRole('button', { name: 'Panes' })).not.toHaveFocus();
    outside.remove();
  });

  it('returns focus to the trigger after running a row', async () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Panes' });
    const menu = openMenu();
    fireEvent.click(
      within(menu).getByRole('menuitemcheckbox', { name: 'Dashboard' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Panes' })).toBeNull(),
    );
    expect(trigger).toHaveFocus();
  });

  it('keeps a blocked row with its reason', () => {
    renderMenu({ locked: true });
    const dashboard = within(openMenu()).getByRole('menuitemcheckbox', {
      name: 'Dashboard',
    });
    expect(dashboard).toHaveAttribute('aria-disabled', 'true');
    expect(dashboard).toHaveAttribute('title', 'Unlock the layout first');
  });

  it('hints about the Panes menu in the popover and remembers the dismissal', () => {
    renderMenu();
    const menu = openMenu();
    const hint = within(menu).getByRole('note');
    expect(hint).toHaveTextContent(
      'Open, close or add a pane here. Saving, sharing, Present, Lock and Reset are in the Layout menu and the command palette (Ctrl+K).',
    );
    fireEvent.click(within(hint).getByRole('button', { name: 'Dismiss hint' }));
    expect(isHintDismissed('panes-menu')).toBe(true);
    fireEvent.keyDown(menu, { key: 'Escape' });
    openMenu();
    expect(
      within(screen.getByRole('dialog', { name: 'Panes' })).queryByRole('note'),
    ).toBeNull();
  });

  it('is not rendered outside the dock layout', () => {
    renderMenu({ mode: 'stacked' });
    expect(screen.queryByRole('button', { name: 'Panes' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Layout' })).toBeNull();
  });
});

describe('Layout menu', () => {
  it('lists every layout action, each of them also a palette command', () => {
    const { layout } = renderMenu();
    const names = itemsOf(openLayoutMenu()).map((item) => item.textContent);
    const ids = layoutCommands(layout).map((command) => command.id);
    for (const [id, label] of Object.entries(LAYOUT_ACTIONS)) {
      expect(names).toContain(label);
      expect(ids).toContain(id);
    }
    expect(names).not.toContain('Go to Documents');
    expect(names).not.toContain('Search project files');
    expect(names).not.toContain('Focus Dashboard');
  });

  it('runs a workspace action', () => {
    const { layout } = renderMenu();
    fireEvent.click(
      within(openLayoutMenu()).getByRole('menuitem', {
        name: 'Download layout',
      }),
    );
    expect(layout.workspaces.download).toHaveBeenCalled();
  });

  it('toggles the lock from its checked menu item', () => {
    const { layout } = renderMenu();
    const lock = within(openLayoutMenu()).getByRole('menuitemcheckbox', {
      name: 'Lock layout',
    });
    expect(lock).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(lock);
    expect(layout.setLocked).toHaveBeenCalledWith(true);
  });

  it('keeps the blocked reasons', () => {
    renderMenu({ locked: true });
    const menu = openLayoutMenu();
    expect(
      within(menu).getByRole('menuitemcheckbox', { name: 'Unlock layout' }),
    ).toHaveAttribute('aria-checked', 'true');
    const reset = within(menu).getByRole('menuitem', { name: 'Reset layout' });
    expect(reset).toHaveAttribute('aria-disabled', 'true');
    expect(reset).toHaveAccessibleDescription('Unlock the layout first');
  });
});
