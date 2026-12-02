import { useState } from 'react';
import { ItemList, ItemRow } from '../components/ItemList.js';
import { Icon } from '../components/icons.js';
import { translateNow, useT } from '../i18n/i18n.js';
import type { ModalDefinition } from '../modal/types.js';
import { MAX_NAME_LENGTH } from '../store/savedStore.js';
import { notify } from '../tasks/notifications.js';
import { Button } from '../ui/Button.js';
import { Input } from '../ui/Input.js';
import { usePublishedAdapter } from '../viewer/activeAdapterStore.js';
import {
  deleteViewpoint,
  goToViewpoint,
  moveViewpoint,
  nextViewpointName,
  renameViewpoint,
  saveViewpoint,
  useViewpoints,
  VIEWPOINT_MESSAGES,
} from '../viewer/viewpoints.js';

export const VIEWPOINTS_MODAL_ID = 'viewpoints';

export function ViewpointsBody() {
  const t = useT();
  const adapter = usePublishedAdapter();
  const points = useViewpoints();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const save = () => {
    if (!adapter) return;
    const result = saveViewpoint(
      name.trim() || nextViewpointName(),
      adapter.getState(),
    );
    if (result === 'ok') {
      notify(t('viewpoints.saved'), { tone: 'success' });
      setName('');
      setProblem(null);
    } else {
      setProblem(VIEWPOINT_MESSAGES[result]);
      notify(VIEWPOINT_MESSAGES[result], { tone: 'error' });
    }
  };

  const go = async (id: string) => {
    if (!adapter) return;
    const outcome = await goToViewpoint(adapter, id);
    setProblem(outcome.result === 'ok' ? null : outcome.text);
  };

  return (
    <>
      <div className="settings__actions">
        <Input
          type="text"
          aria-label={t('viewpoints.nameAria')}
          placeholder={t('viewpoints.namePlaceholder')}
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') save();
          }}
        />
        <Button disabled={!adapter} onClick={save}>
          {t('viewpoints.save')}
        </Button>
      </div>
      {problem ? (
        <p role="alert" className="settings__hint">
          {problem}
        </p>
      ) : null}
      {points.length === 0 ? (
        <p className="settings__hint">{t('viewpoints.none')}</p>
      ) : (
        <ItemList>
          {points.map((point, index) => (
            <ItemRow key={`${point.id}:${point.name}`}>
              <Input
                type="text"
                aria-label={t('viewpoints.renameAria', { name: point.name })}
                maxLength={MAX_NAME_LENGTH}
                defaultValue={point.name}
                onBlur={(event) =>
                  setProblem(
                    renameViewpoint(point.id, event.target.value)
                      ? null
                      : t('viewpoints.renameFailed'),
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
              />
              <Button
                size="small"
                aria-label={t('viewpoints.goToAria', { name: point.name })}
                disabled={!adapter}
                onClick={() => void go(point.id)}
              >
                {t('viewpoints.goTo')}
              </Button>
              <button
                type="button"
                className="inline-action"
                aria-label={t('viewpoints.moveUpAria', { name: point.name })}
                disabled={index === 0}
                onClick={() => moveViewpoint(point.id, -1)}
              >
                <Icon name="arrowUp" size={14} />
              </button>
              <button
                type="button"
                className="inline-action"
                aria-label={t('viewpoints.moveDownAria', { name: point.name })}
                disabled={index === points.length - 1}
                onClick={() => moveViewpoint(point.id, 1)}
              >
                <Icon name="arrowDown" size={14} />
              </button>
              <Button
                size="small"
                aria-label={t('viewpoints.deleteAria', { name: point.name })}
                onClick={() => deleteViewpoint(point.id)}
              >
                {t('viewpoints.delete')}
              </Button>
            </ItemRow>
          ))}
        </ItemList>
      )}
    </>
  );
}

export const VIEWPOINTS_MODAL: ModalDefinition = {
  id: VIEWPOINTS_MODAL_ID,
  get title() {
    return translateNow('viewpoints.title');
  },
  size: 'md',
  Body: ViewpointsBody,
};
