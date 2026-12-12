import type { Request } from 'express';
import type { SessionUser, ViewerToken } from '../../shared/types.js';
import {
  getAccessToken,
  readUser,
  type SessionCodec,
  sessionExpiresAt,
} from '../auth/sessionTokens.js';
import type { ApsAuth } from '../auth/types.js';
import type { ServerConfig } from '../config.js';
import type { Demo } from '../data/demoDataService.js';
import type { DataService } from '../data/types.js';
import { HttpError } from '../errors.js';
import {
  MOCK_APP_CLIENT_ID,
  MOCK_USER,
  MOCK_VIEWER_TOKEN,
} from '../mock/index.js';
import { clearOnRejection, sessionOf } from './session.js';

const MOCK_TOKEN = 'mock-token';

export interface SessionAccess {
  user(): SessionUser;
  viewerToken(): Promise<ViewerToken>;
  data(): Promise<{ service: DataService; token: string }>;
}

export type AccessFor = (req: Request) => SessionAccess;

export function isDemoSession(req: Request): boolean {
  return (req.session as { demo?: unknown } | null | undefined)?.demo === true;
}

export function sessionAccess(
  config: ServerConfig,
  auth: ApsAuth,
  codec: SessionCodec,
  data: DataService,
  demo: Demo | null,
): AccessFor {
  const mock: SessionAccess = {
    user: () => ({ ...MOCK_USER, appClientId: MOCK_APP_CLIENT_ID }),
    viewerToken: async () => MOCK_VIEWER_TOKEN,
    data: async () => ({ service: data, token: MOCK_TOKEN }),
  };

  function demoAccess(active: Demo): SessionAccess {
    return {
      user: () => ({
        name: '',
        picture: null,
        demo: true,
        appClientId: config.aps.clientId,
      }),
      viewerToken: async () => {
        const token = await active.viewerToken();
        return { access_token: token.accessToken, expires_in: token.expiresIn };
      },
      data: async () => ({ service: active.data, token: '' }),
    };
  }

  function userAccess(req: Request): SessionAccess {
    const accessToken = () =>
      getAccessToken(
        sessionOf(req),
        auth,
        codec,
        Date.now(),
        clearOnRejection(req),
      );
    return {
      user: () => {
        const session = sessionOf(req);
        const user = readUser(session);
        const expiresAt = sessionExpiresAt(session, codec);
        if (!user || expiresAt === null) {
          throw new HttpError(401, 'Not signed in');
        }
        return {
          ...user,
          appClientId: config.aps.clientId,
          expiresAt,
          expiresInMs: Math.max(0, expiresAt - Date.now()),
        };
      },
      viewerToken: async () => {
        const token = await accessToken();
        return { access_token: token.accessToken, expires_in: token.expiresIn };
      },
      data: async () => ({
        service: data,
        token: (await accessToken()).accessToken,
      }),
    };
  }

  return (req) => {
    if (config.mock) return mock;
    if (demo && isDemoSession(req)) return demoAccess(demo);
    return userAccess(req);
  };
}
