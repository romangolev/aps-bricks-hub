import { isDemoObject } from '../../shared/demo.js';
import type { TreeNode } from '../../shared/types.js';
import { viewableFor } from '../../shared/viewState.js';
import type { AppToken, AppTokenSource } from '../auth/appToken.js';
import { HttpError } from '../errors.js';
import { decodeUrn, encodeId } from '../ids.js';
import {
  createDemoBucket,
  type DemoBucket,
  type DemoObject,
} from './demoBucket.js';
import { markLatest } from './mapping.js';
import { createThumbnailFetcher } from './thumbnails.js';
import type { DataService } from './types.js';

export const DEMO_HUB_ID = 'demo-hub';
export const DEMO_PROJECT_ID = 'demo-project';
export const DEMO_FOLDER_ID = 'demo-folder';

export interface Demo {
  data: DataService;
  viewerToken(): Promise<AppToken>;
}

export function createDemo(tokens: AppTokenSource): Demo {
  const bucket = createDemoBucket(tokens);
  return {
    data: createDemoDataService(bucket),
    viewerToken: () => bucket.viewerToken(),
  };
}

function notFound(what: string): HttpError {
  return new HttpError(404, `${what} not found`);
}

export function createDemoDataService(bucket: DemoBucket): DataService {
  const thumbnails = createThumbnailFetcher();

  async function objectByKey(key: string): Promise<DemoObject> {
    const object = (await bucket.objects()).find((o) => o.key === key);
    if (!object) throw notFound('Item');
    return object;
  }

  function checkHub(hubId: string): void {
    if (hubId !== DEMO_HUB_ID) throw notFound('Hub');
  }

  function checkProject(projectId: string): void {
    if (projectId !== DEMO_PROJECT_ID) throw notFound('Project');
  }

  return {
    async listHubs() {
      return [
        {
          id: encodeId(DEMO_HUB_ID),
          kind: 'hub',
          name: 'APS Bricks Hub demo',
          hasChildren: true,
          viewable: false,
          hubType: 'unknown',
        },
      ];
    },

    async listProjects(_token, hubId) {
      checkHub(hubId);
      return [
        {
          id: encodeId(DEMO_PROJECT_ID),
          kind: 'project',
          name: 'Sample models',
          hasChildren: true,
          viewable: false,
          parentId: encodeId(DEMO_HUB_ID),
        },
      ];
    },

    async listTopFolders(_token, hubId, projectId) {
      checkHub(hubId);
      checkProject(projectId);
      return [
        {
          id: encodeId(DEMO_FOLDER_ID),
          kind: 'folder',
          name: 'Snowdon Towers',
          hasChildren: true,
          viewable: false,
          parentId: encodeId(DEMO_PROJECT_ID),
        },
      ];
    },

    async listFolderContents(_token, projectId, folderId) {
      checkProject(projectId);
      if (folderId !== DEMO_FOLDER_ID) throw notFound('Folder');
      return (await bucket.objects()).map(
        (object): TreeNode => ({
          id: encodeId(object.key),
          kind: 'item',
          name: object.key,
          hasChildren: true,
          viewable: false,
          parentId: encodeId(DEMO_FOLDER_ID),
          size: object.size,
          versionNumber: 1,
          tipUrn: object.urn,
        }),
      );
    },

    async listItemVersions(_token, projectId, itemId) {
      checkProject(projectId);
      const object = await objectByKey(itemId);
      return markLatest([
        {
          id: encodeId(object.objectId),
          kind: 'version',
          name: 'v1',
          hasChildren: false,
          viewable: true,
          viewState: 'ready',
          parentId: encodeId(object.key),
          size: object.size,
          versionNumber: 1,
          urn: object.urn,
        },
      ]);
    },

    async versionViewState(_token, projectId, itemId, versionId) {
      checkProject(projectId);
      const object = await objectByKey(itemId);
      if (object.objectId !== versionId) throw notFound('Version');
      const viewState = await bucket.viewState(object.urn);
      return { viewState, viewable: viewableFor(viewState) };
    },

    async versionThumbnail(_token, urn, size, signal) {
      if (!isDemoObject(decodeUrn(urn))) throw notFound('Thumbnail');
      return thumbnails.fetch(await bucket.readToken(), urn, size, signal);
    },
  };
}
