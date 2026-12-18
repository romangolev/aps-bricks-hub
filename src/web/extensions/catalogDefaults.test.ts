import { describe, expect, it } from 'vitest';
import type { PropertyRow } from '../../shared/types.js';
import type { PropertyInfo } from '../viewer/propertyReads.js';
import {
  DASHBOARD_PROFILE,
  deriveDefaults,
  detectModelSource,
  EXPORT_PROFILE,
  extractIfcSchema,
  hasIfcSchemaProperty,
  ifcAwareProperties,
  ifcAwareProperty,
  ifcExportProperties,
  initialDefaultsFromModels,
  onlyIfcFiles,
  pickCandidateProperties,
  pickFallbackProperties,
  resolveSummaryCatalogProperties,
  SUMMARY_PROFILE,
} from './catalogDefaults.js';
import {
  DEFAULT_DASHBOARD_PROPERTIES,
  resolveChartProperties,
} from './dashboardData.js';
import { DEFAULT_DASHBOARD_VIEW } from './dashboardPresets.js';
import { DEFAULT_EXPORT_PROPERTIES } from './excelExport.js';
import { DEFAULT_MUST_HAVE } from './healthKpis.js';
import { DEFAULT_SUMMARY_PROPERTIES } from './modelSummary.js';

const info = (category: string, name: string): PropertyInfo => ({
  category,
  name,
});

const REVIT = [
  info('Element', 'Category'),
  info('Element', 'Assembly Code'),
  info('Element', 'Classification Code'),
  info('Item', 'Name'),
];

const IFC4 = [
  info('Element', 'Category'),
  info('Element', 'IfcClass'),
  info('Element', 'IfcSpatialContainer'),
  info('Element', 'IfcMaterial'),
  info('Element', 'IfcGUID'),
  info('IFC Properties', 'IFC Schema'),
  info('IFC Type', 'IfcElementType'),
  info('Item', 'Name'),
  info('Item', 'Material'),
  info('Item', 'Source File'),
];

const row = (
  dbId: number,
  properties: PropertyRow['properties'],
): PropertyRow => ({ dbId, name: `E${dbId}`, properties });

const IFC4_ROWS = [
  row(1, {
    Category: 'Generic Models',
    IfcClass: 'IfcWall',
    IfcSpatialContainer: 'Level 1',
    IfcMaterial: 'Concrete',
    'IFC Schema': 'IFC4',
  }),
  row(2, {
    Category: 'Generic Models',
    IfcClass: 'IfcSlab',
    IfcSpatialContainer: 'Level 2',
    IfcMaterial: 'Steel',
  }),
];

describe('detectModelSource', () => {
  it('detects Revit, IFC with Category, mixed and other catalogs', () => {
    expect(detectModelSource(REVIT)).toBe('revit');
    expect(detectModelSource(IFC4)).toBe('ifc');
    expect(detectModelSource([...REVIT, ...IFC4])).toBe('ifc');
    expect(detectModelSource([info('Item', 'Name')])).toBe('other');
    expect(detectModelSource([info('Element', 'Category')])).toBe('revit');
  });

  it('does not treat a Revit IfcGUID export parameter as IFC', () => {
    expect(detectModelSource([...REVIT, info('Element', 'IfcGUID')])).toBe(
      'revit',
    );
  });

  it('detects .ifc-only scenes with unusual property names', () => {
    const odd = [info('Item', 'Name'), info('Element', 'Zone')];
    expect(detectModelSource(odd)).toBe('other');
    expect(detectModelSource(odd, ['Bridge.ifc'])).toBe('ifc');
    expect(detectModelSource(odd, ['Bridge.IFC', 'Road.ifc'])).toBe('ifc');
    expect(detectModelSource(odd, ['Bridge.ifc', 'House.rvt'])).toBe('revit');
    expect(detectModelSource(REVIT, ['Bridge.ifc'])).toBe('ifc');
  });

  it('treats IFC4 exported from Revit as IFC despite Type Name and Family', () => {
    const exported = [
      info('Element', 'Category'),
      info('Element', 'IfcClass'),
      info('IFC Properties', 'IFC Schema'),
      info('Item', 'Type Name'),
      info('Item', 'Family'),
    ];
    expect(detectModelSource(exported)).toBe('ifc');
    expect(
      detectModelSource([
        info('IFC Type', 'Type Name'),
        info('Item', 'Family'),
      ]),
    ).toBe('ifc');
  });

  it('treats a mixed Revit and IFC scene as Revit', () => {
    expect(detectModelSource(IFC4, ['Arch.rvt', 'Bridge.ifc'])).toBe('revit');
  });
});

