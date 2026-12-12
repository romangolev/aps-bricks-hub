import { useId } from 'react';
import { useT } from '../i18n/i18n.js';
import { Field } from '../ui/Field.js';
import { Select, SelectOption } from '../ui/Select.js';
import type { ModelInfo } from '../viewer/modelSet.js';
import type { ModelScopeControl } from './useScopedRows.js';

export function ModelScopeSelect({
  state,
  label,
}: {
  state: ModelScopeControl;
  label: string;
}) {
  const id = useId();
  if (state.options.length === 0) return null;
  return (
    <Field layout="inline" variant="quiet" className="app-scope">
      <label htmlFor={id} className="app-sr-only">
        {label}
      </label>
      <Select
        id={id}
        value={state.scope}
        onValueChange={(next) => state.setScope(next)}
      >
        {state.options.map((option) => (
          <SelectOption key={option.id} value={option.id}>
            {option.label}
          </SelectOption>
        ))}
      </Select>
    </Field>
  );
}

export function UnavailableModels({ models }: { models: ModelInfo[] }) {
  const t = useT();
  if (models.length === 0) return null;
  return (
    <p className="app-scope__notice" role="status">
      {t('scope.unavailable', {
        names: models.map((model) => model.name).join(', '),
      })}
    </p>
  );
}

export function FailedModels({
  names,
  unavailable,
}: {
  names: string[];
  unavailable: ModelInfo[];
}) {
  const t = useT();
  const failed = names.filter(
    (name) => !unavailable.some((model) => model.name === name),
  );
  if (failed.length === 0) return null;
  return (
    <p className="app-scope__notice" role="status">
      {t('scope.failed', { count: failed.length, names: failed.join(', ') })}
    </p>
  );
}
