import type { PropertyRow } from '../../shared/types.js';
import {
  isInternalProperty,
  type PropertyInfo,
} from '../viewer/propertyReads.js';
import { DEFAULT_DASHBOARD_PROPERTIES } from './dashboardData.js';
import { DEFAULT_EXPORT_PROPERTIES } from './excelExport.js';
import {
  DEFAULT_SUMMARY_PROPERTIES,
  formatValue,
  hasExactProperties,
  isDefaultSummaryProperties,
} from './modelSummary.js';

export type ModelSource = 'revit' | 'ifc' | 'other';

const IFC_NAMES: ReadonlySet<string> = new Set([
  'IfcClass',
  'IfcSpatialContainer',
  'IfcMaterial',
  'IFC Schema',
  'IfcPredefinedType',
  'IfcElementType',
]);
const IFC_CATEGORIES: ReadonlySet<string> = new Set([
  'IFC Properties',
  'IFC Type',
  'IFC Material',
]);
const REVIT_ONLY_NAMES: ReadonlySet<string> = new Set([
  'Assembly Code',
  'Classification Code',
  'Family',
  'Type Name',
  'Family and Type',
]);
const REVIT_ROW_MARKERS: readonly string[] = [
  'Category',
  'Assembly Code',
  'Classification Code',
  'Family',
  'Type Name',
];
const SKIPPED_NAMES: ReadonlySet<string> = new Set([
  'GUID',
  'IfcGUID',
  'Type IfcGUID',
  'Id',
  'Category Id',
  'Element ID',
  'Value',
  'Handle',
  'Hidden',
  'Required',
  'Icon',
  'Source File',
]);
const GROUPING_CATEGORIES: ReadonlySet<string> = new Set([
  'Element',
  'IFC Type',
  'Item',
]);
const GROUPING_NAMES: ReadonlySet<string> = new Set([
  'Type',
  'Layer',
  'Material',
  'Name',
]);

const IFC_SUMMARY_PREFERRED: readonly string[] = [
  'IfcClass',
  'IfcSpatialContainer',
  'IfcMaterial',
  'Material',
  'IfcElementType',
  'IFC Predefined Type',
  'IfcPredefinedType',
  'Layer',
  'Type',
  'Name',
];
const IFC_DASHBOARD_PREFERRED: readonly string[] = [
  'IfcClass',
  'IfcSpatialContainer',
  'IfcMaterial',
  'Material',
  'IfcElementType',
  'IFC Predefined Type',
  'ObjectType',
  'Layer',
  'Name',
];
const IFC_EXPORT_PREFERRED: readonly string[] = [
  'IfcClass',
  'Name',
  'IfcElementType',
  'IfcSpatialContainer',
  'IfcMaterial',
  'Material',
  'IFC Predefined Type',
  'IfcPredefinedType',
  'Layer',
  'Type',
];
const IFC_EQUIVALENTS: ReadonlyMap<string, readonly string[]> = new Map([
  ['Category', ['IfcClass']],
  ['Level', ['Level', 'IfcSpatialContainer', 'Layer']],
]);
const GENERAL_PREFERRED: readonly string[] = [
  'Type',
  'Layer',
  'Material',
  'Name',
];

export interface DefaultProfile {
  revit: readonly string[];
  ifc: readonly string[];
  general: readonly string[];
  count: number;
}

export const SUMMARY_PROFILE: DefaultProfile = {
  revit: DEFAULT_SUMMARY_PROPERTIES,
  ifc: IFC_SUMMARY_PREFERRED,
  general: GENERAL_PREFERRED,
  count: 3,
};
export const DASHBOARD_PROFILE: DefaultProfile = {
  revit: DEFAULT_DASHBOARD_PROPERTIES,
  ifc: IFC_DASHBOARD_PREFERRED,
  general: GENERAL_PREFERRED,
  count: 4,
};

export const EXPORT_PROFILE: DefaultProfile = {
  revit: DEFAULT_EXPORT_PROPERTIES,
  ifc: IFC_EXPORT_PREFERRED,
  general: GENERAL_PREFERRED,
  count: 5,
};

function visible(catalog: readonly PropertyInfo[]): PropertyInfo[] {
  return catalog.filter((info) => !isInternalProperty(info));
}

