import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Icon } from '../components/icons.js';
import { DetachedUIStrings } from '../i18n/CatalogUIStrings.js';
import { translateNow } from '../i18n/i18n.js';
import { MAX_NAME_LENGTH } from '../store/savedStore.js';
import { Button } from '../ui/Button.js';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogHeader,
  DialogTitle,
} from '../ui/Dialog.js';
import { FieldLabel } from '../ui/Field.js';
import { Input } from '../ui/Input.js';

interface PresetNamePromptOptions {
  title: string;
  confirm: string;
  initial?: string;
  onSubmit: (name: string) => void;
}

function PresetNameDialog({
  title,
  confirm,
  initial = '',
  onSubmit,
  onDone,
}: PresetNamePromptOptions & { onDone: () => void }) {
  const t = translateNow;
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initial);

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    onDone();
  };

  return (
    <Dialog size="sm" onClose={onDone}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogClose>
          <Icon name="close" size={16} />
        </DialogClose>
      </DialogHeader>
      <DialogBody>
        <FieldLabel layout="inline" variant="quiet">
          <span>{t('preset.nameLabel')}</span>
          <Input
            ref={inputRef}
            type="text"
            aria-label={t('preset.nameLabel')}
            placeholder={t('preset.namePlaceholder')}
            maxLength={MAX_NAME_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submit();
            }}
          />
        </FieldLabel>
        <div className="bsh-presets">
          <Button onClick={onDone}>{t('common.cancel')}</Button>
          <Button disabled={!name.trim()} onClick={submit}>
            {confirm}
          </Button>
        </div>
      </DialogBody>
    </Dialog>
  );
}

export function promptPresetName(options: PresetNamePromptOptions): void {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  let closed = false;
  const done = () => {
    if (closed) return;
    closed = true;
    root.unmount();
    host.remove();
  };
  flushSync(() =>
    root.render(
      <DetachedUIStrings>
        <PresetNameDialog {...options} onDone={done} />
      </DetachedUIStrings>,
    ),
  );
}
