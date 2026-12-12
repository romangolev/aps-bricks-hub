import type { PropertyRow } from '../../shared/types.js';
import {
  isInternalProperty,
  type PropertyInfo,
} from '../viewer/propertyReads.js';
import { DEFAULT_DASHBOARD_PROPERTIES } from './dashboardData.js';
import {
  DEFAULT_SUMMARY_PROPERTIES,
  formatValue,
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
const GENERAL_PREFERRED: readonly string[] = [
  'Type',
  'Layer',
  'Material',
  'Name',
];

function visible(catalog: readonly PropertyInfo[]): PropertyInfo[] {
  return catalog.filter((info) => !isInternalProperty(info));
}

function onlyIfcFiles(names: readonly string[] | undefined): boolean {
  const named = (names ?? []).filter((name) => name.trim() !== '');
  return (
    named.length > 0 &&
    named.every((name) => name.trim().toLowerCase().endsWith('.ifc'))
  );
}

export function detectModelSource(
  catalog: readonly PropertyInfo[],
  modelNames?: readonly string[],
): ModelSource {
  const infos = visible(catalog);
  const ifc = infos.some(
    (info) => IFC_NAMES.has(info.name) || IFC_CATEGORIES.has(info.category),
  );
  const revit = infos.some((info) => REVIT_ONLY_NAMES.has(info.name));
  if (revit) return 'revit';
  if (ifc || onlyIfcFiles(modelNames)) return 'ifc';
  return infos.some((info) => info.name === 'Category') ? 'revit' : 'other';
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
  kind: 'summary' | 'dashboard',
  modelNames?: readonly string[],
): boolean {
  if (catalog.length === 0) return false;
  const source = detectModelSource(catalog, modelNames);
  if (source === 'revit') return false;
  if (source === 'other') return true;
  const summary = kind === 'summary';
  return (
    matchPreferred(
      catalog,
      summary ? IFC_SUMMARY_PREFERRED : IFC_DASHBOARD_PREFERRED,
      summary ? 3 : 4,
    ).length < (summary ? 3 : 4)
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

export function deriveSummaryDefaults(
  catalog: readonly PropertyInfo[],
  rows?: readonly PropertyRow[],
  count = 3,
  modelNames?: readonly string[],
): string[] {
  if (catalog.length === 0) return [...DEFAULT_SUMMARY_PROPERTIES];
  const source = detectModelSource(catalog, modelNames);
  if (source === 'revit') return [...DEFAULT_SUMMARY_PROPERTIES];
  if (source === 'ifc') {
    return withFallback(
      matchPreferred(catalog, IFC_SUMMARY_PREFERRED, count),
      catalog,
      rows,
      count,
    );
  }
  const picked =
    rows && rows.length > 0
      ? pickFallbackProperties(catalog, rows, count)
      : withFallback(
          matchPreferred(catalog, GENERAL_PREFERRED, count),
          catalog,
          rows,
          count,
        );
  return picked.length > 0 ? picked : [...DEFAULT_SUMMARY_PROPERTIES];
}

export function deriveDashboardDefaults(
  catalog: readonly PropertyInfo[],
  rows?: readonly PropertyRow[],
  count = 4,
  modelNames?: readonly string[],
): string[] {
  if (catalog.length === 0) return [...DEFAULT_DASHBOARD_PROPERTIES];
  const source = detectModelSource(catalog, modelNames);
  if (source === 'revit') return [...DEFAULT_DASHBOARD_PROPERTIES];
  if (source === 'ifc') {
    return withFallback(
      matchPreferred(catalog, IFC_DASHBOARD_PREFERRED, count),
      catalog,
      rows,
      count,
    );
  }
  const picked = pickFallbackProperties(catalog, rows, count);
  return picked.length > 0 ? picked : [...DEFAULT_DASHBOARD_PROPERTIES];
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

export function resolveSummaryCatalogProperties(
  propertyNames: readonly string[],
  catalog: readonly PropertyInfo[],
  rows?: readonly PropertyRow[],
  modelNames?: readonly string[],
): string[] {
  if (catalog.length === 0) return [...propertyNames];
  if (isDefaultSummaryProperties(propertyNames)) {
    return deriveSummaryDefaults(catalog, rows, 3, modelNames);
  }
  const known = new Set(
    catalog
      .filter((info) => !isInternalProperty(info))
      .map((info) => info.name),
  );
  return propertyNames.some((name) => known.has(name))
    ? [...propertyNames]
    : deriveSummaryDefaults(catalog, rows, 3, modelNames);
}
