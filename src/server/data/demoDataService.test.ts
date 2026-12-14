import { describe, expect, it, vi } from 'vitest';
import {
  DEMO_FOLDER_ID,
  DEMO_HUB_ID,
  DEMO_PROJECT_ID,
  DEMO_TRAIL,
} from '../../shared/demo.js';
import { regionOf } from '../../shared/region.js';
import { encodeId } from '../ids.js';
import type { DemoBucket, DemoObject } from './demoBucket.js';
import { createDemoDataService } from './demoDataService.js';

function demoObject(key: string): DemoObject {
  const objectId = `urn:adsk.objects:os.object:aps_bricks_demo/${encodeURIComponent(key)}`;
  return { key, objectId, urn: encodeId(objectId), size: 10 };
}

function setup(keys: string[] = []) {
  const bucket: DemoBucket = {
    objects: vi.fn().mockResolvedValue(keys.map(demoObject)),
    thumbnail: vi.fn().mockResolvedValue(null),
    viewerToken: vi.fn(),
    viewState: vi.fn().mockResolvedValue('ready'),
  };
  return { service: createDemoDataService(bucket), bucket };
}

describe('createDemoDataService', () => {
  it('gives the client a trail of the hub, project and folder node ids', async () => {
    const { service } = setup();
    const [hub] = await service.listHubs('');
    const [project] = await service.listProjects('', DEMO_HUB_ID);
    const [folder] = await service.listTopFolders(
      '',
      DEMO_HUB_ID,
      DEMO_PROJECT_ID,
    );
    expect(DEMO_TRAIL).toEqual([hub?.id, project?.id, folder?.id]);
  });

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

  it('asks the bucket for thumbnails', async () => {
    const { service, bucket } = setup();
    const urn = demoObject('A.rvt').urn;
    await service.versionThumbnail('', urn, 200);
    expect(bucket.thumbnail).toHaveBeenCalledWith(urn, 200, undefined);
  });
});
