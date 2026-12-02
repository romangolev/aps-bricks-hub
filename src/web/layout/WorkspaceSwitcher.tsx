import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../components/icons.js';
import { moveFocus } from '../components/moveFocus.js';
import { StateBlock } from '../components/StateBlock.js';
import { useT } from '../i18n/i18n.js';
import { ModalHost } from '../modal/ModalHost.js';
import { lockedReason } from './layoutApply.js';
import { useLayout } from './layoutContext.js';
import {
  cleanWorkspaceName,
  MAX_WORKSPACES,
  type Workspace,
  type WorkspaceApi,
} from './workspaces.js';
import './workspaces.css';
import { Button } from '../ui/Button.js';
import { Field, FieldError, FieldLabel } from '../ui/Field.js';
import { IconButton } from '../ui/IconButton.js';
import { Input } from '../ui/Input.js';
import { Popover, PopoverPopup, PopoverTrigger } from '../ui/Popover.js';
import { Textarea } from '../ui/Textarea.js';

interface FormProps {
  close: () => void;
}

function NameForm({
  title,
  initial,
  submitLabel,
  onSubmit,
  guard,
  close,
}: FormProps & {
  guard?: (name: string) => { error?: string; confirm?: string } | null;
  title: string;
  initial: string;
  submitLabel: string;
  onSubmit: (name: string) => boolean;
}) {
  const t = useT();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  return (
    <form
      className="workspaces__form"
      onSubmit={(event) => {
        event.preventDefault();
        const verdict = guard?.(name);
        if (verdict?.error) {
          setError(verdict.error);
          return;
        }
        if (verdict?.confirm && confirm !== name) {
          setConfirm(name);
          setError(verdict.confirm);
          return;
        }
        if (!onSubmit(name)) {
          setError(t('workspace.nameInvalid'));
          return;
        }
        close();
      }}
    >
      <Field>
        <FieldLabel>{title}</FieldLabel>
        <Input
          ref={inputRef}
          type="text"
          aria-label={t('workspace.nameLabel')}
          maxLength={40}
          autoComplete="off"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
            setConfirm(null);
          }}
        />
        {error ? <FieldError role="alert">{error}</FieldError> : null}
      </Field>
      <div className="settings__actions">
        <Button variant="primary" type="submit">
          {confirm === name ? t('workspace.replace') : submitLabel}
        </Button>
        <Button onClick={close}>{t('common.cancel')}</Button>
      </div>
    </form>
  );
}

function ImportForm({
  workspace,
  close,
}: FormProps & { workspace: WorkspaceApi }) {
  const t = useT();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileId = useId();
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    setText(await file.text());
    setError(null);
  };
  return (
    <form
      className="workspaces__form"
      onSubmit={(event) => {
        event.preventDefault();
        const message = workspace.importText(text);
        if (message) setError(message);
      }}
    >
      <Field>
        <FieldLabel>{t('workspace.json')}</FieldLabel>
        <Textarea
          aria-label={t('workspace.json')}
          rows={7}
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
        />
      </Field>
      <Field controlId={fileId}>
        <FieldLabel>
          {t('workspace.openFile')}
          <input
            id={fileId}
            type="file"
            accept=".json,application/json"
            aria-label={t('workspace.importFile')}
            onChange={(event) => {
              void readFile(event.target.files?.[0]);
            }}
          />
        </FieldLabel>
      </Field>
      <fieldset
        className="workspaces__drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void readFile(event.dataTransfer.files[0]);
        }}
      >
        <legend className="visually-hidden">{t('workspace.dropLegend')}</legend>
        {t('workspace.dropHint')}
      </fieldset>
      {error ? (
        <p className="settings__hint" role="alert">
          {error}
        </p>
      ) : null}
      <div className="settings__actions">
        <Button variant="primary" type="submit" disabled={!text.trim()}>
          {t('workspace.apply')}
        </Button>
        <Button onClick={close}>{t('common.cancel')}</Button>
      </div>
    </form>
  );
}

