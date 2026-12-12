import { describe, expect, it, vi } from 'vitest';
import { regionOf } from '../../shared/region.js';
import { encodeId } from '../ids.js';
import type { DemoBucket, DemoObject } from './demoBucket.js';
import {
  createDemoDataService,
  DEMO_FOLDER_ID,
  DEMO_HUB_ID,
  DEMO_PROJECT_ID,
} from './demoDataService.js';

function demoObject(key: string): DemoObject {
  const objectId = `urn:adsk.objects:os.object:aps_bricks_demo/${encodeURIComponent(key)}`;
  return { key, objectId, urn: encodeId(objectId), size: 10 };
}

function setup(keys: string[] = []) {
  const bucket: DemoBucket = {
    objects: vi.fn().mockResolvedValue(keys.map(demoObject)),
    readToken: vi.fn().mockResolvedValue('app'),
    viewerToken: vi.fn(),
    viewState: vi.fn().mockResolvedValue('ready'),
  };
  return { service: createDemoDataService(bucket), bucket };
}

describe('createDemoDataService', () => {
  it('lists one hub, project and folder', async () => {
    const { service } = setup();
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

  it('maps bucket objects to items keyed by object key', async () => {
    const { service } = setup(['A.rvt', 'B.rvt']);
    const items = await service.listFolderContents(
      '',
      DEMO_PROJECT_ID,
      DEMO_FOLDER_ID,
    );
    expect(items.map((n) => [n.id, n.name])).toEqual([
      [encodeId('A.rvt'), 'A.rvt'],
      [encodeId('B.rvt'), 'B.rvt'],
    ]);
    expect(items[0]?.tipUrn).toBe(demoObject('A.rvt').urn);
  });

  it('gives each model one viewable latest version in the EU region', async () => {
    const { service } = setup(['A.rvt']);
    const [version] = await service.listItemVersions(
      '',
      DEMO_PROJECT_ID,
      'A.rvt',
    );
    expect(version).toMatchObject({
      kind: 'version',
      name: 'v1',
      viewable: true,
      latest: true,
    });
    expect(regionOf(version?.urn ?? '')).toEqual({
      region: 'EU',
      certain: true,
    });
    await expect(
      service.listItemVersions('', DEMO_PROJECT_ID, 'missing.rvt'),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('refuses thumbnails outside the demo bucket', async () => {
    const { service, bucket } = setup();
    const other = encodeId('urn:adsk.objects:os.object:other-bucket/x.rvt');
    await expect(
      service.versionThumbnail('', other, 200),
    ).rejects.toMatchObject({
      status: 404,
    });
    expect(bucket.readToken).not.toHaveBeenCalled();
  });
});