describe('summary and dashboard defaults', () => {
  it('keeps Revit and empty-catalog defaults', () => {
    expect(deriveDefaults(REVIT, SUMMARY_PROFILE)).toEqual([
      ...DEFAULT_SUMMARY_PROPERTIES,
    ]);
    expect(deriveDefaults(REVIT, DASHBOARD_PROFILE)).toEqual([
      ...DEFAULT_DASHBOARD_PROPERTIES,
    ]);
    expect(deriveDefaults([], SUMMARY_PROFILE)).toEqual([
      ...DEFAULT_SUMMARY_PROPERTIES,
    ]);
    expect(deriveDefaults([], DASHBOARD_PROFILE)).toEqual([
      ...DEFAULT_DASHBOARD_PROPERTIES,
    ]);
  });

  it('uses IFC columns on a real IFC4 catalog even with Category', () => {
    expect(deriveDefaults(IFC4, SUMMARY_PROFILE)).toEqual([
      'IfcClass',
      'IfcSpatialContainer',
      'IfcMaterial',
    ]);
    expect(deriveDefaults(IFC4, DASHBOARD_PROFILE)).toEqual([
      'IfcClass',
      'IfcSpatialContainer',
      'IfcMaterial',
      'IfcElementType',
    ]);
  });

  it('fills IFC defaults from the catalog when IfcClass is absent', () => {
    const catalog = [
      info('IFC Properties', 'IFC Schema'),
      info('Element', 'IfcGUID'),
      info('Item', 'Name'),
      info('Item', 'Layer'),
    ];
    expect(deriveDefaults(catalog, SUMMARY_PROFILE).slice(0, 2)).toEqual([
      'Layer',
      'Name',
    ]);
  });

  it('prefers filled low-cardinality properties and skips ids and constants', () => {
    const catalog = [
      info('Element', 'IfcGUID'),
      info('Element', 'Constant'),
      info('Element', 'Unique'),
      info('Element', 'Kind'),
      info('Element', 'Empty'),
    ];
    const rows = Array.from({ length: 40 }, (_, i) =>
      row(i, {
        IfcGUID: `g${i}`,
        Constant: 'same',
        Unique: `u${i}`,
        Kind: i % 2 ? 'a' : 'b',
        Empty: null,
      }),
    );
    expect(pickFallbackProperties(catalog, rows, 1)).toEqual(['Kind']);
    expect(pickFallbackProperties(catalog, rows, 5)).not.toContain('IfcGUID');
    expect(pickFallbackProperties(catalog, rows, 5)).not.toContain('Empty');
  });

  it('picks at most 12 non-internal, non-id candidates and scores them by rows', () => {
    const names = Array.from({ length: 20 }, (_, i) => `P${i}`);
    const catalog = [
      info('Element', 'IfcGUID'),
      info('Element', 'Id'),
      ...names.map((name) => info('Element', name)),
    ];
    const candidates = pickCandidateProperties(catalog, 12);
    expect(candidates).toHaveLength(12);
    expect(candidates).not.toContain('IfcGUID');
    expect(candidates).not.toContain('Id');
    const rows = Array.from({ length: 40 }, (_, i) =>
      row(i, {
        P0: `u${i}`,
        P1: 'same',
        P2: i % 2 ? 'a' : 'b',
        P3: i % 4 ? 'x' : 'y',
      }),
    );
    expect(
      deriveDefaults(catalog, { ...SUMMARY_PROFILE, count: 2 }, rows),
    ).toEqual(['P2', 'P3']);
  });

  it('uses the same general list for Summary and Dashboard on other sources', () => {
    const other = [
      info('Item', 'Name'),
      info('Item', 'Layer'),
      info('Element', 'Zone'),
    ];
    expect(detectModelSource(other)).toBe('other');
    expect(deriveDefaults(other, SUMMARY_PROFILE)).toEqual([
      'Layer',
      'Name',
      'Zone',
    ]);
    expect(deriveDefaults(other, DASHBOARD_PROFILE)).toEqual([
      'Layer',
      'Name',
      'Zone',
    ]);
  });

  it('reads IFC columns at once only for .ifc-only scoped models', () => {
    expect(
      initialDefaultsFromModels(['A.ifc', 'B.IFC'], SUMMARY_PROFILE),
    ).toEqual(['IfcClass', 'IfcSpatialContainer', 'IfcMaterial', 'Material']);
    expect(initialDefaultsFromModels(['A.rvt'], SUMMARY_PROFILE)).toEqual([
      ...DEFAULT_SUMMARY_PROPERTIES,
    ]);
    expect(
      initialDefaultsFromModels(['A.ifc', 'B.rvt'], DASHBOARD_PROFILE),
    ).toEqual([...DEFAULT_DASHBOARD_PROPERTIES]);
    expect(initialDefaultsFromModels([], SUMMARY_PROFILE)).toEqual([
      ...DEFAULT_SUMMARY_PROPERTIES,
    ]);
  });

  it('reads the IFC schema only when exposed', () => {
    expect(hasIfcSchemaProperty(IFC4)).toBe(true);
    expect(hasIfcSchemaProperty(REVIT)).toBe(false);
    expect(extractIfcSchema(IFC4_ROWS)).toBe('IFC4');
    expect(extractIfcSchema([row(1, { IfcClass: 'IfcWall' })])).toBeNull();
  });
});

