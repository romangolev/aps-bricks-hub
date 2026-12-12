import {
  DEFAULT_GLB_FILE_NAME,
  describeGlbStatus,
  exportGeometryToGlb,
} from '../../extensions/glbExport.js';
import { translateNow } from '../../i18n/i18n.js';
import { defineRecord } from '../../storage.js';
import {
  exportEntry,
  exportFileName,
  statusReporter,
} from '../kernel/exportKit.js';
import {
  readEnabled,
  type ToolContext,
  type ToolContribution,
  type ToolSettings,
  ViewerTool,
} from '../kernel/ViewerTool.js';

export const GLB_SETTINGS_KEY = 'app.tool.glb.v1';

export type GlbToolSettings = ToolSettings;

export const GLB_SETTINGS = defineRecord<GlbToolSettings>({
  key: GLB_SETTINGS_KEY,
  initial: { enabled: true },
  sanitize: (raw) => ({ enabled: readEnabled(raw) }),
});

export function glbFileNameFrom(fileName?: string): string {
  return exportFileName(fileName, DEFAULT_GLB_FILE_NAME, '-geometry', 'glb');
}

export class GlbExportTool extends ViewerTool<GlbToolSettings> {
  readonly id = 'glb';
  readonly settings = GLB_SETTINGS;

  get title(): string {
    return translateNow('tools.glb.title');
  }

  get description(): string {
    return translateNow('tools.glb.description');
  }

  override get exportTitle(): string {
    return translateNow('tools.glb.tooltip');
  }

  contribute(ctx: ToolContext): ToolContribution {
    return {
      exports: [
        exportEntry(
          ctx,
          this.id,
          {
            id: 'export-glb',
            icon: 'app-ico-glb',
            tooltip: this.exportTitle,
            label: translateNow('tools.glb.task'),
          },
          ({ task }) =>
            exportGeometryToGlb(ctx.adapter, {
              fileName: glbFileNameFrom(ctx.fileName()),
              onStatus: statusReporter(task, describeGlbStatus),
            }),
        ),
      ],
    };
  }
}
