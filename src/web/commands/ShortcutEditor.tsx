import { type KeyboardEvent, useState } from 'react';
import { useT } from '../i18n/i18n.js';
import { usePersisted } from '../storage.js';
import { Button } from '../ui/Button.js';
import { Kbd } from '../ui/Kbd.js';
import { Table, TableBody, TableCell, TableRow } from '../ui/Table.js';
import { ToggleButton } from '../ui/ToggleButton.js';
import { formatShortcut, shortcutFromEvent } from './shortcuts.js';
import {
  checkViewerShortcut,
  resetViewerShortcut,
  resetViewerShortcuts,
  setViewerShortcut,
  VIEWER_SHORTCUT_KEYS,
  viewerShortcuts,
} from './viewerShortcutMap.js';

const REFUSALS = {
  unknown: 'shortcutEditor.unknown',
  invalid: 'shortcutEditor.invalid',
  reserved: 'shortcutEditor.reserved',
} as const;

export function ShortcutEditor() {
  const t = useT();
  const [overrides] = usePersisted(VIEWER_SHORTCUT_KEYS);
  const [capturing, setCapturing] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const capture = (command: string, event: KeyboardEvent) => {
    if (capturing !== command) return;
    if (event.key === 'Tab') {
      setCapturing(null);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      setCapturing(null);
      setMessage('');
      return;
    }
    const keys = shortcutFromEvent(event);
    if (!keys) return;
    const check = checkViewerShortcut(command, keys, overrides);
    if (!check.ok) {
      setMessage(
        check.reason === 'taken'
          ? t('shortcutEditor.taken', { by: check.by ?? '' })
          : t(REFUSALS[check.reason]),
      );
      return;
    }
    setViewerShortcut(command, check.keys);
    setMessage(t('shortcutEditor.saved', { keys: formatShortcut(check.keys) }));
    setCapturing(null);
  };
  return (
    <div className="settings__section">
      <Table className="settings__shortcuts">
        <TableBody>
          {viewerShortcuts(overrides).map((shortcut) => (
            <TableRow key={shortcut.command}>
              <TableCell rowHeader>{shortcut.label}</TableCell>
              <TableCell>
                <Kbd>{formatShortcut(shortcut.keys)}</Kbd>
              </TableCell>
              <TableCell>
                <ToggleButton
                  aria-label={t('shortcutEditor.changeLabel', {
                    label: shortcut.label,
                  })}
                  pressed={capturing === shortcut.command}
                  onClick={() => {
                    setMessage('');
                    setCapturing(shortcut.command);
                  }}
                  onKeyDown={(event) => capture(shortcut.command, event)}
                  onBlur={() => setCapturing(null)}
                >
                  {capturing === shortcut.command
                    ? t('shortcutEditor.pressKeys')
                    : t('shortcutEditor.change')}
                </ToggleButton>
                <Button
                  aria-label={t('shortcutEditor.resetLabel', {
                    label: shortcut.label,
                  })}
                  onClick={() => resetViewerShortcut(shortcut.command)}
                >
                  {t('shortcutEditor.reset')}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="settings__hint" role="status">
        {message}
      </p>
      <div className="settings__actions">
        <Button onClick={resetViewerShortcuts}>
          {t('shortcutEditor.resetAll')}
        </Button>
      </div>
    </div>
  );
}
