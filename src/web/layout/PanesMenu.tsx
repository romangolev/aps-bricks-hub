import { useId, useMemo, useRef, useState } from 'react';
import type { Command, CommandHost } from '../commands/types.js';
import { Hint } from '../components/Hint.js';
import { Icon } from '../components/icons.js';
import { Menu, type MenuEntry } from '../components/Menu.js';
import { useT } from '../i18n/i18n.js';
import { useModal } from '../modal/index.js';
import { IconButton } from '../ui/IconButton.js';
import {
  MenuCheckboxItem,
  MenuFilterProvider,
  MenuGroup,
  MenuGroupLabel,
  MenuInput,
  MenuItem,
  MenuList,
  MenuPopup,
  Menu as MenuRoot,
  MenuTrigger,
} from '../ui/Menu.js';
import { layoutCommands, paneCommandContext } from './layoutCommandList.js';
import { type LayoutApi, useLayout } from './layoutContext.js';
import { layoutMenuEntries } from './PaneMenu.js';
import {
  PANES,
  type PaneDefinition,
  paneCommands,
  paneCommandsFor,
} from './paneRegistry.js';

interface PaneRow {
  pane: PaneDefinition;
  open: boolean;
  command: Command;
}

// paneCommandsFor lists Open/Close first, then New, then the pane's own
// commands, so its first command is the one action a row offers.
function rowsOf(layout: LayoutApi): PaneRow[] {
  const ctx = paneCommandContext(layout);
  return PANES.flatMap((pane) => {
    const [command] = paneCommandsFor(pane, ctx);
    return command ? [{ pane, open: layout.isOpen(pane.id), command }] : [];
  });
}

function matchesPane(pane: PaneDefinition, query: string): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const text =
    `${pane.title} ${pane.description} ${pane.category} ${pane.keywords}`.toLowerCase();
  return terms.every((term) => text.includes(term));
}

function groupRows(
  rows: readonly PaneRow[],
  query: string,
): { category: string; rows: PaneRow[] }[] {
  const matched = rows.filter((row) => matchesPane(row.pane, query));
  if (query.trim()) {
    return matched.length > 0 ? [{ category: '', rows: matched }] : [];
  }
  const groups = new Map<string, PaneRow[]>();
  for (const row of matched) {
    const group = groups.get(row.pane.category);
    if (group) group.push(row);
    else groups.set(row.pane.category, [row]);
  }
  return [...groups].map(([category, grouped]) => ({
    category,
    rows: grouped,
  }));
}

function layoutEntries(layout: LayoutApi, host: CommandHost): MenuEntry[] {
  const paneIds = new Set(
    paneCommands(paneCommandContext(layout)).map((command) => command.id),
  );
  return layoutMenuEntries(
    layout,
    host,
    layoutCommands(layout).filter((command) => !paneIds.has(command.id)),
  );
}

function PaneRowItem({
  row,
  onRun,
}: {
  row: PaneRow;
  onRun: (command: Command) => void;
}) {
  const { pane, open, command } = row;
  const descriptionId = useId();
  const t = useT();
  const toggle = command.menu === 'toggle';
  const create = command.menu === 'create';
  const action = toggle
    ? t(open ? 'panes.close' : 'panes.open')
    : t(create ? 'panes.new' : 'panes.goTo');
  const shared = {
    'aria-label': toggle ? pane.title : command.title,
    'aria-describedby': descriptionId,
    className: 'panes-menu__row',
    'data-kind': pane.id,
    disabled: Boolean(command.disabled),
    title:
      command.disabled ??
      (toggle
        ? t(open ? 'panes.closePane' : 'panes.openPane', { title: pane.title })
        : command.title),
    onClick: () => onRun(command),
  };
  const content = (
    <>
      <Icon name={pane.icon} size={16} className="panes-menu__icon" />
      <span className="panes-menu__text">
        <span className="panes-menu__title">
          {pane.title}
          {open && !create ? <span className="panes-menu__dot" /> : null}
        </span>
        <span id={descriptionId} className="panes-menu__description">
          {pane.description}
        </span>
      </span>
      <span className="panes-menu__action-label">{action}</span>
    </>
  );
  return toggle ? (
    <MenuCheckboxItem {...shared} checked={open}>
      {content}
    </MenuCheckboxItem>
  ) : (
    <MenuItem {...shared}>{content}</MenuItem>
  );
}

export function PanesMenu() {
  const layout = useLayout();
  const modal = useModal();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);

  const rows = useMemo(() => rowsOf(layout), [layout]);
  const groups = useMemo(() => groupRows(rows, query), [rows, query]);

  if (layout.mode !== 'dock') return null;

  const close = (restore: boolean) => {
    setOpen(false);
    if (restore) triggerRef.current?.focus();
  };

  const run = (command: Command) => {
    close(true);
    void command.run({ openModal: modal.open });
  };

  return (
    <MenuFilterProvider filter={null} value={query} onValueChange={setQuery}>
      <MenuRoot
        open={open}
        modal={false}
        onOpenChange={(next, details) =>
          next ? setOpen(true) : close(details.reason === 'escape-key')
        }
      >
        <MenuTrigger
          ref={triggerRef}
          render={<IconButton label={t('panes.title')} tooltip />}
        >
          <Icon name="dock" size={18} />
        </MenuTrigger>
        <MenuPopup
          className="panes-menu__popover"
          aria-label={t('panes.title')}
          finalFocus={false}
          align="end"
        >
          <div className="panes-menu__search">
            <Icon name="search" size={14} className="panes-menu__icon" />
            <MenuInput
              aria-label={t('panes.search')}
              placeholder={t('panes.search')}
            />
          </div>
          <Hint id="panes-menu">{t('panes.hint')}</Hint>
          <MenuList className="panes-menu__body" aria-label={t('panes.title')}>
            {groups.map((group) => (
              <MenuGroup
                key={group.category || 'matches'}
                className="panes-menu__group"
                aria-label={group.category || t('panes.matching')}
              >
                {group.category ? (
                  <MenuGroupLabel className="panes-menu__heading">
                    {group.category}
                  </MenuGroupLabel>
                ) : null}
                {group.rows.map((row) => (
                  <PaneRowItem key={row.pane.id} row={row} onRun={run} />
                ))}
              </MenuGroup>
            ))}
            {groups.length === 0 ? (
              <p className="panes-menu__empty">{t('panes.empty')}</p>
            ) : null}
          </MenuList>
        </MenuPopup>
      </MenuRoot>
    </MenuFilterProvider>
  );
}

export function LayoutMenu() {
  const layout = useLayout();
  const modal = useModal();
  const t = useT();
  if (layout.mode !== 'dock') return null;
  return (
    <Menu
      label={t('layoutMenu.title')}
      trigger={<Icon name="sliders" size={18} />}
      items={() => layoutEntries(layout, { openModal: modal.open })}
    />
  );
}