function fileExtension(name: string, extension: string): boolean {
  return name
    .replace(/ · v\d+$/, '')
    .trim()
    .toLowerCase()
    .endsWith(extension);
}

export function onlyIfcFiles(names: readonly string[] | undefined): boolean {
  const named = (names ?? []).filter((name) => name.trim() !== '');
  return named.length > 0 && named.every((name) => fileExtension(name, '.ifc'));
}

export function detectModelSource(
  catalog: readonly PropertyInfo[],
  modelNames?: readonly string[],
): ModelSource {
  const named = (modelNames ?? []).filter((name) => name.trim() !== '');
  if (
    named.some((name) => fileExtension(name, '.rvt')) &&
    named.some((name) => fileExtension(name, '.ifc'))
  ) {
    return 'revit';
  }
  const infos = visible(catalog);
  if (
    infos.some(
      (info) => IFC_NAMES.has(info.name) || IFC_CATEGORIES.has(info.category),
    ) ||
    onlyIfcFiles(named)
  ) {
    return 'ifc';
  }
  return infos.some(
    (info) => REVIT_ONLY_NAMES.has(info.name) || info.name === 'Category',
  )
    ? 'revit'
    : 'other';
}

export function hasRevitRowMarkers(rows: readonly PropertyRow[]): boolean {
  return rows.some((row) =>
    REVIT_ROW_MARKERS.some((name) => filled(row, name) !== null),
  );
}

export function initialDefaultsFromModels(
  modelNames: readonly string[],
  profile: DefaultProfile,
): string[] {
  if (!onlyIfcFiles(modelNames)) return [...profile.revit];
  const columns = profile.ifc.slice(0, profile.count);
  return columns.includes('IfcMaterial') && !columns.includes('Material')
    ? [...columns, 'Material']
    : [...columns];
}

function filled(row: PropertyRow, name: string): string | null {
  const value = row.properties[name];
  const label = formatValue(value);
  return label === '(empty)' ? null : label;
}

function candidateInfos(
  catalog: readonly PropertyInfo[],
  exclude: ReadonlySet<string> = new Set(),
): PropertyInfo[] {
  const candidates: PropertyInfo[] = [];
  const seen = new Set<string>();
  for (const info of visible(catalog)) {
    if (
      seen.has(info.name) ||
      exclude.has(info.name) ||
      SKIPPED_NAMES.has(info.name)
    ) {
      continue;
    }
    seen.add(info.name);
    candidates.push(info);
  }
  return candidates;
}

function rankedByGrouping(candidates: readonly PropertyInfo[]): PropertyInfo[] {
  const rank = (info: PropertyInfo) =>
    GROUPING_NAMES.has(info.name)
      ? 0
      : GROUPING_CATEGORIES.has(info.category)
        ? 1
        : 2;
  return candidates
    .map((info, index) => ({ info, index }))
    .sort((a, b) => rank(a.info) - rank(b.info) || a.index - b.index)
    .map(({ info }) => info);
}

export function pickCandidateProperties(
  catalog: readonly PropertyInfo[],
  count = 12,
): string[] {
  return rankedByGrouping(candidateInfos(catalog))
    .slice(0, count)
    .map((info) => info.name);
}

export function needsRowScoring(
  catalog: readonly PropertyInfo[],
  profile: DefaultProfile,
  modelNames?: readonly string[],
): boolean {
  if (catalog.length === 0) return false;
  const source = detectModelSource(catalog, modelNames);
  if (source === 'revit') return false;
  if (source === 'other') return true;
  return (
    matchPreferred(catalog, profile.ifc, profile.count).length < profile.count
  );
}

export function pickFallbackProperties(
  catalog: readonly PropertyInfo[],
  rows: readonly PropertyRow[] = [],
  count = 3,
  exclude: ReadonlySet<string> = new Set(),
): string[] {
  const candidates = candidateInfos(catalog, exclude);
  if (rows.length === 0) {
    return rankedByGrouping(candidates)
      .slice(0, count)
      .map((info) => info.name);
  }
  const maxDistinct = Math.max(20, Math.floor(rows.length * 0.5));
  const scored = candidates.map((info) => {
    const values = new Set<string>();
    let nonEmpty = 0;
    for (const row of rows) {
      const label = filled(row, info.name);
      if (label === null) continue;
      nonEmpty += 1;
      values.add(label);
    }
    const distinct = values.size;
    const fill = nonEmpty / rows.length;
    let score = fill;
    if (distinct >= 2 && distinct <= maxDistinct) score += 1;
    else if (distinct <= 1) score -= 1;
    else if (distinct > rows.length * 0.85) score -= 1;
    return { name: info.name, score, fill };
  });
  return scored
    .filter((item) => item.fill > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, count)
    .map((item) => item.name);
}

