import { useRef, useState } from 'react';
import { useT } from '../i18n/i18n.js';
import { Button } from '../ui/Button.js';
import {
  Popover,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
} from '../ui/Popover.js';
import { Slider } from '../ui/Slider.js';
import {
  clampTintStrength,
  MAX_TINT_STRENGTH,
  MIN_TINT_STRENGTH,
  type ModelTint,
  TINT_STRENGTH_STEP,
  tintName,
} from './modelTint.js';

export interface ModelTintSwatchProps {
  modelName: string;
  palette: readonly string[];
  tint: ModelTint | null;
  strength: number;
  onPick: (hex: string) => void;
  onStrength: (strength: number) => void;
  onClear: () => void;
  onPaletteColor: (index: number, hex: string) => void;
  onResetPalette: () => void;
}

export function ModelTintSwatch({
  modelName,
  palette,
  tint,
  strength,
  onPick,
  onStrength,
  onClear,
  onPaletteColor,
  onResetPalette,
}: ModelTintSwatchProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const popupRef = useRef<HTMLDivElement>(null);
  const value = tint?.strength ?? strength;
  return (
    <span className="abh-models__tint">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          className="abh-models__swatch"
          style={tint ? { backgroundColor: tint.color } : undefined}
          aria-label={t('tint.aria', { name: modelName })}
          title={
            tint
              ? t('tint.current', {
                  color: tintName(tint.color),
                  percent: Math.round(tint.strength * 100),
                })
              : t('tint.add')
          }
        />
        <PopoverPopup
          ref={popupRef}
          className="abh-tint"
          align="end"
          initialFocus={popupRef}
        >
          <PopoverTitle
            className="abh-tint__title"
            render={<p />}
            title={modelName}
          >
            {modelName}
          </PopoverTitle>
          <div className="abh-tint__swatches">
            {palette.map((hex) => (
              <button
                key={hex}
                type="button"
                className="abh-tint__swatch"
                style={{ backgroundColor: hex }}
                aria-label={t('tint.ariaColor', {
                  name: modelName,
                  color: tintName(hex),
                })}
                aria-pressed={tint?.color === hex}
                onClick={() => {
                  onPick(hex);
                  setOpen(false);
                }}
              />
            ))}
          </div>
          <div className="abh-tint__strength">
            <span>{t('tint.strength')}</span>
            <Slider
              min={MIN_TINT_STRENGTH}
              max={MAX_TINT_STRENGTH}
              step={TINT_STRENGTH_STEP}
              value={value}
              aria-label={t('tint.strengthAria', { name: modelName })}
              onValueChange={(next) => onStrength(clampTintStrength(next))}
            />
            <span>{Math.round(value * 100)}%</span>
          </div>
          <div className="abh-tint__actions">
            <Button
              disabled={!tint}
              onClick={() => {
                onClear();
                setOpen(false);
              }}
            >
              {t('tint.clear')}
            </Button>
          </div>
          <details className="abh-tint__palette">
            <summary>{t('tint.editPalette')}</summary>
            <div className="abh-tint__inputs">
              {palette.map((hex, index) => (
                <input
                  key={index}
                  type="color"
                  value={hex}
                  aria-label={t('tint.paletteColor', { index: index + 1 })}
                  onChange={(event) =>
                    onPaletteColor(index, event.target.value.toLowerCase())
                  }
                />
              ))}
            </div>
            <Button onClick={onResetPalette}>{t('tint.defaultPalette')}</Button>
          </details>
        </PopoverPopup>
      </Popover>
    </span>
  );
}
