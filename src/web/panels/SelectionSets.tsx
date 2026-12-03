import { useEffect, useState } from 'react';
import { ItemList, ItemRow } from '../components/ItemList.js';
import { formatCount } from '../i18n/format.js';
import { translate, useT } from '../i18n/i18n.js';
import { useSettings } from '../settings/SettingsContext.js';
import type { Language } from '../settings/settings.js';
import { MAX_NAME_LENGTH } from '../store/savedStore.js';
import { notify } from '../tasks/notifications.js';
import { Button } from '../ui/Button.js';
import { FieldLabel } from '../ui/Field.js';
import { Input } from '../ui/Input.js';
import { Select, SelectOption } from '../ui/Select.js';
import {
  deleteSet,
  MAX_SET_ELEMENTS,
  type MergeMode,
  mergeSets,
  renameSet,
  type SaveSetResult,
  saveSelectionSet,
  useSelectionSets,
} from '../viewer/selectionSets.js';
import {
  migrateSelectionSet,
  migrateSelectionSets,
  selectSet,
  stableKeysFor,
} from '../viewer/setResolution.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';

export function setMessages(
  language: Language,
): Record<Exclude<SaveSetResult, 'ok'>, string> {
  return {
    empty: translate(language, 'selectionSets.errEmpty'),
    'too-big': translate(language, 'selectionSets.errTooBig', {
      max: formatCount(MAX_SET_ELEMENTS, language),
    }),
    failed: translate(language, 'selectionSets.errSaveFailed'),
  };
}

export function SelectionSets({ adapter }: { adapter: ViewerAdapter | null }) {
  const { language } = useSettings().settings;
  const t = useT();
  const messages = setMessages(language);
  const sets = useSelectionSets();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [firstId, setFirstId] = useState('');
  const [secondId, setSecondId] = useState('');
  const [merging, setMerging] = useState(false);

  useEffect(() => {
    if (!adapter) return;
    void migrateSelectionSets(adapter).catch(() => undefined);
  }, [adapter, sets.length]);

  const save = async () => {
    if (!adapter) return;
    const items = adapter.getModelSelection();
    const stable = await stableKeysFor(adapter, items);
    const result = saveSelectionSet(name, items, stable);
    if (result === 'ok') {
      notify(t('selectionSets.saved', { name: name.trim() }), {
        tone: 'success',
      });
      setName('');
      setProblem(null);
    } else {
      setProblem(messages[result]);
      notify(messages[result], { tone: 'error' });
    }
  };

  const select = async (adapter: ViewerAdapter, id: string, total: number) => {
    const count = await selectSet(adapter, id);
    if (count === 0 && total > 0) {
      setProblem(t('selectionSets.noneOpen'));
    } else if (count < total) {
      setProblem(
        t('selectionSets.partial', {
          selected: formatCount(count, language),
          total: formatCount(total, language),
        }),
      );
    } else setProblem(null);
  };

  const ids = new Set(sets.map((set) => set.id));
  const first = ids.has(firstId) ? firstId : '';
  const second = ids.has(secondId) ? secondId : '';
  const canMerge =
    first !== '' && second !== '' && first !== second && !merging;

  const merge = async (mode: MergeMode) => {
    const left = sets.find((set) => set.id === first);
    const right = sets.find((set) => set.id === second);
    if (!canMerge || !left || !right) return;
    setMerging(true);
    if (adapter) {
      try {
        await migrateSelectionSet(adapter, first);
        await migrateSelectionSet(adapter, second);
      } catch {
        setMerging(false);
        setProblem(t('selectionSets.readFailed'));
        return;
      }
    }
    const label = (
      name.trim() ||
      `${left.name} ${mode === 'union' ? '∪' : '∩'} ${right.name}`
    ).slice(0, MAX_NAME_LENGTH);
    const result = mergeSets(label, first, second, mode);
    setMerging(false);
    if (result === 'ok') {
      notify(t('selectionSets.mergedSaved', { name: label }), {
        tone: 'success',
      });
      setName('');
      setProblem(null);
    } else if (result === 'empty') {
      setProblem(t('selectionSets.noOverlap'));
    } else {
      setProblem(messages[result]);
      notify(messages[result], { tone: 'error' });
    }
  };

  return (
    <fieldset className="settings__section">
      <legend className="settings__heading">{t('selectionSets.title')}</legend>
      <div className="settings__actions">
        <Input
          type="text"
          aria-label={t('selectionSets.nameAria')}
          placeholder={t('selectionSets.namePlaceholder')}
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void save();
          }}
        />
        <Button disabled={!adapter || !name.trim()} onClick={() => void save()}>
          {t('selectionSets.saveSelection')}
        </Button>
      </div>
      {problem ? (
        <p role="alert" className="settings__hint">
          {problem}
        </p>
      ) : null}
      {sets.length > 0 ? (
        <>
          <FieldLabel layout="row">
            {t('selectionSets.mergeA')}
            <Select
              aria-label={t('selectionSets.mergeA')}
              value={first}
              onValueChange={(next) => setFirstId(next)}
            >
              <SelectOption value="">{t('selectionSets.choose')}</SelectOption>
              {sets.map((set) => (
                <SelectOption key={set.id} value={set.id}>
                  {set.name}
                </SelectOption>
              ))}
            </Select>
          </FieldLabel>
          <FieldLabel layout="row">
            {t('selectionSets.mergeB')}
            <Select
              aria-label={t('selectionSets.mergeB')}
              value={second}
              onValueChange={(next) => setSecondId(next)}
            >
              <SelectOption value="">{t('selectionSets.choose')}</SelectOption>
              {sets.map((set) => (
                <SelectOption key={set.id} value={set.id}>
                  {set.name}
                </SelectOption>
              ))}
            </Select>
          </FieldLabel>
          <div className="settings__actions">
            <Button disabled={!canMerge} onClick={() => void merge('union')}>
              {t('selectionSets.union')}
            </Button>
            <Button
              disabled={!canMerge}
              onClick={() => void merge('intersect')}
            >
              {t('selectionSets.intersect')}
            </Button>
          </div>
          <p className="settings__hint">{t('selectionSets.mergeHint')}</p>
        </>
      ) : null}
      {sets.length === 0 ? (
        <p className="settings__hint">{t('selectionSets.none')}</p>
      ) : (
        <ItemList>
          {sets.map((set) => (
            <ItemRow key={`${set.id}:${set.name}`}>
              <Input
                type="text"
                aria-label={t('selectionSets.renameAria', { name: set.name })}
                maxLength={MAX_NAME_LENGTH}
                defaultValue={set.name}
                onBlur={(event) => {
                  const ok = renameSet(set.id, event.target.value);
                  if (!ok) event.target.value = set.name;
                  setProblem(ok ? null : t('selectionSets.renameFailed'));
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
              />
              <span className="settings__hint">
                {t('documents.elements', { count: set.items.length })}
              </span>
              <Button
                size="small"
                aria-label={t('selectionSets.selectAria', { name: set.name })}
                disabled={!adapter}
                onClick={() => {
                  if (adapter) void select(adapter, set.id, set.items.length);
                }}
              >
                {t('selectionSets.select')}
              </Button>
              <Button
                size="small"
                aria-label={t('selectionSets.deleteAria', { name: set.name })}
                onClick={() => deleteSet(set.id)}
              >
                {t('selectionSets.delete')}
              </Button>
            </ItemRow>
          ))}
        </ItemList>
      )}
    </fieldset>
  );
}
