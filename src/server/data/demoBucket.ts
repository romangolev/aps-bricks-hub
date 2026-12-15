import { Scopes } from '@aps_sdk/authentication';
import { DEMO_BUCKET, isDemoObject } from '../../shared/demo.js';
import { isRecord } from '../../shared/guards.js';
import type { ViewState } from '../../shared/viewState.js';
import type { AppToken, AppTokenSource } from '../auth/appToken.js';
import { HttpError } from '../errors.js';
import { decodeUrn, encodeId } from '../ids.js';
import {
  createThumbnailFetcher,
  type Thumbnail,
  type ThumbnailSize,
} from './thumbnails.js';
import { createViewStateChecker, type ViewStateChecker } from './viewState.js';

const OSS = 'https://developer.api.autodesk.com/oss/v2/buckets';
const OBJECTS_PATH = `/oss/v2/buckets/${DEMO_BUCKET}/objects`;
const MAX_PAGES = 50;
const DEMO_THUMBNAIL_QUEUE = 32;
const LIST_TTL_MS = 5 * 60 * 1000;
const UNSETTLED_TTL_MS = 10 * 1000;
const READ_SCOPES = [Scopes.BucketRead, Scopes.DataRead] as const;
const UNSETTLED: ReadonlySet<ViewState> = new Set(['processing', 'unknown']);

export interface DemoObject {
  key: string;
  objectId: string;
  urn: string;
  size: number;
}

export interface DemoBucket {
  objects(): Promise<DemoObject[]>;
  thumbnail(
    urn: string,
    size: ThumbnailSize,
    signal?: AbortSignal,
  ): Promise<Thumbnail | null>;
  viewerToken(): Promise<AppToken>;
  viewState(urn: string): Promise<ViewState>;
}

type Fetch = (
  input: string,
  init: { headers: Record<string, string> },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

interface Listing {
  objects: DemoObject[];
  settled: boolean;
}

function nextPage(next: unknown): string {
  if (next === undefined || next === null || next === '') return '';
  const url =
    typeof next === 'string' && URL.canParse(next) ? new URL(next) : null;
  if (
    !url ||
    url.origin !== new URL(OSS).origin ||
    url.pathname !== OBJECTS_PATH ||
    url.username ||
    url.password
  ) {
    throw new HttpError(502, 'Upstream service error');
  }
  return url.href;
}

function objectsOf(body: unknown): { objects: DemoObject[]; next: string } {
  if (!isRecord(body) || !Array.isArray(body.items)) {
    throw new HttpError(502, 'Upstream service error');
  }
  const objects = body.items.filter(isRecord).flatMap((item) => {
    const { objectKey, objectId, size } = item;
    if (
      typeof objectKey !== 'string' ||
      typeof objectId !== 'string' ||
      !isDemoObject(objectId)
    ) {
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
  return { objects, next: nextPage(body.next) };
}

export function createDemoBucket(
  tokens: AppTokenSource,
  options: {
    fetchImpl?: Fetch;
    views?: ViewStateChecker;
    now?: () => number;
  } = {},
): DemoBucket {
  const fetchImpl = options.fetchImpl ?? (fetch as unknown as Fetch);
  const views = options.views ?? createViewStateChecker();
  const now = options.now ?? Date.now;
  const thumbnails = createThumbnailFetcher({
    maxWaiting: DEMO_THUMBNAIL_QUEUE,
  });
  let cached: { at: number; ttl: number; listing: Promise<Listing> } | null =
    null;

  async function readToken(): Promise<string> {
    return (await tokens.get(READ_SCOPES)).accessToken;
  }

  async function list(): Promise<Listing> {
    const token = await readToken();
    const all: DemoObject[] = [];
    let url = `${OSS}/${DEMO_BUCKET}/objects?limit=100`;
    for (let pages = 0; url; pages += 1) {
      if (pages === MAX_PAGES)
        throw new HttpError(502, 'Upstream service error');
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
    return {
      objects: all
        .filter((_, index) => states[index] === 'ready')
        .sort((a, b) => a.key.localeCompare(b.key)),
      settled: !states.some((state) => UNSETTLED.has(state)),
    };
  }

  async function objects(): Promise<DemoObject[]> {
    if (!cached || now() - cached.at > cached.ttl) {
      const listing = list();
      const entry = { at: now(), ttl: LIST_TTL_MS, listing };
      cached = entry;
      listing.then(
        (result) => {
          if (!result.settled) entry.ttl = UNSETTLED_TTL_MS;
        },
        () => {
          if (cached === entry) cached = null;
        },
      );
    }
    return (await cached.listing).objects;
  }

  return {
    objects,
    async viewerToken() {
      const scopes = (await objects()).map(
        (object) => `data:read:${object.objectId}` as Scopes,
      );
      if (scopes.length === 0) {
        throw new HttpError(503, 'Demo unavailable');
      }
      return tokens.get(scopes);
    },
    async thumbnail(urn, size, signal) {
      if (
        !isDemoObject(decodeUrn(urn)) ||
        !(await objects()).some((object) => object.urn === urn)
      ) {
        throw new HttpError(404, 'Thumbnail not found');
      }
      return thumbnails.fetch(await readToken(), urn, size, signal);
    },
    async viewState(urn) {
      return views.check(await readToken(), urn);
    },
  };
}
