import type { PaintPreset } from '../extensions/paintBrushes.js';
import './panels.css';
import { useT } from '../i18n/i18n.js';
import { cn } from '../ui/cn.js';
import { iconButtonClasses } from '../ui/IconButton.js';

export function PaintSwatch({ preset }: { preset: PaintPreset }) {
  return (
    <span
      className="bsh-paint__swatch"
      style={{ background: preset.swatch }}
      aria-hidden="true"
    />
  );
}

export function StaticPaintChip({ preset }: { preset: PaintPreset }) {
  const t = useT();
  const name = t('paint.chip', { color: preset.colorName });
  return (
    <span
      className={cn(iconButtonClasses, 'bsh-paint__chip')}
      role="img"
      aria-label={name}
      title={name}
    >
      <PaintSwatch preset={preset} />
    </span>
  );
}
