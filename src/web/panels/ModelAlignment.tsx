import { useId, useState } from 'react';
import type { Vec3 } from '../../shared/combined.js';
import { formatCount } from '../i18n/format.js';
import { useT } from '../i18n/i18n.js';
import { useSettings } from '../settings/SettingsContext.js';
import { Button } from '../ui/Button.js';
import { ToggleButton } from '../ui/ToggleButton.js';
import { nudgeOffset, resetOffset, snapToAnchor } from '../viewer/alignment.js';
import { formatKm, type ModelInfo, metersPerUnit } from '../viewer/modelSet.js';
import type { PlacementInfo } from '../viewer/placement.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';

export const ALIGNMENT_STEPS = [0.1, 1, 10] as const;

const AXES = [
  { axis: 0, name: 'X' },
  { axis: 1, name: 'Y' },
  { axis: 2, name: 'Z' },
] as const;

export interface ModelAlignmentProps {
  adapter: ViewerAdapter | null;
  model: ModelInfo;
  info: PlacementInfo | null;
  anchorName: string | null;
  anchorUnit?: string | null;
  offsets?: Readonly<Record<string, Vec3>> | null;
  onOffsetsChange?: (next: Record<string, Vec3> | null) => void;
}

export function ModelAlignment({
  adapter,
  model,
  info,
  anchorName,
  anchorUnit = null,
  offsets,
  onOffsetsChange,
}: ModelAlignmentProps) {
  const t = useT();
  const { language } = useSettings().settings;
  const stepLabel = (meters: number) =>
    t('alignment.stepMeters', { value: formatCount(meters, language) });
  const sharedLabel = (value: boolean | null) =>
    value === null
      ? t('alignment.unknown')
      : value
        ? t('alignment.yes')
        : t('alignment.no');
  const distanceText = (meters: number | null) =>
    meters === null
      ? t('alignment.unknown')
      : t('alignment.km', { value: formatKm(meters, language) });
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<number>(1);
  const bodyId = useId();
  const noteId = useId();
  const anchor = info?.anchor === true;
  const unitMeters = metersPerUnit(anchorUnit);
  const disabled = !onOffsetsChange;
  const change = (next: Record<string, Vec3> | null) => {
    if (!onOffsetsChange) return;
    adapter?.setModelOffsets(next);
    onOffsetsChange(next);
  };
  return (
    <div className="app-models__alignment">
      <Button
        size="small"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((current) => !current)}
      >
        {t('alignment.for', { name: model.name })}
      </Button>
      {open ? (
        <div id={bodyId} className="app-models__alignment-body">
          <p id={noteId} className="settings__hint">
            {t('alignment.visualOnly')}
          </p>
          <p className="settings__hint">
            {t('alignment.unit', {
              unit: info?.unit ?? t('alignment.unknown'),
            })}
          </p>
          <p className="settings__hint">
            {t('alignment.shared', {
              value: sharedLabel(info?.sharedCoordinates ?? null),
            })}
          </p>
          <p className="settings__hint">
            {anchor
              ? t('alignment.anchor')
              : t('alignment.distance', {
                  name: anchorName ?? t('alignment.theAnchor'),
                  distance: distanceText(info?.distanceMeters ?? null),
                })}
          </p>
          {anchor ? null : (
            <>
              <div className="app-models__tools">
                {ALIGNMENT_STEPS.map((meters) => (
                  <ToggleButton
                    size="small"
                    key={meters}
                    pressed={step === meters}
                    aria-describedby={noteId}
                    onClick={() => setStep(meters)}
                  >
                    {stepLabel(meters)}
                  </ToggleButton>
                ))}
              </div>
              <div className="app-models__tools">
                {AXES.map(({ axis, name }) => (
                  <span key={name} className="app-models__tools">
                    <Button
                      size="small"
                      aria-label={t('alignment.moveNegative', {
                        axis: name,
                        step: stepLabel(step),
                      })}
                      aria-describedby={noteId}
                      disabled={disabled}
                      onClick={() =>
                        change(
                          nudgeOffset(
                            offsets,
                            model.id,
                            axis,
                            -step,
                            unitMeters,
                          ),
                        )
                      }
                    >
                      -{name}
                    </Button>
                    <Button
                      size="small"
                      aria-label={t('alignment.movePositive', {
                        axis: name,
                        step: stepLabel(step),
                      })}
                      aria-describedby={noteId}
                      disabled={disabled}
                      onClick={() =>
                        change(
                          nudgeOffset(
                            offsets,
                            model.id,
                            axis,
                            step,
                            unitMeters,
                          ),
                        )
                      }
                    >
                      +{name}
                    </Button>
                  </span>
                ))}
              </div>
              <div className="app-models__tools">
                <Button
                  size="small"
                  aria-describedby={noteId}
                  disabled={disabled || !adapter}
                  onClick={() => {
                    if (!adapter) return;
                    change(
                      snapToAnchor(
                        offsets,
                        model.id,
                        adapter.getTogetherOffsets(),
                      ),
                    );
                  }}
                >
                  {t('alignment.snap')}
                </Button>
                <Button
                  size="small"
                  aria-describedby={noteId}
                  disabled={disabled}
                  onClick={() => change(resetOffset(offsets, model.id))}
                >
                  {t('alignment.reset')}
                </Button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
