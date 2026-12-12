import { useId, useMemo, useState } from 'react';
import { Icon } from '../components/icons.js';
import { StateBlock } from '../components/StateBlock.js';
import { formatCount } from '../i18n/format.js';
import { useT } from '../i18n/i18n.js';
import { useSettings } from '../settings/SettingsContext.js';
import { announce } from '../tasks/notifications.js';
import { groupCatalog } from '../viewer/propertyCatalog.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';
import { usePropertyCatalog } from './usePropertyCatalog.js';
import './panels.css';
import { Badge } from '../ui/Badge.js';
import { Button } from '../ui/Button.js';
import { Checkbox } from '../ui/Checkbox.js';
import { FieldLabel } from '../ui/Field.js';
import { Input } from '../ui/Input.js';

export interface PropertyPickerProps {
  adapter: ViewerAdapter | null;
  value: readonly string[];
  onChange: (names: readonly string[]) => void;
  minimum?: number;
}

const GROUP_CAP = 100;

export function PropertyPicker({
  adapter,
  value,
  onChange,
  minimum = 1,
}: PropertyPickerProps) {
  const t = useT();
  const { language } = useSettings().settings;
  const searchId = useId();
  const [query, setQuery] = useState('');
  const state = usePropertyCatalog(adapter);
  const groups = useMemo(
    () => groupCatalog(state.catalog, query),
    [state.catalog, query],
  );
  const chosen = new Set(value);
  const locked = (name: string) => chosen.has(name) && value.length <= minimum;
  const toggle = (name: string) =>
    onChange(
      chosen.has(name) ? value.filter((v) => v !== name) : [...value, name],
    );
  const move = (name: string, delta: -1 | 1) => {
    const from = value.indexOf(name);
    const to = from + delta;
    const destination = value[to];
    if (from < 0 || destination === undefined) return;
    const next = [...value];
    next[from] = destination;
    next[to] = name;
    onChange(next);
    announce(
      t('propertyPicker.moved', {
        name,
        position: to + 1,
        total: value.length,
      }),
    );
  };

  return (
    <div className="app-picker">
      <ul
        className="app-picker__chosen"
        aria-label={t('propertyPicker.chosen')}
      >
        {value.map((name, index) => (
          <Badge key={name} variant="chip" render={<li />}>
            {name}
            <span className="app-picker__arrange">
              <button
                type="button"
                className="inline-action"
                disabled={index === 0}
                aria-label={t('propertyPicker.moveUp', { name })}
                onClick={() => move(name, -1)}
              >
                <Icon name="arrowUp" size={14} />
              </button>
              <button
                type="button"
                className="inline-action"
                disabled={index === value.length - 1}
                aria-label={t('propertyPicker.moveDown', { name })}
                onClick={() => move(name, 1)}
              >
                <Icon name="arrowDown" size={14} />
              </button>
            </span>
            <button
              type="button"
              className="inline-action app-picker__remove"
              disabled={locked(name)}
              aria-label={t('models.removeAria', { name })}
              onClick={() => toggle(name)}
            >
              <Icon name="close" size={12} />
            </button>
          </Badge>
        ))}
      </ul>
      <label htmlFor={searchId} className="app-sr-only">
        {t('propertyPicker.search')}
      </label>
      <Input
        id={searchId}
        type="search"
        placeholder={t('propertyPicker.search')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!adapter && (
        <StateBlock
          variant="empty"
          compact
          title={t('properties.noModelTitle')}
          message={t('propertyPicker.noModelMessage')}
        />
      )}
      {adapter && state.status === 'loading' && (
        <>
          <StateBlock
            variant="loading"
            compact
            message={
              state.progress
                ? t('propertyPicker.discoveringProgress', {
                    loaded: formatCount(state.progress.loaded, language),
                    total: formatCount(state.progress.total, language),
                  })
                : t('propertyPicker.discovering')
            }
            rows={3}
          />
          <Button onClick={state.cancel}>{t('common.cancel')}</Button>
        </>
      )}
      {state.status === 'cancelled' && (
        <StateBlock
          variant="empty"
          compact
          title={t('propertyPicker.cancelledTitle')}
          message={t('propertyPicker.cancelledMessage')}
          action={{ label: t('models.retry'), onClick: state.reload }}
        />
      )}
      {state.status === 'error' && (
        <StateBlock
          variant="error"
          compact
          message={t('propertyPicker.error')}
          detail={state.message}
          action={{ label: t('models.retry'), onClick: state.reload }}
        />
      )}
      {state.status === 'ready' && groups.length === 0 && (
        <p role="status" className="app-picker__none">
          {t('propertyPicker.noMatch')}
        </p>
      )}
      <div className="app-picker__groups">
        {groups.map((group) => {
          const visible = group.properties.filter(
            (info, index) => index < GROUP_CAP || chosen.has(info.name),
          );
          const hidden = group.properties.length - visible.length;
          return (
            <fieldset key={group.category} className="app-picker__group">
              <legend>{group.category}</legend>
              {visible.map((info) => (
                <FieldLabel
                  layout="inline"
                  key={`${info.category}\u0000${info.name}`}
                >
                  <Checkbox
                    checked={chosen.has(info.name)}
                    disabled={locked(info.name)}
                    onChange={() => toggle(info.name)}
                  />
                  {info.name}
                </FieldLabel>
              ))}
              {hidden > 0 && (
                <p className="app-picker__none">
                  {t('propertyPicker.more', {
                    count: hidden,
                    num: formatCount(hidden, language),
                  })}
                </p>
              )}
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}
