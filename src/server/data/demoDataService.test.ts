import { describe, expect, it, vi } from 'vitest';
import { regionOf } from '../../shared/region.js';
import type { ViewState } from '../../shared/viewState.js';
import type { AppTokenSource } from '../auth/appToken.js';
import { encodeId } from '../ids.js';
import {
  createDemoDataService,
  DEMO_FOLDER_ID,
  DEMO_HUB_ID,
  DEMO_PROJECT_ID,
} from './demoDataService.js';

const objectId = (key: string) =>
  `urn:adsk.objects:os.object:aps_bricks_demo/${encodeURIComponent(key)}`;

function page(keys: string[], next = '') {
  return {
    items: keys.map((key) => ({
      objectKey: key,
      objectId: objectId(key),
      size: 10,
    })),
    ...(next ? { next } : {}),
  };
}

function setup(
  states: Record<string, ViewState>,
  pages = [page(Object.keys(states))],
) {
  const tokens: AppTokenSource = {
    get: vi.fn().mockResolvedValue({ accessToken: 'app', expiresIn: 3600 }),
  };
  const queue = [...pages];
  const fetchImpl = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => queue.shift() ?? page([]),
  }));
  const views = {
    check: vi.fn(async (_token: string, urn: string) => {
      const key = Object.keys(states).find(
        (k) => encodeId(objectId(k)) === urn,
      );
      return key ? (states[key] as ViewState) : 'unknown';
    }),
    clear: vi.fn(),
  };
  const now = { value: 0 };
  const service = createDemoDataService(tokens, {
    fetchImpl,
    views,
    now: () => now.value,
  });
  return { service, fetchImpl, now };
}

describe('createDemoDataService', () => {
  it('lists one hub, project and folder', async () => {
    const { service } = setup({});
    expect((await service.listHubs('')).map((n) => n.kind)).toEqual(['hub']);
    expect((await service.listProjects('', DEMO_HUB_ID))[0]?.kind).toBe(
      'project',
    );
    const folders = await service.listTopFolders(
      '',
      DEMO_HUB_ID,
      DEMO_PROJECT_ID,
    );
    expect(folders[0]?.id).toBe(encodeId(DEMO_FOLDER_ID));
    await expect(service.listProjects('', 'other-hub')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('shows only translated objects, sorted, across bucket pages', async () => {
    const { service } = setup(
      { 'B.rvt': 'ready', 'A.rvt': 'ready', 'C.rvt': 'processing' },
      [page(['B.rvt', 'C.rvt'], 'https://next.test/page2'), page(['A.rvt'])],
    );
    const items = await service.listFolderContents(
      '',
      DEMO_PROJECT_ID,
      DEMO_FOLDER_ID,
    );
    expect(items.map((n) => n.name)).toEqual(['A.rvt', 'B.rvt']);
    expect(items[0]?.tipUrn).toBe(encodeId(objectId('A.rvt')));
  });

  it('gives each model one viewable latest version in the EU region', async () => {
    const { service } = setup({ 'A.rvt': 'ready' });
    const [version] = await service.listItemVersions(
      '',
      DEMO_PROJECT_ID,
      'A.rvt',
    );
    expect(version).toMatchObject({
      kind: 'version',
      viewable: true,
      latest: true,
    });
    expect(regionOf(version?.urn ?? '')).toEqual({
      region: 'EU',
      certain: true,
    });
  });

  it('reads the bucket once per five minutes', async () => {
    const { service, fetchImpl, now } = setup({ 'A.rvt': 'ready' }, [
      page(['A.rvt']),
      page(['A.rvt']),
    ]);
    await service.listFolderContents('', DEMO_PROJECT_ID, DEMO_FOLDER_ID);
    await service.listItemVersions('', DEMO_PROJECT_ID, 'A.rvt');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    now.value = 6 * 60 * 1000;
    await service.listFolderContents('', DEMO_PROJECT_ID, DEMO_FOLDER_ID);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('refuses thumbnails outside the demo bucket', async () => {
    const { service } = setup({});
    const other = encodeId('urn:adsk.objects:os.object:other-bucket/x.rvt');
    await expect(
      service.versionThumbnail('', other, 200),
    ).rejects.toMatchObject({
      status: 404,
    });
  });
});
