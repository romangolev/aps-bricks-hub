import { useState } from 'react';
import {
  COLOR_RULE_PRESETS,
  duplicateRulePreset,
} from '../extensions/colorRulePresets.js';
import {
  type ColorRule,
  FALLBACK_LABEL,
  MAX_RULES,
  type RuleOp,
  type RuleSet,
  sanitizeRuleSet,
} from '../extensions/colorRules.js';
import { OTHER_COLOR } from '../extensions/dashboardData.js';
import type { MessageId } from '../i18n/en.js';
import { useT } from '../i18n/i18n.js';
import { useSavedKindItems } from '../store/savedKinds.js';
import { MAX_NAME_LENGTH } from '../store/savedStore.js';
import { Button } from '../ui/Button.js';
import { Checkbox } from '../ui/Checkbox.js';
import { FieldLabel } from '../ui/Field.js';
import { Input } from '../ui/Input.js';
import { NumberField } from '../ui/NumberField.js';
import { Select, SelectOption } from '../ui/Select.js';

export interface ColorRulesProps {
  value: RuleSet;
  onChange: (next: RuleSet) => void;
  properties: readonly string[];
}

const OPS = [
  { id: 'equals', label: 'colors.opEquals' },
  { id: 'contains', label: 'colors.opContains' },
  { id: 'range', label: 'colors.opRange' },
  { id: 'empty', label: 'colors.opEmpty' },
] as const satisfies readonly { id: RuleOp; label: MessageId }[];

const NEW_RULE_COLOR = '#ff0000';
let ruleSeq = 0;

function newRuleId(): string {
  ruleSeq += 1;
  return `rule-${Date.now().toString(36)}-${ruleSeq}`;
}

