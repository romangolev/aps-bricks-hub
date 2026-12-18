import {
  ifcAwareProperty,
  ifcExportProperties,
  onlyIfcFiles,
} from '../../extensions/catalogDefaults.js';
import {
  describeStatus,
  type ExportOptions,
  type ExportStatus,
  exportToXlsx,
} from '../../extensions/excelExport.js';
import {
  applyNamePattern,
  DEFAULT_NAME_PATTERN,
  type ExcelSettings,
} from '../../extensions/exportFormats.js';
import { formatCount } from '../../i18n/format.js';
import { translateNow } from '../../i18n/i18n.js';
import { readSettings } from '../../settings/settings.js';
import { currentColoring } from '../../viewer/modelColoring.js';
import { scopedModels } from '../../viewer/modelScope.js';
import type { ModelInfo } from '../../viewer/modelSet.js';
import type { PropertyInfo } from '../../viewer/propertyReads.js';
import { discoverLeafProperties } from '../../viewer/sharedLeafRows.js';
import type { ViewerAdapter } from '../../viewer/ViewerAdapter.js';
import {
  confirmLargeExport,
  type ExportJob,
  exportFileName,
  runOnce,
  statusReporter,
} from '../kernel/exportKit.js';
import { EXCEL_SETTINGS, type ExcelToolSettings } from './excelSettings.js';
import { publishExcelStatus } from './excelStatus.js';

export function excelFileNameFrom(
  fileName: string | undefined,
  settings: ExcelSettings,
): string {
  const model = exportFileName(fileName, '', '', 'x').slice(0, -2) || 'model';
  const extension = settings.format === 'copy' ? 'xlsx' : settings.format;
  const pattern =
    settings.namePattern.trim() === DEFAULT_NAME_PATTERN &&
    /-properties(-|$)/i.test(model)
      ? '{model}'
      : settings.namePattern;
  return applyNamePattern(pattern, model, extension);
}

async function ifcColumns(
  adapter: ViewerAdapter,
  settings: ExcelToolSettings,
  overrides: Partial<ExportOptions>,
  models: readonly ModelInfo[],
  signal: AbortSignal,
): Promise<NonNullable<Awaited<ExportOptions['columns']>>> {
  const names = models.map((model) => model.name);
  const catalog: PropertyInfo[] = await discoverLeafProperties(adapter, {
    models: models.map((model) => model.id),
    signal,
  }).catch(() => []);
  const formats = overrides.columnFormats ?? settings.columnFormats;
  return {
    propertyNames:
      overrides.propertyNames ??
      ifcExportProperties(settings.properties, catalog, names),
    groupBy:
      overrides.groupBy !== undefined
        ? overrides.groupBy
        : settings.groupBy &&
          ifcAwareProperty(settings.groupBy, catalog, names),
    columnFormats: {
      ...Object.fromEntries(
        Object.entries(formats).map(([name, format]) => [
          ifcAwareProperty(name, catalog, names),
          format,
        ]),
      ),
      ...formats,
    },
  };
}

export async function excelJob(
  adapter: ViewerAdapter,
  settings: ExcelToolSettings,
  fileName: string | undefined,
  { task, signal }: ExportJob,
  overrides: Partial<ExportOptions> = {},
): Promise<ExportStatus> {
  const report = statusReporter(task, describeStatus);
  const models = scopedModels(settings.modelScope, adapter.getModels());
  const options: ExportOptions = {
    propertyNames: settings.properties,
    fileName: excelFileNameFrom(fileName, settings),
    format: settings.format,
    scope: settings.scope,
    modelScope: settings.modelScope,
    metadata: settings.metadata,
    exporterName: settings.exporterName,
    summarySheet: settings.summarySheet,
    groupBy: settings.groupBy,
    ...(onlyIfcFiles(models.map((model) => model.name))
      ? { columns: ifcColumns(adapter, settings, overrides, models, signal) }
      : {}),
    emptyText: settings.emptyLabel === 'blank' ? '' : '(empty)',
    coloring:
      settings.colorColumn || settings.legendSheet
        ? currentColoring(adapter)
        : null,
    legendSheet: settings.legendSheet,
    colorColumn: settings.colorColumn,
    columnFormats: settings.columnFormats,
    table: {
      delimiter: settings.csvDelimiter,
      decimal: settings.decimalMark,
      header: settings.includeHeader,
    },
    confirm: (rows) =>
      settings.confirmAbove === 0 ||
      confirmLargeExport(rows, settings.confirmAbove),
    signal,
    onProgress: (progress) =>
      task.progress(
        progress.total ? progress.loaded / progress.total : null,
        progress.total
          ? translateNow('export.progress', {
              count: progress.total,
              loaded: formatCount(progress.loaded, readSettings().language),
              total: formatCount(progress.total, readSettings().language),
            })
          : translateNow('export.phase.readingProperties'),
      ),
    ...overrides,
  };
  return exportToXlsx(adapter, {
    ...options,
    onStatus: (status) => {
      options.onStatus?.(status);
      report(status);
      publishExcelStatus(adapter, status);
    },
  });
}

export function startExcelExport(
  adapter: ViewerAdapter,
  fileName: string | undefined,
): void {
  runOnce(
    adapter,
    'excel',
    translateNow('tools.excel.task'),
    (job) => excelJob(adapter, EXCEL_SETTINGS.read(), fileName, job),
    true,
  );
}
