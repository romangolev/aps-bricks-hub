import { useCallback, useEffect, useState } from 'react';
import { StateBlock } from '../components/StateBlock.js';
import { writeClipboard } from '../extensions/clipboard.js';
import type { MessageId } from '../i18n/en.js';
import { useT } from '../i18n/i18n.js';
import { notify } from '../tasks/notifications.js';
import { measurementsCsv } from '../viewer/measurements.js';
import type {
  MeasureMode,
  MeasurementInfo,
  ViewerAdapter,
} from '../viewer/ViewerAdapter.js';
import { useResolvedAdapter } from './useScopedRows.js';
import './panels.css';
import { Button } from '../ui/Button.js';
import { Card, CardHeader, CardTitle } from '../ui/Card.js';

export interface MeasurementsPanelProps {
  adapter?: ViewerAdapter | null;
}

const MODES = [
  { mode: 'distance', label: 'measure.distance' },
  { mode: 'angle', label: 'measure.angle' },
  { mode: 'area', label: 'measure.area' },
] as const satisfies readonly { mode: MeasureMode; label: MessageId }[];

export function MeasurementsPanel({
  adapter: override,
}: MeasurementsPanelProps) {
  const t = useT();
  const adapter = useResolvedAdapter(override);
  const [list, setList] = useState<MeasurementInfo[]>([]);
  const [notice, setNotice] = useState('');

  const read = useCallback(() => {
    setList(adapter ? adapter.listMeasurements() : []);
  }, [adapter]);

  useEffect(() => {
    read();
    if (!adapter) return;
    return adapter.onMeasurementsChange(read);
  }, [adapter, read]);

  const measure = async (mode: MeasureMode) => {
    if (!adapter) return;
    let started = false;
    try {
      started = await adapter.startMeasure(mode);
    } catch {
      started = false;
    }
    setNotice(started ? '' : t('measure.unavailable'));
    read();
  };

  const copy = async () => {
    if (await writeClipboard(measurementsCsv(list))) {
      notify(t('measure.copied'));
    } else {
      setNotice(t('chart.copyFailed'));
    }
  };

  const clear = () => {
    if (!adapter) return;
    adapter.clearMeasurements();
    read();
  };

  return (
    <Card className="bsh-measures" aria-label={t('measure.title')}>
      <CardHeader>
        <CardTitle>{t('measure.title')}</CardTitle>
      </CardHeader>
      {adapter ? (
        <>
          <div className="bsh-measures__tools">
            {MODES.map(({ mode, label }) => (
              <Button key={mode} onClick={() => void measure(mode)}>
                {t(label)}
              </Button>
            ))}
          </div>
          {list.length === 0 ? (
            <StateBlock
              variant="empty"
              title={t('measure.emptyTitle')}
              message={t('measure.emptyMessage')}
              compact
            />
          ) : (
            <ul className="bsh-measures__list">
              {list.map((entry) => (
                <li key={entry.id} className="bsh-measures__row">
                  <span className="bsh-measures__type">{entry.type}</span>
                  <span className="bsh-measures__value">{entry.value}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="bsh-measures__tools">
            <Button onClick={() => void copy()}>{t('measure.copyCsv')}</Button>
            <Button onClick={clear}>{t('ui.clear')}</Button>
            <Button onClick={read}>{t('common.refresh')}</Button>
          </div>
          {notice ? (
            <p className="bsh-measures__notice" role="status">
              {notice}
            </p>
          ) : null}
        </>
      ) : (
        <StateBlock
          variant="empty"
          title={t('measure.noModelTitle')}
          message={t('measure.noModelMessage')}
          compact
        />
      )}
      <p className="bsh-muted">{t('measure.note')}</p>
    </Card>
  );
}
