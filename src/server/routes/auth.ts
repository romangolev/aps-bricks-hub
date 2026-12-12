import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import type { SessionUser, ViewerToken } from '../../shared/types.js';
import {
  clearAuth,
  getAccessToken,
  MAX_COOKIE_BYTES,
  readUser,
  type SessionCodec,
  sessionCookieBytes,
  sessionExpiresAt,
  storeTokens,
  storeUser,
} from '../auth/sessionTokens.js';
import type { ApsAuth } from '../auth/types.js';
import type { ServerConfig } from '../config.js';
import type { Demo } from '../data/demoDataService.js';
import { HttpError } from '../errors.js';
import {
  MOCK_APP_CLIENT_ID,
  MOCK_USER,
  MOCK_VIEWER_TOKEN,
} from '../mock/index.js';
import { clearOnRejection, isDemoSession, sessionOf } from './session.js';

function statesMatch(expected: unknown, received: unknown): boolean {
  if (typeof expected !== 'string' || typeof received !== 'string') {
    return false;
  }
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

function firstString(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

export function authRouter(
  config: ServerConfig,
  auth: ApsAuth,
  codec: SessionCodec,
  demo: Demo | null = null,
): Router {
  const router = Router();
  const home = `${config.clientOrigin}/`;
  const authErrorUrl = (code: string) => `${home}?auth_error=${code}`;

  router.post('/auth/*path', (req, _res, next) => {
    if (req.get('Sec-Fetch-Site') === 'cross-site') {
      throw new HttpError(403, 'Forbidden');
    }
    next();
  });

  router.use(['/session', '/viewer/token'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/session', (req, res) => {
    if (config.mock) {
      res.json({
        ...MOCK_USER,
        appClientId: MOCK_APP_CLIENT_ID,
      } satisfies SessionUser);
      return;
    }
    const session = sessionOf(req);
    if (demo && isDemoSession(req)) {
      res.json({
        name: '',
        picture: null,
        demo: true,
        appClientId: config.aps.clientId,
      } satisfies SessionUser);
      return;
    }
    const user = readUser(session);
    const expiresAt = sessionExpiresAt(session, codec);
    if (!user || expiresAt === null) {
      throw new HttpError(401, 'Not signed in');
    }
    res.json({
      ...user,
      appClientId: config.aps.clientId,
      expiresAt,
      expiresInMs: Math.max(0, expiresAt - Date.now()),
    } satisfies SessionUser);
  });

  router.get('/auth/url', (req, res) => {
    if (config.mock) {
      res.json({ url: '/' });
      return;
    }
    const state = randomBytes(24).toString('base64url');
    sessionOf(req).oauthState = state;
    res.json({ url: auth.authorizeUrl(state) });
  });

  router.post('/auth/demo', (req, res) => {
    if (!demo) {
      throw new HttpError(404, 'Not found');
    }
    const session = sessionOf(req);
    if (readUser(session) || session.aps) {
      throw new HttpError(409, 'Already signed in');
    }
    session.demo = true;
    res.status(204).end();
  });

  router.get('/auth/callback', async (req, res) => {
    if (config.mock) {
      res.redirect(home);
      return;
    }
    const session = sessionOf(req);
    const expected = session.oauthState;
    delete session.oauthState;
    if (!statesMatch(expected, req.query.state)) {
      res.redirect(authErrorUrl('invalid_state'));
      return;
    }
    if (firstString(req.query.error)) {
      res.redirect(authErrorUrl('access_denied'));
      return;
    }
    const code = firstString(req.query.code);
    if (!code) {
      res.redirect(authErrorUrl('missing_code'));
      return;
    }
    try {
      const tokens = await auth.exchangeCode(code);
      const user = await auth.getUser(tokens.accessToken);
      storeTokens(session, tokens, codec);
      storeUser(session, user);
      delete session.demo;
      if (sessionCookieBytes(session) > MAX_COOKIE_BYTES) {
        throw new Error('session too large');
      }
    } catch (error) {
      const label = error instanceof Error ? error.message : typeof error;
      console.error(`sign-in failed: ${label}`);
      clearAuth(session);
      res.redirect(authErrorUrl('upstream_error'));
      return;
    }
    res.redirect(home);
  });

  router.post('/auth/signout', async (req, res) => {
    if (!config.mock && req.session) {
      const session = sessionOf(req);
      const refreshToken = codec.open(session.aps)?.refreshToken;
      clearAuth(session);
      if (refreshToken) {
        try {
          await auth.revoke(refreshToken);
        } catch {
          console.error('token revoke failed on sign-out');
        }
      }
    }
    req.session = null;
    res.status(204).end();
  });

  router.get('/viewer/token', async (req, res) => {
    if (config.mock) {
      res.json(MOCK_VIEWER_TOKEN satisfies ViewerToken);
      return;
    }
    if (demo && isDemoSession(req)) {
      const token = await demo.viewerToken();
      res.json({
        access_token: token.accessToken,
        expires_in: token.expiresIn,
      } satisfies ViewerToken);
      return;
    }
    const token = await getAccessToken(
      sessionOf(req),
      auth,
      codec,
      Date.now(),
      clearOnRejection(req),
    );
    const body: ViewerToken = {
      access_token: token.accessToken,
      expires_in: token.expiresIn,
    };
    res.json(body);
  });

  return router;
}
