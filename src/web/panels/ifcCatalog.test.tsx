import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PropertyRow } from '../../shared/types.js';
import { instanceSettingKey } from '../layout/instanceSettings.js';
import { installMemoryStorage } from '../test/mockApi.js';
import { fireEvent, render, screen, waitFor } from '../test/render.js';
import { MockViewerAdapter } from '../viewer/MockViewerAdapter.js';
import type { PropertyInfo } from '../viewer/propertyReads.js';
import { ModelSummaryPanel } from './ModelSummaryPanel.js';

const adapters: MockViewerAdapter[] = [];

const IFC_CATALOG: PropertyInfo[] = [
  { category: 'Element', name: 'IfcClass' },
  { category: 'Element', name: 'IfcSpatialContainer' },
  { category: 'Element', name: 'IfcMaterial' },
];

const VALUES: Record<string, Record<string, string>> = {
  rvt: {
    'Assembly Code': 'A10',
    'Classification Code': 'C20',
    Name: 'Basic Wall',
  },
  ifc: {
    IfcClass: 'IfcWall',
    IfcSpatialContainer: 'Level 1',
    IfcMaterial: 'Concrete',
  },
};

function rowsFor(
  modelId: string,
  kind: 'rvt' | 'ifc',
  names: readonly string[],
): PropertyRow[] {
  const values = VALUES[kind] ?? {};
  return [
    {
      dbId: 1,
      name: 'E1',
      modelId,
      properties: Object.fromEntries(
        Object.entries(values).filter(([name]) => names.includes(name)),
      ),
    },
  ];
}

async function loaded(sources: { urn: string; name: string }[]) {
  const adapter = new MockViewerAdapter(document.createElement('div'));
  adapters.push(adapter);
  await adapter.loadModels(sources);
  await waitFor(() =>
    expect(adapter.getModels().every((m) => m.status === 'ready')).toBe(true),
  );
  const kinds = new Map(
    adapter
      .getModels()
      .map((m) => [m.id, m.name.endsWith('.ifc') ? 'ifc' : 'rvt']),
  );
  const gate = { hold: null as Promise<void> | null };
  vi.spyOn(adapter, 'getLeafProperties').mockImplementation(
    async (names, modelIds) => {
      await gate.hold;
      return (modelIds ?? adapter.getModels().map((m) => m.id)).flatMap((id) =>
        rowsFor(id, kinds.get(id) === 'ifc' ? 'ifc' : 'rvt', names),
      );
    },
  );
  return { adapter, kinds, gate };
}

beforeEach(() => {
  installMemoryStorage();
});

afterEach(() => {
  for (const adapter of adapters.splice(0)) adapter.destroy();
  vi.restoreAllMocks();
});

describe('Summary catalog defaults', () => {
  it('does not discover properties for a Revit model', async () => {
    const { adapter } = await loaded([{ urn: 'u1', name: 'Arch.rvt' }]);
    const discover = vi.spyOn(adapter, 'discoverProperties');
    render(<ModelSummaryPanel adapter={adapter} />);
    await screen.findByRole('cell', { name: 'A10' });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(discover).not.toHaveBeenCalled();
  });

  it('reads IFC columns at once and survives a failing discovery', async () => {
    const { adapter } = await loaded([{ urn: 'u1', name: 'House.ifc' }]);
    vi.spyOn(adapter, 'discoverProperties').mockRejectedValue(
      new Error('discovery failed'),
    );
    render(<ModelSummaryPanel adapter={adapter} />);
    await screen.findByRole('cell', { name: 'IfcWall' });
    expect(screen.getByRole('cell', { name: 'Level 1' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Concrete' })).toBeInTheDocument();
  });

  it('keeps rendered rows when a second model opens during discovery', async () => {
    const { adapter, kinds, gate } = await loaded([
      { urn: 'u1', name: 'House.ifc' },
    ]);
    vi.spyOn(adapter, 'discoverProperties').mockReturnValue(
      new Promise<PropertyInfo[]>(() => {}),
    );
    render(<ModelSummaryPanel adapter={adapter} />);
    await screen.findByRole('cell', { name: 'IfcWall' });
    let release = () => {};
    gate.hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const second = await adapter.addModel({ urn: 'u2', name: 'Bridge.ifc' });
    kinds.set(second.id, 'ifc');
    await waitFor(() =>
      expect(adapter.getModels().every((m) => m.status === 'ready')).toBe(true),
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getByRole('cell', { name: 'IfcWall' })).toBeInTheDocument();
    release();
    await waitFor(() =>
      expect(screen.getByRole('cell', { name: 'IfcWall' })).toBeInTheDocument(),
    );
  });

  it('classifies only the scoped IFC model when a Revit model is open too', async () => {
    const { adapter, kinds } = await loaded([
      { urn: 'u1', name: 'Arch.rvt' },
      { urn: 'u2', name: 'House.ifc' },
    ]);
    const ifcId = [...kinds].find(([, kind]) => kind === 'ifc')?.[0] ?? '';
    const discover = vi
      .spyOn(adapter, 'discoverProperties')
      .mockResolvedValue(IFC_CATALOG);
    window.localStorage.setItem(
      instanceSettingKey('summary:1'),
      JSON.stringify({ scope: ifcId }),
    );
    render(<ModelSummaryPanel adapter={adapter} panel="summary:1" />);
    await screen.findByRole('cell', { name: 'IfcWall' });
    expect(screen.queryByRole('cell', { name: 'A10' })).toBeNull();
    await waitFor(() => expect(discover).toHaveBeenCalled());
    for (const [ids] of discover.mock.calls) expect(ids).toEqual([ifcId]);
  });

  it('keeps raw property names and titles when a custom Summary is edited on IFC', async () => {
    const { adapter } = await loaded([{ urn: 'u1', name: 'House.ifc' }]);
    vi.spyOn(adapter, 'discoverProperties').mockResolvedValue([
      { category: 'Identity Data', name: 'Category' },
      ...IFC_CATALOG,
    ]);
    const key = instanceSettingKey('summary:1');
    window.localStorage.setItem(
      key,
      JSON.stringify({
        properties: ['Category'],
        view: { layout: 'grouped', titles: {} },
      }),
    );
    render(<ModelSummaryPanel adapter={adapter} panel="summary:1" />);
    await screen.findByRole('heading', { name: 'IfcClass' });
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const input = screen.getByRole('textbox', { name: 'Title for IfcClass' });
    fireEvent.change(input, { target: { value: 'Kind' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() =>
      expect(
        JSON.parse(window.localStorage.getItem(key) ?? '{}'),
      ).toMatchObject({
        properties: ['Category'],
        view: { titles: { Category: 'Kind' } },
      }),
    );
    expect(screen.getByRole('heading', { name: 'Kind' })).toBeInTheDocument();
  });
});
