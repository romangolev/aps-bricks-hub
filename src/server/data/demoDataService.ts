import { Scopes } from '@aps_sdk/authentication';
import { DEMO_BUCKET, isDemoObject } from '../../shared/demo.js';
import { isRecord } from '../../shared/guards.js';
import type { TreeNode } from '../../shared/types.js';
import { viewableFor } from '../../shared/viewState.js';
import type { AppTokenSource } from '../auth/appToken.js';
import { HttpError } from '../errors.js';
import { decodeUrn, encodeId } from '../ids.js';
import { markLatest } from './mapping.js';
import { createThumbnailFetcher } from './thumbnails.js';
import type { DataService } from './types.js';
import { createViewStateChecker, type ViewStateChecker } from './viewState.js';

export const DEMO_HUB_ID = 'demo-hub';
export const DEMO_PROJECT_ID = 'demo-project';
export const DEMO_FOLDER_ID = 'demo-folder';

const OSS = 'https://developer.api.autodesk.com/oss/v2/buckets';
const LIST_TTL_MS = 5 * 60 * 1000;
const READ_SCOPES = [Scopes.BucketRead, Scopes.DataRead] as const;

export const DEMO_VIEWER_SCOPES = [Scopes.ViewablesRead] as const;

interface DemoObject {
  key: string;
  objectId: string;
  urn: string;
  size: number;
}

type Fetch = (
  input: string,
  init: { headers: Record<string, string> },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

function notFound(what: string): HttpError {
  return new HttpError(404, `${what} not found`);
}

function objectsOf(body: unknown): { objects: DemoObject[]; next: string } {
  if (!isRecord(body) || !Array.isArray(body.items)) {
    throw new HttpError(502, 'Upstream service error');
  }
  const objects = body.items.filter(isRecord).flatMap((item) => {
    const { objectKey, objectId, size } = item;
    if (typeof objectKey !== 'string' || typeof objectId !== 'string') {
      return [];
    }
    return [
      {
        key: objectKey,
        objectId,
        urn: encodeId(objectId),
        size: typeof size === 'number' ? size : 0,
      },
    ];
  });
  return { objects, next: typeof body.next === 'string' ? body.next : '' };
}

export function createDemoDataService(
  tokens: AppTokenSource,
  options: {
    fetchImpl?: Fetch;
    views?: ViewStateChecker;
    now?: () => number;
  } = {},
): DataService {
  const fetchImpl = options.fetchImpl ?? (fetch as unknown as Fetch);
  const views = options.views ?? createViewStateChecker();
  const thumbnails = createThumbnailFetcher();
  const now = options.now ?? Date.now;
  let listed: { at: number; objects: Promise<DemoObject[]> } | null = null;

  async function readToken(): Promise<string> {
    return (await tokens.get(READ_SCOPES)).accessToken;
  }

  async function listBucket(): Promise<DemoObject[]> {
    const token = await readToken();
    const all: DemoObject[] = [];
    let url = `${OSS}/${DEMO_BUCKET}/objects?limit=100`;
    while (url) {
      const res = await fetchImpl(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new HttpError(502, 'Upstream service error');
      const page = objectsOf(await res.json());
      all.push(...page.objects);
      url = page.next;
    }
    const states = await Promise.all(
      all.map((object) => views.check(token, object.urn)),
    );
    return all
      .filter((_, index) => states[index] === 'ready')
      .sort((a, b) => a.key.localeCompare(b.key));
  }

  function objects(): Promise<DemoObject[]> {
    if (!listed || now() - listed.at > LIST_TTL_MS) {
      const request = listBucket();
      listed = { at: now(), objects: request };
      request.catch(() => {
        if (listed?.objects === request) listed = null;
      });
    }
    return listed.objects;
  }

  async function objectByKey(key: string): Promise<DemoObject> {
    const object = (await objects()).find((o) => o.key === key);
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
      return (await objects()).map(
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
      const viewState = await views.check(await readToken(), object.urn);
      return { viewState, viewable: viewableFor(viewState) };
    },

    async versionThumbnail(_token, urn, size, signal) {
      if (!isDemoObject(decodeUrn(urn))) throw notFound('Thumbnail');
      return thumbnails.fetch(await readToken(), urn, size, signal);
    },
  };
}
