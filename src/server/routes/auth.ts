import { randomBytes, timingSafeEqual } from 'node:crypto';
import { type Request, Router } from 'express';
import {
  clearAuth,
  MAX_COOKIE_BYTES,
  readUser,
  type SessionCodec,
  sessionCookieBytes,
  storeTokens,
  storeUser,
} from '../auth/sessionTokens.js';
import type { ApsAuth } from '../auth/types.js';
import type { ServerConfig } from '../config.js';
import { HttpError } from '../errors.js';
import type { AccessFor } from './access.js';
import { rateLimit } from './rateLimit.js';
import { sessionOf } from './session.js';

const DEMO_STARTS_PER_MINUTE = 10;

function statesMatch(expected: unknown, received: unknown): boolean {
  if (typeof expected !== 'string' || typeof received !== 'string') {
    return false;
  }
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

function fromAppOrigin(req: Request, clientOrigin: string): boolean {
  const allowed = new Set([`${req.protocol}://${req.get('host')}`]);
  if (clientOrigin) allowed.add(clientOrigin);
  const origin = req.get('Origin');
  if (origin !== undefined) return allowed.has(origin);
  const referer = req.get('Referer');
  if (referer === undefined) return true;
  return URL.canParse(referer) && allowed.has(new URL(referer).origin);
}

function firstString(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

export function authRouter(
  config: ServerConfig,
  auth: ApsAuth,
  codec: SessionCodec,
  access: AccessFor,
  demoAvailable: boolean,
): Router {
  const router = Router();
  const home = `${config.clientOrigin}/`;
  const authErrorUrl = (code: string) => `${home}?auth_error=${code}`;

  router.post('/auth/*path', (req, _res, next) => {
    if (
      req.get('Sec-Fetch-Site') === 'cross-site' ||
      !fromAppOrigin(req, config.clientOrigin)
    ) {
      console.error(`auth post refused: ${req.path}`);
      throw new HttpError(403, 'Forbidden');
    }
    next();
  });

  router.use(['/session', '/viewer/token'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/session', (req, res) => {
    res.json(access(req).user());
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

  router.post(
    '/auth/demo',
    rateLimit({ windowMs: 60_000, max: DEMO_STARTS_PER_MINUTE }),
  );

  router.post('/auth/demo', (req, res) => {
    if (!demoAvailable) {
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
    res.json(await access(req).viewerToken());
  });

  return router;
}