describe('resolveChartProperties with catalog defaults', () => {
  it('replaces Generic Models Category charts on IFC4 with IFC properties', () => {
    expect(
      resolveChartProperties(
        IFC4_ROWS,
        DEFAULT_DASHBOARD_VIEW.charts,
        DEFAULT_DASHBOARD_PROPERTIES,
        deriveDefaults(IFC4, DASHBOARD_PROFILE),
      ),
    ).toEqual(['IfcClass', 'IfcSpatialContainer']);
  });

  it('returns null for charts beyond the usable properties', () => {
    expect(
      resolveChartProperties(
        [row(1, { IfcClass: 'IfcWall' })],
        DEFAULT_DASHBOARD_VIEW.charts,
        DEFAULT_DASHBOARD_PROPERTIES,
        ['IfcClass', 'IfcSpatialContainer'],
      ),
    ).toEqual(['IfcClass', null]);
    expect(
      resolveChartProperties(
        [row(1, { IfcClass: 'IfcWall' })],
        DEFAULT_DASHBOARD_VIEW.charts,
        DEFAULT_DASHBOARD_PROPERTIES,
      ),
    ).toEqual(['IfcClass', null]);
  });

  it('keeps Category when no derived pool is given', () => {
    expect(
      resolveChartProperties(
        IFC4_ROWS,
        DEFAULT_DASHBOARD_VIEW.charts,
        DEFAULT_DASHBOARD_PROPERTIES,
      )[0],
    ).toBe('Category');
  });
});

describe('resolveSummaryCatalogProperties', () => {
  it('applies derived defaults to the default Summary columns on IFC4', () => {
    expect(
      resolveSummaryCatalogProperties([...DEFAULT_SUMMARY_PROPERTIES], IFC4),
    ).toEqual(deriveDefaults(IFC4, SUMMARY_PROFILE));
  });

  it('keeps custom Summary columns untouched even when none match', () => {
    expect(
      resolveSummaryCatalogProperties(['Family', 'Type Name'], IFC4),
    ).toEqual(['Family', 'Type Name']);
  });

  it('keeps a custom Summary with at least one matching property', () => {
    const custom = ['IfcClass', 'NonExistent'];
    expect(resolveSummaryCatalogProperties(custom, IFC4)).toEqual(custom);
  });

  it('returns the names untouched for an empty catalog', () => {
    expect(resolveSummaryCatalogProperties(['Family'], [])).toEqual(['Family']);
  });
});