export function WorkspaceSwitcher() {
  const t = useT();
  const layout = useLayout();
  const workspace = layout.workspaces;
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();
  const locked = layout.locked;

  if (layout.mode !== 'dock') return null;

  const close = (restore: boolean) => {
    setOpen(false);
    if (restore) triggerRef.current?.focus();
  };

  const run = (action: () => void) => {
    close(true);
    action();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        'button:not(:disabled)',
      ),
    );
    if (buttons.length === 0) return;
    moveFocus(event, buttons);
  };

  const lockReason = locked ? lockedReason() : undefined;
  const dialog = workspace.dialog;
  const renaming =
    dialog?.kind === 'rename'
      ? workspace.items.find((item) => item.id === dialog.id)
      : undefined;

  const savedRow = (item: Workspace) => (
    <li key={item.id} className="workspaces__row">
      <button
        type="button"
        className="workspaces__main"
        data-workspace={item.id}
        aria-label={t('workspace.applyNamed', { name: item.name })}
        aria-pressed={workspace.active === item.id}
        disabled={locked}
        title={lockReason ?? t('workspace.applyNamed', { name: item.name })}
        onClick={() => run(() => workspace.applySaved(item.id))}
      >
        <span className="workspaces__title">{item.name}</span>
      </button>
      <span className="workspaces__actions">
        <button
          type="button"
          className="workspaces__action"
          aria-label={t('workspace.renameNamed', { name: item.name })}
          disabled={locked}
          onClick={() =>
            run(() => workspace.openDialog({ kind: 'rename', id: item.id }))
          }
        >
          {t('common.rename')}
        </button>
        <button
          type="button"
          className="workspaces__action"
          aria-label={t('workspace.deleteNamed', { name: item.name })}
          disabled={locked}
          onClick={() => workspace.remove(item.id)}
        >
          {t('common.delete')}
        </button>
      </span>
    </li>
  );

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next, details) =>
          next ? setOpen(true) : close(details.reason === 'escape-key')
        }
      >
        <PopoverTrigger
          ref={triggerRef}
          render={<IconButton label={t('workspace.title')} tooltip />}
          onKeyDown={(event) => {
            if (open || event.key !== 'ArrowDown') return;
            event.preventDefault();
            setOpen(true);
          }}
        >
          <Icon name="layers" size={18} />
        </PopoverTrigger>
        <PopoverPopup
          className="workspaces settings"
          aria-label={t('workspace.title')}
          finalFocus={false}
          onKeyDown={onKeyDown}
        >
          <section aria-label={t('workspace.builtInLabel')}>
            <h3 className="workspaces__heading">{t('workspace.builtIn')}</h3>
            <ul className="workspaces__rows">
              {workspace.presets.map((preset) => {
                const disabled =
                  locked || (preset.id === 'present' && !workspace.canPresent);
                const reason = locked
                  ? lockReason
                  : preset.id === 'present' && !workspace.canPresent
                    ? t('command.openModelFirst')
                    : undefined;
                return (
                  <li key={preset.id} className="workspaces__row">
                    <button
                      type="button"
                      className="workspaces__main"
                      data-preset={preset.id}
                      aria-describedby={`${popoverId}-${preset.id}`}
                      aria-pressed={workspace.active === `preset:${preset.id}`}
                      disabled={disabled}
                      title={
                        reason ??
                        t('workspace.applyNamed', { name: preset.name })
                      }
                      onClick={() =>
                        run(() => workspace.applyPreset(preset.id))
                      }
                    >
                      <span className="workspaces__title">{preset.name}</span>
                      <span
                        id={`${popoverId}-${preset.id}`}
                        className="workspaces__description"
                      >
                        {reason ?? preset.description}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          <section aria-label={t('workspace.savedLabel')}>
            <h3 className="workspaces__heading">{t('workspace.saved')}</h3>
            {workspace.items.length === 0 ? (
              <StateBlock
                variant="empty"
                compact
                message={t('workspace.empty')}
              />
            ) : (
              <ul className="workspaces__rows">
                {workspace.items.map(savedRow)}
              </ul>
            )}
          </section>
          <div className="workspaces__footer">
            <button
              type="button"
              className="workspaces__command"
              onClick={() => run(() => workspace.openDialog({ kind: 'save' }))}
            >
              {t('workspace.saveCurrent')}
            </button>
            <button
              type="button"
              className="workspaces__command"
              disabled={locked}
              title={lockReason}
              onClick={() =>
                run(() => workspace.openDialog({ kind: 'import' }))
              }
            >
              {t('workspace.importMenu')}
            </button>
            <button
              type="button"
              className="workspaces__command"
              onClick={() => run(workspace.download)}
            >
              {t('workspace.download')}
            </button>
            <button
              type="button"
              className="workspaces__command"
              onClick={() => run(workspace.copyJson)}
            >
              {t('workspace.copyJson')}
            </button>
            <button
              type="button"
              className="workspaces__command"
              onClick={() => run(workspace.copyLink)}
            >
              {t('workspace.copyShare')}
            </button>
            {workspace.canRevert ? (
              <button
                type="button"
                className="workspaces__command"
                disabled={locked}
                title={lockReason}
                onClick={() => run(workspace.revert)}
              >
                {t('workspace.revert')}
              </button>
            ) : null}
          </div>
        </PopoverPopup>
      </Popover>
      {dialog?.kind === 'save' ? (
        <ModalHost
          definition={{
            id: 'workspace-save',
            title: t('workspace.save'),
            size: 'sm',
            Body: ({ close: done }) => (
              <NameForm
                title={t('common.name')}
                initial=""
                submitLabel={t('workspace.save')}
                close={done}
                guard={(name) => {
                  const clean = cleanWorkspaceName(name);
                  if (!clean) return null;
                  const same = workspace.items.find(
                    (item) => item.name.toLowerCase() === clean.toLowerCase(),
                  );
                  if (same) {
                    return {
                      confirm: t('workspace.exists', { name: same.name }),
                    };
                  }
                  if (workspace.items.length >= MAX_WORKSPACES) {
                    return {
                      error: t('workspace.limit', { max: MAX_WORKSPACES }),
                    };
                  }
                  return null;
                }}
                onSubmit={(name) => workspace.save(name) !== null}
              />
            ),
          }}
          onClose={workspace.closeDialog}
        />
      ) : null}
      {dialog?.kind === 'rename' && renaming ? (
        <ModalHost
          definition={{
            id: 'workspace-rename',
            title: t('workspace.renameTitle'),
            size: 'sm',
            Body: ({ close: done }) => (
              <NameForm
                title={t('common.name')}
                initial={renaming.name}
                submitLabel={t('common.rename')}
                close={done}
                onSubmit={(name) => workspace.rename(renaming.id, name)}
              />
            ),
          }}
          onClose={workspace.closeDialog}
        />
      ) : null}
      {dialog?.kind === 'import' ? (
        <ModalHost
          definition={{
            id: 'workspace-import',
            title: t('workspace.importTitle'),
            size: 'md',
            Body: ({ close: done }) => (
              <ImportForm workspace={workspace} close={done} />
            ),
          }}
          onClose={workspace.closeDialog}
        />
      ) : null}
    </>
  );
}