export function ColorRules({ value, onChange, properties }: ColorRulesProps) {
  const t = useT();
  const presets = useSavedKindItems(COLOR_RULE_PRESETS);
  const [presetName, setPresetName] = useState('');

  const update = (id: string, patch: Partial<ColorRule>) =>
    onChange({
      ...value,
      rules: value.rules.map((rule) =>
        rule.id === id ? { ...rule, ...patch } : rule,
      ),
    });

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= value.rules.length) return;
    const rules = [...value.rules];
    const [rule] = rules.splice(index, 1);
    if (rule) rules.splice(target, 0, rule);
    onChange({ ...value, rules });
  };

  const add = () => {
    if (value.rules.length >= MAX_RULES) return;
    onChange({
      ...value,
      rules: [
        ...value.rules,
        {
          id: newRuleId(),
          property: properties[0] ?? 'Category',
          op: 'equals',
          value: '',
          min: null,
          max: null,
          color: NEW_RULE_COLOR,
          label: t('colors.ruleDefaultLabel', {
            number: value.rules.length + 1,
          }),
        },
      ],
    });
  };

  const savePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    if (COLOR_RULE_PRESETS.save(name, value)) setPresetName('');
  };

  return (
    <div className="abh-color-rules">
      <ul className="abh-color-rules__list">
        {value.rules.map((rule, index) => (
          <li key={rule.id} className="abh-color-rules__row">
            <div className="abh-color-rules__fields">
              <Select
                aria-label={t('colors.ruleProperty', { name: rule.label })}
                value={rule.property}
                onValueChange={(next) => update(rule.id, { property: next })}
              >
                {!properties.includes(rule.property) ? (
                  <SelectOption value={rule.property}>
                    {rule.property}
                  </SelectOption>
                ) : null}
                {properties.map((name) => (
                  <SelectOption key={name} value={name}>
                    {name}
                  </SelectOption>
                ))}
              </Select>
              <Select
                aria-label={t('colors.ruleOperator', { name: rule.label })}
                value={rule.op}
                onValueChange={(next) =>
                  update(rule.id, { op: next as RuleOp })
                }
              >
                {OPS.map((op) => (
                  <SelectOption key={op.id} value={op.id}>
                    {t(op.label)}
                  </SelectOption>
                ))}
              </Select>
              {rule.op === 'range' ? (
                <>
                  <FieldLabel layout="inline" variant="quiet">
                    {t('colors.min')}
                    <NumberField
                      value={rule.min ?? 0}
                      min={Number.MIN_SAFE_INTEGER}
                      integer={false}
                      onValueCommitted={(min) => update(rule.id, { min })}
                      className="abh-number--narrow"
                    />
                  </FieldLabel>
                  <FieldLabel layout="inline" variant="quiet">
                    {t('colors.max')}
                    <NumberField
                      value={rule.max ?? 0}
                      min={Number.MIN_SAFE_INTEGER}
                      integer={false}
                      onValueCommitted={(max) => update(rule.id, { max })}
                      className="abh-number--narrow"
                    />
                  </FieldLabel>
                </>
              ) : rule.op === 'empty' ? null : (
                <Input
                  type="text"
                  aria-label={t('colors.ruleValue', { name: rule.label })}
                  value={rule.value}
                  onChange={(event) =>
                    update(rule.id, { value: event.target.value })
                  }
                />
              )}
              <input
                type="color"
                aria-label={t('colors.colorFor', { name: rule.label })}
                value={rule.color}
                onChange={(event) =>
                  update(rule.id, { color: event.target.value })
                }
              />
              <Input
                type="text"
                aria-label={t('colors.ruleLabel', { name: rule.label })}
                maxLength={80}
                value={rule.label}
                onChange={(event) =>
                  update(rule.id, { label: event.target.value })
                }
              />
            </div>
            <div className="abh-color-rules__actions">
              <Button
                aria-label={t('colors.moveRuleUp', { name: rule.label })}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                {t('common.moveUp')}
              </Button>
              <Button
                aria-label={t('colors.moveRuleDown', { name: rule.label })}
                disabled={index === value.rules.length - 1}
                onClick={() => move(index, 1)}
              >
                {t('common.moveDown')}
              </Button>
              <Button
                aria-label={t('colors.removeRule', { name: rule.label })}
                onClick={() =>
                  onChange({
                    ...value,
                    rules: value.rules.filter((item) => item.id !== rule.id),
                  })
                }
              >
                {t('ui.remove')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <div className="abh-color-rules__actions">
        <Button disabled={value.rules.length >= MAX_RULES} onClick={add}>
          {t('colors.addRule')}
        </Button>
      </div>
      <div className="abh-color-rules__fields">
        <FieldLabel layout="inline" variant="quiet">
          <Checkbox
            checked={value.fallback !== null}
            onChange={(event) =>
              onChange({
                ...value,
                fallback: event.target.checked ? OTHER_COLOR : null,
              })
            }
          />
          {FALLBACK_LABEL}
        </FieldLabel>
        {value.fallback !== null ? (
          <input
            type="color"
            aria-label={t('colors.fallbackColor', { name: FALLBACK_LABEL })}
            value={value.fallback}
            onChange={(event) =>
              onChange({ ...value, fallback: event.target.value })
            }
          />
        ) : null}
        <FieldLabel layout="inline" variant="quiet">
          <Checkbox
            checked={value.ghostRest}
            onChange={(event) =>
              onChange({ ...value, ghostRest: event.target.checked })
            }
          />
          {t('colors.ghostRest')}
        </FieldLabel>
      </div>
      <div className="abh-color-rules__presets">
        <Select
          className="abh-select"
          aria-label={t('colors.preset')}
          value=""
          onChange={(event) => {
            const item = presets.find(
              (preset) => preset.id === event.target.value,
            );
            if (!item) return;
            const next = sanitizeRuleSet(item.data);
            if (next) onChange(next);
          }}
        >
          <SelectOption value="">{t('colors.loadPreset')}</SelectOption>
          {presets.map((item) => (
            <SelectOption key={item.id} value={item.id}>
              {item.name}
            </SelectOption>
          ))}
        </Select>
        <Input
          type="text"
          aria-label={t('colors.presetName')}
          placeholder={t('colors.presetNamePlaceholder')}
          maxLength={MAX_NAME_LENGTH}
          value={presetName}
          onChange={(event) => setPresetName(event.target.value)}
        />
        <Button disabled={!presetName.trim()} onClick={savePreset}>
          {t('colors.savePreset')}
        </Button>
      </div>
      {presets.length > 0 ? (
        <ul className="abh-color-rules__presets">
          {presets.map((item) => (
            <li key={item.id} className="abh-color-rules__presets">
              <span>{item.name}</span>
              <Button
                aria-label={t('colors.duplicatePreset', { name: item.name })}
                onClick={() => duplicateRulePreset(item.id)}
              >
                {t('colors.duplicate')}
              </Button>
              <Button
                aria-label={t('colors.deletePreset', { name: item.name })}
                onClick={() => COLOR_RULE_PRESETS.remove(item.id)}
              >
                {t('common.delete')}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="settings__hint">{t('colors.noPresets')}</p>
      )}
    </div>
  );
}
