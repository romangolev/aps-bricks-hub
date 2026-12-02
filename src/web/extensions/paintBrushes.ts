import { translateNow } from '../i18n/i18n.js';
import { colorLayersFor } from '../viewer/colorLayers.js';
import type { ModelDbId } from '../viewer/modelSet.js';
import type { Rgba, ViewerAdapter } from '../viewer/ViewerAdapter.js';

export interface PaintPreset {
  id: string;
  colorName: string;
  label: string;
  marker: string;
  color: Rgba;
  swatch: string;
}

export type PaintPaletteId =
  | 'default'
  | 'okabe-ito'
  | 'viridis'
  | 'contrast'
  | 'custom';

interface PaintPalette {
  id: PaintPaletteId;
  label: string;
  swatches: readonly { hex: string; name: string }[];
}

export const PAINT_PALETTES: readonly PaintPalette[] = [
  {
    id: 'default',
    get label() {
      return translateNow('paint.palette.default');
    },
    swatches: [
      {
        hex: '#ef4444',
        get name() {
          return translateNow('paint.color.red');
        },
      },
      {
        hex: '#22c55e',
        get name() {
          return translateNow('paint.color.green');
        },
      },
      {
        hex: '#3b82f6',
        get name() {
          return translateNow('paint.color.blue');
        },
      },
    ],
  },
  {
    id: 'okabe-ito',
    get label() {
      return translateNow('paint.palette.okabeIto');
    },
    swatches: [
      {
        hex: '#e69f00',
        get name() {
          return translateNow('paint.color.orange');
        },
      },
      {
        hex: '#56b4e9',
        get name() {
          return translateNow('paint.color.skyBlue');
        },
      },
      {
        hex: '#009e73',
        get name() {
          return translateNow('paint.color.bluishGreen');
        },
      },
      {
        hex: '#f0e442',
        get name() {
          return translateNow('paint.color.yellow');
        },
      },
      {
        hex: '#0072b2',
        get name() {
          return translateNow('paint.color.blue');
        },
      },
      {
        hex: '#d55e00',
        get name() {
          return translateNow('paint.color.vermillion');
        },
      },
      {
        hex: '#cc79a7',
        get name() {
          return translateNow('paint.color.reddishPurple');
        },
      },
      {
        hex: '#000000',
        get name() {
          return translateNow('paint.color.black');
        },
      },
    ],
  },
  {
    id: 'viridis',
    get label() {
      return translateNow('paint.palette.viridis');
    },
    swatches: [
      {
        hex: '#440154',
        get name() {
          return translateNow('paint.color.viridis1');
        },
      },
      {
        hex: '#46327e',
        get name() {
          return translateNow('paint.color.viridis2');
        },
      },
      {
        hex: '#365c8d',
        get name() {
          return translateNow('paint.color.viridis3');
        },
      },
      {
        hex: '#277f8e',
        get name() {
          return translateNow('paint.color.viridis4');
        },
      },
      {
        hex: '#1fa187',
        get name() {
          return translateNow('paint.color.viridis5');
        },
      },
      {
        hex: '#4ac16d',
        get name() {
          return translateNow('paint.color.viridis6');
        },
      },
      {
        hex: '#a0da39',
        get name() {
          return translateNow('paint.color.viridis7');
        },
      },
      {
        hex: '#fde725',
        get name() {
          return translateNow('paint.color.viridis8');
        },
      },
    ],
  },
  {
    id: 'contrast',
    get label() {
      return translateNow('paint.palette.contrast');
    },
    swatches: [
      {
        hex: '#ffffff',
        get name() {
          return translateNow('paint.color.white');
        },
      },
      {
        hex: '#000000',
        get name() {
          return translateNow('paint.color.black');
        },
      },
      {
        hex: '#ffff00',
        get name() {
          return translateNow('paint.color.yellow');
        },
      },
      {
        hex: '#00ffff',
        get name() {
          return translateNow('paint.color.cyan');
        },
      },
    ],
  },
  {
    id: 'custom',
    get label() {
      return translateNow('paint.palette.custom');
    },
    swatches: [],
  },
];

function swatchName(hex: string): string | undefined {
  for (const palette of PAINT_PALETTES) {
    const swatch = palette.swatches.find((item) => item.hex === hex);
    if (swatch) return swatch.name;
  }
  return undefined;
}

