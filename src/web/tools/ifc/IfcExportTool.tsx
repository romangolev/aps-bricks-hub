import {
  DEFAULT_IFC_FILE_NAME,
  describeIfcStatus,
  exportToIfc,
} from '../../extensions/ifcExport.js';
import { translateNow } from '../../i18n/i18n.js';
import {
  exportEntry,
  exportFileName,
  statusReporter,
} from '../kernel/exportKit.js';
import {
  type ToolContext,
  type ToolContribution,
  ViewerTool,
} from '../kernel/ViewerTool.js';
import { IfcFields } from './IfcFields.js';
import { ifcBatchMode } from './ifcBatchMode.js';
import { IFC_SETTINGS, type IfcToolSettings } from './ifcSettings.js';

export function ifcFileNameFrom(fileName?: string): string {
  return exportFileName(fileName, DEFAULT_IFC_FILE_NAME, '', 'ifc');
}

export class IfcExportTool extends ViewerTool<IfcToolSettings> {
  readonly id = 'ifc';
  readonly settings = IFC_SETTINGS;

  get title(): string {
    return translateNow('tools.ifc.title');
  }

  get description(): string {
    return translateNow('tools.ifc.description');
  }

  override get exportTitle(): string {
    return translateNow('tools.ifc.tooltip');
  }

  contribute(ctx: ToolContext): ToolContribution {
    const entry = exportEntry(
      ctx,
      this.id,
      {
        id: 'export-ifc',
        icon: 'abh-ico-ifc',
        tooltip: this.exportTitle,
        label: translateNow('tools.ifc.task'),
      },
      ({ task }) =>
        exportToIfc(ctx.adapter, {
          fileName: ifcFileNameFrom(ctx.fileName()),
          settings: () => ctx.current(this),
          onStatus: statusReporter(task, describeIfcStatus),
        }),
    );
    const { openModal, focusDocuments } = ctx;
    if (!openModal && !focusDocuments) return { exports: [entry] };
    return {
      exports: [
        {
          ...entry,
          menu: [
            {
              id: ctx.id('ifc-export-now'),
              icon: 'abh-ico-ifc',
              tooltip: translateNow('tools.ifc.exportCurrent'),
              run: entry.onExport,
            },
            ...(focusDocuments
              ? [
                  {
                    id: ctx.id('ifc-batch'),
                    icon: 'abh-ico-ifc-batch',
                    tooltip: translateNow('tools.ifc.batchExport'),
                    run: () => {
                      ifcBatchMode.set(true);
                      focusDocuments();
                    },
                  },
                ]
              : []),
            ...(openModal
              ? [
                  {
                    id: ctx.id('ifc-settings'),
                    icon: 'abh-ico-ifc-settings',
                    tooltip: translateNow('tools.ifc.settings'),
                    run: () => openModal(this.modalId),
                  },
                ]
              : []),
          ],
        },
      ],
    };
  }

  override scrub(settings: IfcToolSettings): IfcToolSettings {
    return { ...settings, author: '', organisation: '' };
  }

  protected override renderFields() {
    return <IfcFields />;
  }
}
