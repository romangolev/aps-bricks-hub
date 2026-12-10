import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Icon } from '../components/icons.js';
import { useT } from '../i18n/i18n.js';
import { IconButton } from '../ui/IconButton.js';
import { useAutoCompact } from './useAutoCompact.js';

export function useQuickSettings(
  ref: RefObject<HTMLElement | null>,
  choice: boolean | undefined,
  setChoice: (next: boolean | undefined) => void,
) {
  const compact = useAutoCompact(ref);
  const open = choice ?? !compact;
  const toggle = () => {
    const next = !open;
    setChoice(next === !compact ? undefined : next);
  };
  return { open, toggle };
}

export interface QuickSettingsProps {
  label: string;
  open: boolean;
  onToggle: () => void;
  children?: ReactNode;
  part?: 'both' | 'panel' | 'toggle';
  id?: string;
}

export function QuickSettings({
  label,
  open,
  onToggle,
  children,
  part = 'both',
  id: idProp,
}: QuickSettingsProps) {
  const t = useT();
  const ownId = useId();
  const id = idProp ?? ownId;
  const toggleId = `${id}-toggle`;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const panelRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open && panelRef.current?.contains(document.activeElement)) {
      document.getElementById(toggleId)?.focus();
    }
  }, [open, toggleId]);
  const panel = (
    <div
      ref={panelRef}
      id={id}
      className="abh-quick"
      data-ready={ready || undefined}
      data-open={open}
      inert={!open}
      aria-hidden={!open || undefined}
    >
      <div className="abh-quick__inner">{children}</div>
    </div>
  );
  const toggle = (
    <IconButton
      id={toggleId}
      className="abh-quick__toggle"
      label={label}
      aria-expanded={open}
      aria-controls={id}
      tooltip={open ? t('quickSettings.hide') : t('quickSettings.show')}
      onClick={onToggle}
    >
      <Icon name="sliders" size={16} />
    </IconButton>
  );
  if (part === 'panel') return panel;
  if (part === 'toggle') return toggle;
  return (
    <>
      {toggle}
      {panel}
    </>
  );
}