export const DEFAULT_PAINT_PALETTE_ID: PaintPaletteId = 'default';

const DEFAULT_SWATCHES =
  PAINT_PALETTES.find((palette) => palette.id === 'default')?.swatches ?? [];

function presetLabel(colorName: string, marker: string): string {
  return translateNow('paint.presetLabel', {
    color: colorName.toLowerCase(),
    marker,
  });
}

export const PAINT_PRESETS: readonly PaintPreset[] = [
  {
    id: 'paint-ef4444',
    get colorName() {
      return translateNow('paint.color.red');
    },
    get label() {
      return presetLabel(this.colorName, '1');
    },
    marker: '1',
    color: [1, 0, 0, 0.5],
    swatch: '#ef4444',
  },
  {
    id: 'paint-22c55e',
    get colorName() {
      return translateNow('paint.color.green');
    },
    get label() {
      return presetLabel(this.colorName, '2');
    },
    marker: '2',
    color: [0, 1, 0, 0.5],
    swatch: '#22c55e',
  },
  {
    id: 'paint-3b82f6',
    get colorName() {
      return translateNow('paint.color.blue');
    },
    get label() {
      return presetLabel(this.colorName, '3');
    },
    marker: '3',
    color: [0, 0, 1, 0.5],
    swatch: '#3b82f6',
  },
];

export const DEFAULT_PAINT_PALETTE: readonly string[] = DEFAULT_SWATCHES.map(
  (swatch) => swatch.hex,
);
export const DEFAULT_PAINT_INTENSITY = 0.5;
export const MAX_PAINT_SWATCHES = 8;
export const NEW_SWATCH_COLOR = '#f59e0b';
export const PALETTE_ICON = 'paint-swatch';

const HEX = /^#[0-9a-f]{6}$/i;

export function sanitizePalette(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_PAINT_PALETTE];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item === 'string' && HEX.test(item)) {
      seen.add(item.toLowerCase());
    }
  }
  const palette = [...seen].slice(0, MAX_PAINT_SWATCHES);
  return palette.length > 0 ? palette : [...DEFAULT_PAINT_PALETTE];
}

export function sanitizePaletteId(value: unknown): PaintPaletteId {
  const match = PAINT_PALETTES.find((palette) => palette.id === value);
  return match?.id ?? DEFAULT_PAINT_PALETTE_ID;
}

export function resolvePaintPalette(
  paletteId: PaintPaletteId,
  custom: readonly string[],
): string[] {
  const named = PAINT_PALETTES.find((palette) => palette.id === paletteId);
  if (!named || named.id === 'custom') return sanitizePalette(custom);
  return named.swatches.map((swatch) => swatch.hex);
}

export function sanitizeIntensity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_PAINT_INTENSITY;
  }
  return Math.round(Math.min(1, Math.max(0.1, value)) * 20) / 20;
}

export function hexToRgba(hex: string, intensity: number): Rgba {
  const channel = (offset: number) =>
    Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return [channel(1), channel(3), channel(5), intensity];
}

export function paletteToPresets(
  palette: readonly string[],
  intensity: number,
): PaintPreset[] {
  const seen = new Set<string>();
  return palette.map((hex, index) => {
    const base = `paint-${hex.slice(1)}`;
    const id = seen.has(base) ? `${base}-${index}` : base;
    seen.add(id);
    const colorName = swatchName(hex.toLowerCase()) ?? hex.toUpperCase();
    const marker = String(index + 1);
    return {
      id,
      colorName,
      label: presetLabel(colorName, marker),
      marker,
      color: hexToRgba(hex, intensity),
      swatch: hex,
    };
  });
}

export function resetPaintLabel(): string {
  return translateNow('paint.resetAppearance');
}

export interface PaintBatch {
  items: ModelDbId[];
  color: Rgba;
}

export function applyPaintPlan(
  adapter: ViewerAdapter,
  batches: readonly PaintBatch[],
  clear = false,
): void {
  const controller = colorLayersFor(adapter);
  if (clear) controller.clearSource('paint');
  for (const batch of batches) {
    if (batch.items.length === 0) continue;
    controller.setColors('paint', batch.items, batch.color);
  }
}

export function resetPaint(adapter: ViewerAdapter): void {
  colorLayersFor(adapter).clearSource('paint');
}