describe('ifcAwareProperties', () => {
  it('reads the file type from a model label with a version', () => {
    expect(onlyIfcFiles(['STR-001_Steel-Frame.ifc · v1'])).toBe(true);
    expect(onlyIfcFiles(['Tower.rvt · v3'])).toBe(false);
    expect(
      ifcAwareProperties(['Category', 'Level'], [], ['Frame.ifc · v12']),
    ).toEqual(['IfcClass', 'IfcSpatialContainer']);
  });

  it('maps Category and Level to IFC properties on an IFC model', () => {
    expect(ifcAwareProperty('Category', IFC4)).toBe('IfcClass');
    expect(ifcAwareProperties([...DEFAULT_MUST_HAVE], IFC4)).toEqual([
      'IfcSpatialContainer',
      'Classification Code',
    ]);
  });

  it('falls back to Layer when the IFC model has no spatial container', () => {
    const catalog = [info('Element', 'IfcClass'), info('Item', 'Layer')];
    expect(ifcAwareProperties(['Level', 'Name'], catalog)).toEqual([
      'Layer',
      'Name',
    ]);
  });

  it('keeps a real Level but still maps a generic Category', () => {
    const catalog = [
      info('Element', 'IfcClass'),
      info('Element', 'IfcSpatialContainer'),
      info('Identity Data', 'Category'),
      info('Constraints', 'Level'),
    ];
    expect(ifcAwareProperties(['Category', 'Level'], catalog)).toEqual([
      'IfcClass',
      'Level',
    ]);
  });

  it('maps by file name before the catalog is known', () => {
    expect(ifcAwareProperties(['Category'], [], ['House.ifc'])).toEqual([
      'IfcClass',
    ]);
  });

  it('keeps Revit and other models unchanged', () => {
    expect(ifcAwareProperty('Category', REVIT)).toBe('Category');
    expect(ifcAwareProperties(['Level'], [], ['House.rvt'])).toEqual(['Level']);
    expect(ifcAwareProperties(['Level'], [], ['Plant.nwd'])).toEqual(['Level']);
  });
});

describe('ifcExportProperties', () => {
  it('replaces the default export columns with IFC columns', () => {
    expect(ifcExportProperties(DEFAULT_EXPORT_PROPERTIES, IFC4)).toEqual(
      deriveDefaults(IFC4, EXPORT_PROFILE),
    );
    expect(ifcExportProperties(DEFAULT_EXPORT_PROPERTIES, IFC4)).toEqual([
      'IfcClass',
      'Name',
      'IfcElementType',
      'IfcSpatialContainer',
      'IfcMaterial',
    ]);
  });

  it('maps custom export columns on IFC', () => {
    expect(ifcExportProperties(['Level', 'Category', 'Name'], IFC4)).toEqual([
      'IfcSpatialContainer',
      'IfcClass',
      'Name',
    ]);
  });

  it('keeps the Revit export columns', () => {
    expect(ifcExportProperties(DEFAULT_EXPORT_PROPERTIES, REVIT)).toEqual([
      ...DEFAULT_EXPORT_PROPERTIES,
    ]);
  });
});

describe('resolveSummaryCatalogProperties on presets', () => {
  it('groups a Level preset by the spatial container on IFC', () => {
    expect(
      resolveSummaryCatalogProperties(['Level'], [], undefined, ['House.ifc']),
    ).toEqual(['IfcSpatialContainer']);
    expect(resolveSummaryCatalogProperties(['Level'], REVIT)).toEqual([
      'Level',
    ]);
  });
});
