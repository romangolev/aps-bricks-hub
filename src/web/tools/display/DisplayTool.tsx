import type { FormDefinition } from '../../components/SettingsForm.js';
import { translateNow } from '../../i18n/i18n.js';
import type { ViewerAdapter } from '../../viewer/ViewerAdapter.js';
import { type ToolContribution, ViewerTool } from '../kernel/ViewerTool.js';
import {
  DEFAULT_DISPLAY_SETTINGS,
  DISPLAY_SETTINGS,
  type DisplayToolSettings,
  displaySettingsOf,
  LIGHT_PRESETS,
} from './displaySettings.js';

export const DISPLAY_FORM: FormDefinition<DisplayToolSettings> = {
  get title() {
    return translateNow('tools.display.rendering');
  },
  get intro() {
    return translateNow('tools.display.intro');
  },
  fields: [
    {
      key: 'lightPreset',
      kind: 'select',
      get label() {
        return translateNow('tools.display.lightPreset');
      },
      options: [
        {
          value: '',
          get label() {
            return translateNow('tools.display.modelDefault');
          },
        },
        ...LIGHT_PRESETS.map((preset) => ({
          value: String(preset.value),
          label: preset.label,
        })),
      ],
      get hint() {
        return translateNow('tools.display.lightPresetHint');
      },
    },
    {
      key: 'groundShadow',
      kind: 'toggle',
      get label() {
        return translateNow('tools.display.groundShadow');
      },
      get hint() {
        return translateNow('tools.display.not2d');
      },
    },
    {
      key: 'groundReflection',
      kind: 'toggle',
      get label() {
        return translateNow('tools.display.groundReflection');
      },
      get hint() {
        return translateNow('tools.display.not2d');
      },
    },
    {
      key: 'edges',
      kind: 'toggle',
      get label() {
        return translateNow('tools.display.edges');
      },
      get hint() {
        return translateNow('tools.display.edgesHint');
      },
    },
    {
      key: 'ambientOcclusion',
      kind: 'toggle',
      get label() {
        return translateNow('tools.display.ao');
      },
      get hint() {
        return translateNow('tools.display.aoHint');
      },
    },
    {
      key: 'antialiasing',
      kind: 'toggle',
      get label() {
        return translateNow('tools.display.aa');
      },
      get hint() {
        return translateNow('tools.display.aaHint');
      },
    },
    {
      key: 'performance',
      kind: 'toggle',
      get label() {
        return translateNow('tools.display.performance');
      },
      get hint() {
        return translateNow('tools.display.performanceHint');
      },
    },
  ],
  reset: {
    get label() {
      return translateNow('tools.display.reset');
    },
    patch: {
      lightPreset: DEFAULT_DISPLAY_SETTINGS.lightPreset,
      groundShadow: DEFAULT_DISPLAY_SETTINGS.groundShadow,
      groundReflection: DEFAULT_DISPLAY_SETTINGS.groundReflection,
      edges: DEFAULT_DISPLAY_SETTINGS.edges,
      ambientOcclusion: DEFAULT_DISPLAY_SETTINGS.ambientOcclusion,
      antialiasing: DEFAULT_DISPLAY_SETTINGS.antialiasing,
      performance: DEFAULT_DISPLAY_SETTINGS.performance,
    },
  },
};

function apply(adapter: ViewerAdapter, settings: DisplayToolSettings): void {
  adapter.applyDisplaySettings(displaySettingsOf(settings));
}

export class DisplayTool extends ViewerTool<DisplayToolSettings> {
  readonly id = 'display';
  readonly settings = DISPLAY_SETTINGS;
  readonly form = DISPLAY_FORM;

  get title(): string {
    return translateNow('tools.display.title');
  }

  get description(): string {
    return translateNow('tools.display.description');
  }

  contribute(): ToolContribution {
    return {};
  }

  override toolbarSignature(settings: DisplayToolSettings): unknown {
    return [settings.enabled, displaySettingsOf(settings)];
  }

  override onSettingsChanged(
    adapter: ViewerAdapter,
    _previous: DisplayToolSettings | undefined,
    next: DisplayToolSettings,
  ): void {
    if (!next.enabled) return;
    apply(adapter, next);
  }

  override onModelsReady(
    adapter: ViewerAdapter,
    settings: DisplayToolSettings,
  ): void {
    if (!settings.enabled) return;
    apply(adapter, settings);
  }

  override onDisabled(adapter: ViewerAdapter): void {
    apply(adapter, DEFAULT_DISPLAY_SETTINGS);
  }
}