function matchPreferred(
  catalog: readonly PropertyInfo[],
  preferred: readonly string[],
  count: number,
): string[] {
  const names = new Set(visible(catalog).map((info) => info.name));
  const picked: string[] = [];
  for (const name of preferred) {
    if (picked.length === count) break;
    if (!names.has(name)) continue;
    if (name === 'Material' && picked.includes('IfcMaterial')) continue;
    picked.push(name);
  }
  return picked;
}

function withFallback(
  picked: string[],
  catalog: readonly PropertyInfo[],
  rows: readonly PropertyRow[] | undefined,
  count: number,
): string[] {
  if (picked.length >= count) return picked;
  const exclude = new Set(picked);
  if (picked.includes('IfcMaterial')) exclude.add('Material');
  return [
    ...picked,
    ...pickFallbackProperties(catalog, rows, count - picked.length, exclude),
  ];
}

export function deriveDefaults(
  catalog: readonly PropertyInfo[],
  profile: DefaultProfile,
  rows?: readonly PropertyRow[],
  modelNames?: readonly string[],
): string[] {
  if (catalog.length === 0) return [...profile.revit];
  const source = detectModelSource(catalog, modelNames);
  if (source === 'revit') return [...profile.revit];
  const { count } = profile;
  if (source === 'ifc') {
    return withFallback(
      matchPreferred(catalog, profile.ifc, count),
      catalog,
      rows,
      count,
    );
  }
  const picked =
    rows && rows.length > 0
      ? pickFallbackProperties(catalog, rows, count)
      : withFallback(
          matchPreferred(catalog, profile.general, count),
          catalog,
          rows,
          count,
        );
  return picked.length > 0 ? picked : [...profile.revit];
}

export function hasIfcSchemaProperty(
  catalog: readonly PropertyInfo[],
): boolean {
  return catalog.some((info) => info.name === 'IFC Schema');
}

export function extractIfcSchema(rows: readonly PropertyRow[]): string | null {
  for (const row of rows) {
    const label = filled(row, 'IFC Schema');
    if (label !== null) return label;
  }
  return null;
}

export function ifcAwareProperties(
  names: readonly string[],
  catalog: readonly PropertyInfo[],
  modelNames?: readonly string[],
): string[] {
  if (detectModelSource(catalog, modelNames) !== 'ifc') return [...names];
  const present = new Set(visible(catalog).map((info) => info.name));
  const mapped = names.map((name) => {
    const options = IFC_EQUIVALENTS.get(name);
    if (!options) return name;
    if (present.size === 0) {
      return options.find((option) => option !== name) ?? name;
    }
    return options.find((option) => present.has(option)) ?? name;
  });
  return [...new Set(mapped)];
}

export function ifcAwareProperty(
  name: string,
  catalog: readonly PropertyInfo[],
  modelNames?: readonly string[],
): string {
  return ifcAwareProperties([name], catalog, modelNames)[0] ?? name;
}

export function ifcExportProperties(
  names: readonly string[],
  catalog: readonly PropertyInfo[],
  modelNames?: readonly string[],
): string[] {
  return hasExactProperties(names, DEFAULT_EXPORT_PROPERTIES) &&
    catalog.length > 0 &&
    detectModelSource(catalog, modelNames) === 'ifc'
    ? deriveDefaults(catalog, EXPORT_PROFILE, undefined, modelNames)
    : ifcAwareProperties(names, catalog, modelNames);
}

export function resolveSummaryCatalogProperties(
  propertyNames: readonly string[],
  catalog: readonly PropertyInfo[],
  rows?: readonly PropertyRow[],
  modelNames?: readonly string[],
): string[] {
  if (!isDefaultSummaryProperties(propertyNames)) {
    return ifcAwareProperties(propertyNames, catalog, modelNames);
  }
  if (catalog.length === 0) return [...propertyNames];
  return deriveDefaults(catalog, SUMMARY_PROFILE, rows, modelNames);
}
