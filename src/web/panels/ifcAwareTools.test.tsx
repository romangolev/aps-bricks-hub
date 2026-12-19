import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PropertyRow } from '../../shared/types.js';
import type { ExportOptions } from '../extensions/excelExport.js';
import { installMemoryStorage } from '../test/mockApi.js';
import { fireEvent, render, screen, waitFor } from '../test/render.js';
import { excelJob } from '../tools/excel/excelJob.js';
import {
  DEFAULT_EXCEL_TOOL_SETTINGS,
  type ExcelToolSettings,
} from '../tools/excel/excelSettings.js';
import { MockViewerAdapter } from '../viewer/MockViewerAdapter.js';
import { currentColoring } from '../viewer/modelColoring.js';
import type { PropertyInfo } from '../viewer/propertyReads.js';
import { ColorsPanel } from './ColorsPanel.js';

const adapters: MockViewerAdapter[] = [];

const IFC_CATALOG: PropertyInfo[] = [
  { category: 'Element', name: 'Category' },
  { category: 'Element', name: 'IfcClass' },
  { category: 'Element', name: 'IfcSpatialContainer' },
  { category: 'Element', name: 'IfcMaterial' },
  { category: 'IFC Type', name: 'IfcElementType' },
  { category: 'Item', name: 'Name' },
];

const VALUES: Record<'rvt' | 'ifc', Record<string, string>> = {
  rvt: {
    Category: 'Walls',
    Name: 'Basic Wall',
    'Assembly Code': 'A10',
    'Classification Code': 'C20',
    Level: 'Level 1',
  },
  ifc: {
    Category: 'Generic Models',
    IfcClass: 'IfcWall',
    IfcSpatialContainer: 'Ground Floor',
    IfcMaterial: 'Concrete',
    IfcElementType: 'Wall 200',
    Name: 'Wall',
  },
};

async function loaded(name: string) {
  const kind = name.endsWith('.ifc') ? 'ifc' : 'rvt';
  const adapter = new MockViewerAdapter(document.createElement('div'));
  adapters.push(adapter);
  await adapter.loadModels([{ urn: 'u1', name }]);
  await waitFor(() =>
    expect(adapter.getModels().every((m) => m.status === 'ready')).toBe(true),
  );
  vi.spyOn(adapter, 'discoverProperties').mockResolvedValue(
    kind === 'ifc' ? IFC_CATALOG : [],
  );
  vi.spyOn(adapter, 'getLeafProperties').mockImplementation(
    async (names, modelIds) =>
      (modelIds ?? adapter.getModels().map((m) => m.id)).map(
        (modelId): PropertyRow => ({
          dbId: 1,
          name: 'E1',
          modelId,
          properties: Object.fromEntries(
            Object.entries(VALUES[kind]).filter(([key]) => names.includes(key)),
          ),
        }),
      ),
  );
  return adapter;
}

async function exportedJson(
  adapter: MockViewerAdapter,
  settings: Partial<ExcelToolSettings> = {},
  overrides: Partial<ExportOptions> = {},
): Promise<string> {
  const save = vi.fn();
  await excelJob(
    adapter,
    { ...DEFAULT_EXCEL_TOOL_SETTINGS, format: 'json', ...settings },
    'model',
    {
      task: {
        progress: vi.fn(),
        finish: vi.fn(),
        warn: vi.fn(),
        fail: vi.fn(),
        cancel: vi.fn(),
      } as never,
      signal: new AbortController().signal,
    },
    { save, ...overrides },
  );
  const [blob] = save.mock.calls[0] ?? [];
  return (blob as Blob).text();
}

beforeEach(() => {
  installMemoryStorage();
});

afterEach(() => {
  for (const adapter of adapters.splice(0)) adapter.destroy();
  vi.restoreAllMocks();
});

