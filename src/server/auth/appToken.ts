import { AuthenticationClient, type Scopes } from '@aps_sdk/authentication';
import { HttpError, toHttpError } from '../errors.js';

export interface AppToken {
  accessToken: string;
  expiresIn: number;
}

export interface AppTokenSource {
  get(scopes: readonly Scopes[]): Promise<AppToken>;
}

type Client = Pick<AuthenticationClient, 'getTwoLeggedToken'>;

const RENEW_BEFORE_MS = 5 * 60 * 1000;
const READ_ONLY_SCOPE =
  /^(?:bucket:read|viewables:read|data:read|data:read:urn:adsk\.[!-)+-~]+)$/;

export class RefusedScopeError extends Error {
  constructor(scope: unknown) {
    super(`App tokens are read-only: refused scope ${JSON.stringify(scope)}`);
    this.name = 'RefusedScopeError';
  }
}

function readOnlyScopes(scopes: unknown): string[] {
  if (!Array.isArray(scopes) || scopes.length === 0) {
    throw new RefusedScopeError(scopes);
  }
  const valid: string[] = [];
  for (let index = 0; index < scopes.length; index += 1) {
    const scope: unknown = scopes[index];
    if (!(index in scopes) || typeof scope !== 'string') {
      throw new RefusedScopeError(typeof scope);
    }
    if (!READ_ONLY_SCOPE.test(scope)) throw new RefusedScopeError(scope);
    valid.push(scope);
  }
  return valid;
}

interface Cached {
  accessToken: string;
  expiresAt: number;
}

export function createAppTokenSource(
  clientId: string,
  clientSecret: string,
  client: Client = new AuthenticationClient(),
  now: () => number = Date.now,
): AppTokenSource {
  const cache = new Map<string, Cached>();
  const pending = new Map<string, Promise<Cached>>();

  async function issue(scopes: string[]): Promise<Cached> {
    try {
      const token = await client.getTwoLeggedToken(
        clientId,
        clientSecret,
        scopes as Scopes[],
      );
      return {
        accessToken: token.access_token,
        expiresAt: now() + token.expires_in * 1000,
      };
    } catch (err) {
      const error = toHttpError(err);
      throw error.status === 401 || error.status === 403
        ? new HttpError(502, 'Upstream service error')
        : error;
    }
  }

  return {
    async get(requested) {
      const scopes = readOnlyScopes(requested);
      const key = [...scopes].sort().join(' ');
      let entry = cache.get(key);
      if (!entry || entry.expiresAt - now() < RENEW_BEFORE_MS) {
        let request = pending.get(key);
        if (!request) {
          request = issue(scopes).finally(() => pending.delete(key));
          pending.set(key, request);
        }
        entry = await request;
        cache.set(key, entry);
      }
      return {
        accessToken: entry.accessToken,
        expiresIn: Math.floor((entry.expiresAt - now()) / 1000),
      };
    },
  };
}
