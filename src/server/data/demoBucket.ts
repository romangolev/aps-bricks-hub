import { Scopes } from '@aps_sdk/authentication';
import { DEMO_BUCKET } from '../../shared/demo.js';
import { isRecord } from '../../shared/guards.js';
import type { ViewState } from '../../shared/viewState.js';
import type { AppToken, AppTokenSource } from '../auth/appToken.js';
import { HttpError } from '../errors.js';
import { encodeId } from '../ids.js';
import { createViewStateChecker, type ViewStateChecker } from './viewState.js';

const OSS = 'https://developer.api.autodesk.com/oss/v2/buckets';
const LIST_TTL_MS = 5 * 60 * 1000;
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
  readToken(): Promise<string>;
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
  let cached: { at: number; listing: Promise<Listing> } | null = null;

  async function readToken(): Promise<string> {
    return (await tokens.get(READ_SCOPES)).accessToken;
  }

  async function list(): Promise<Listing> {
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
    return {
      objects: all
        .filter((_, index) => states[index] === 'ready')
        .sort((a, b) => a.key.localeCompare(b.key)),
      settled: !states.some((state) => UNSETTLED.has(state)),
    };
  }

  async function objects(): Promise<DemoObject[]> {
    if (!cached || now() - cached.at > LIST_TTL_MS) {
      const listing = list();
      const entry = { at: now(), listing };
      cached = entry;
      listing.then(
        (result) => {
          if (!result.settled && cached === entry) cached = null;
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
    readToken,
    async viewerToken() {
      const scopes = (await objects()).map(
        (object) => `data:read:${object.objectId}` as Scopes,
      );
      if (scopes.length === 0) {
        throw new HttpError(503, 'Demo unavailable');
      }
      return tokens.get(scopes);
    },
    async viewState(urn) {
      return views.check(await readToken(), urn);
    },
  };
}
