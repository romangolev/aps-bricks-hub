import { useCallback, useMemo, useState } from 'react';
import type { PropertyRow } from '../../shared/types.js';
import {
  type DefaultProfile,
  hasRevitRowMarkers,
  initialDefaultsFromModels,
  onlyIfcFiles,
} from '../extensions/catalogDefaults.js';
import {
  ALL_MODELS,
  type ModelScope,
  resolveScope,
} from '../viewer/modelScope.js';
import type { PropertyInfo } from '../viewer/propertyReads.js';
import { useModels } from '../viewer/useModels.js';
import type { ViewerAdapter } from '../viewer/ViewerAdapter.js';
import { usePropertyCatalog } from './usePropertyCatalog.js';

const NO_ROWS: PropertyRow[] = [];

export interface CatalogDefaults {
  catalog: PropertyInfo[];
  modelNames: string[];
  initial: string[];
  observe: (rows: PropertyRow[], scope: ModelScope) => void;
}

export function useCatalogDefaults(
  adapter: ViewerAdapter | null,
  controlledScope: ModelScope | undefined,
  enabledForDefaults: boolean,
  profile: DefaultProfile,
): CatalogDefaults {
  const all = useModels(adapter);
  const [settledRows, setSettledRows] = useState<PropertyRow[]>(NO_ROWS);
  const [observedScope, setObservedScope] = useState<ModelScope>(ALL_MODELS);
  const observe = useCallback((rows: PropertyRow[], scope: ModelScope) => {
    setSettledRows(rows);
    setObservedScope(scope);
  }, []);
  const scope = controlledScope ?? observedScope;
  const scoped = useMemo(() => {
    const chosen = resolveScope(scope, all);
    return all.filter(
      (model) =>
        model.status === 'ready' &&
        model.visible &&
        (chosen === ALL_MODELS || model.id === chosen),
    );
  }, [all, scope]);
  const modelIds = useMemo(() => scoped.map((model) => model.id), [scoped]);
  const modelNames = useMemo(() => scoped.map((model) => model.name), [scoped]);
  const ifcOnly = onlyIfcFiles(modelNames);
  const enabled =
    enabledForDefaults &&
    (ifcOnly || (settledRows.length > 0 && !hasRevitRowMarkers(settledRows)));
  const { catalog } = usePropertyCatalog(adapter, {
    models: modelIds,
    enabled,
  });
  const initial = useMemo(
    () => initialDefaultsFromModels(modelNames, profile),
    [modelNames, profile],
  );
  return { catalog, modelNames, initial, observe };
}
