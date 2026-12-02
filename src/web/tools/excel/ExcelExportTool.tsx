import { DEFAULT_EXPORT_PROPERTIES } from '../../extensions/excelExport.js';
import { translateNow } from '../../i18n/i18n.js';
import { setIdOf } from '../../viewer/selectionSets.js';
import { exportEntry } from '../kernel/exportKit.js';
import {
  type ToolContext,
  type ToolContribution,
  ViewerTool,
} from '../kernel/ViewerTool.js';
import { ExcelFields } from './ExcelFields.js';
import { excelJob } from './excelJob.js';
import { EXCEL_SETTINGS, type ExcelToolSettings } from './excelSettings.js';

export { excelFileNameFrom } from './excelJob.js';

export class ExcelExportTool extends ViewerTool<ExcelToolSettings> {
  readonly id = 'excel';
  readonly settings = EXCEL_SETTINGS;

  get title(): string {
    return translateNow('tools.excel.title');
  }

  get description(): string {
    return translateNow('tools.excel.description');
  }

  override get exportTitle(): string {
    return translateNow('tools.excel.tooltip');
  }

  override scrub(settings: ExcelToolSettings): ExcelToolSettings {
    return {
      ...settings,
      modelScope: 'all',
      scope: setIdOf(settings.scope) === undefined ? settings.scope : 'all',
      properties: DEFAULT_EXPORT_PROPERTIES,
    };
  }

  contribute(ctx: ToolContext): ToolContribution {
    return {
      exports: [
        exportEntry(
          ctx,
          this.id,
          {
            id: 'export-xlsx',
            icon: 'bsh-ico-export',
            tooltip: this.exportTitle,
            label: translateNow('tools.excel.task'),
            cancellable: true,
          },
          (job) =>
            excelJob(ctx.adapter, ctx.current(this), ctx.fileName(), job),
        ),
      ],
    };
  }

  protected override renderFields() {
    return <ExcelFields />;
  }
}