describe('Colors on IFC models', () => {
  it('colours an IFC model by IfcClass', async () => {
    const adapter = await loaded('House.ifc');
    render(<ColorsPanel adapter={adapter} />);
    fireEvent.click(screen.getByRole('button', { name: 'Color the model' }));
    await waitFor(() =>
      expect(currentColoring(adapter)?.title).toBe('IfcClass'),
    );
  });

  it('colours by IfcClass when only the IFC model is shown', async () => {
    const adapter = new MockViewerAdapter(document.createElement('div'));
    adapters.push(adapter);
    await adapter.loadModels([
      { urn: 'u1', name: 'House.rvt' },
      { urn: 'u2', name: 'House.ifc' },
    ]);
    await waitFor(() =>
      expect(adapter.getModels().every((m) => m.status === 'ready')).toBe(true),
    );
    const [rvt, ifc] = adapter.getModels();
    adapter.setModelVisible(rvt?.id ?? '', false);
    vi.spyOn(adapter, 'discoverProperties').mockResolvedValue([
      { category: 'Identity Data', name: 'Category' },
      { category: 'Element', name: 'IfcClass' },
    ]);
    vi.spyOn(adapter, 'getLeafProperties').mockResolvedValue([
      {
        dbId: 1,
        name: 'E1',
        modelId: ifc?.id ?? '',
        properties: VALUES.ifc,
      },
    ]);
    render(<ColorsPanel adapter={adapter} />);
    fireEvent.click(screen.getByRole('button', { name: 'Color the model' }));
    await waitFor(() =>
      expect(currentColoring(adapter)?.title).toBe('IfcClass'),
    );
  });

  it('colours a Revit model by Category', async () => {
    const adapter = await loaded('House.rvt');
    render(<ColorsPanel adapter={adapter} />);
    fireEvent.click(screen.getByRole('button', { name: 'Color the model' }));
    await waitFor(() =>
      expect(currentColoring(adapter)?.title).toBe('Category'),
    );
  });
});

describe('Excel export on IFC models', () => {
  it('exports IFC columns from an IFC model', async () => {
    const text = await exportedJson(await loaded('House.ifc'));
    expect(text).toContain('IfcWall');
    expect(text).toContain('Ground Floor');
    expect(text).toContain('Wall 200');
    expect(text).not.toContain('Assembly Code');
  });

  it('keeps explicit column overrides on an IFC model', async () => {
    const text = await exportedJson(
      await loaded('House.ifc'),
      {},
      { propertyNames: ['Category', 'Name'], groupBy: null },
    );
    expect(text).toContain('Generic Models');
    expect(text).not.toContain('IfcWall');
  });

  it('applies a column format to the mapped IFC column', async () => {
    const text = await exportedJson(await loaded('House.ifc'), {
      properties: ['Category', 'Name'],
      columnFormats: { Category: 'measure' },
    });
    expect(text).toContain('IfcClass unit');
  });

  it('starts the clipboard write before reading the IFC catalog', async () => {
    const adapter = await loaded('House.ifc');
    let text: Promise<string> | undefined;
    const copy = vi.fn((pending: Promise<string>) => {
      text = pending;
      return pending.then(() => undefined);
    });
    const job = excelJob(
      adapter,
      { ...DEFAULT_EXCEL_TOOL_SETTINGS, format: 'copy' },
      'model',
      {
        task: {
          progress: vi.fn(),
          finish: vi.fn(),
          warn: vi.fn(),
          fail: vi.fn(),
          cancel: vi.fn(),
        } as never,
        signal: new AbortController().signal,
      },
      { copy },
    );
    expect(copy).toHaveBeenCalledTimes(1);
    await job;
    expect(await text).toContain('IfcWall');
  });

  it('exports the Revit columns from a Revit model', async () => {
    const adapter = await loaded('House.rvt');
    const discover = vi.spyOn(adapter, 'discoverProperties');
    const text = await exportedJson(adapter);
    expect(text).toContain('Assembly Code');
    expect(text).toContain('Level 1');
    expect(discover).not.toHaveBeenCalled();
  });
});
