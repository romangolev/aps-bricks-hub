import { Router } from 'express';
import type { AppTokenSource } from '../auth/appToken.js';
import { createSessionCodec } from '../auth/sessionTokens.js';
import type { ApsAuth } from '../auth/types.js';
import type { ServerConfig } from '../config.js';
import type { DataService } from '../data/types.js';
import { HttpError } from '../errors.js';
import { authRouter } from './auth.js';
import { cspRouter } from './csp.js';
import { dataRouter } from './data.js';
import { healthRouter } from './health.js';

export interface AppDeps {
  auth: ApsAuth;
  data: DataService;
  appTokens?: AppTokenSource | null;
  demo?: DataService | null;
}

export function apiRouter(config: ServerConfig, deps: AppDeps): Router {
  const router = Router();
  const codec = createSessionCodec(config.sessionSecret);
  router.use(healthRouter(config));
  router.use(cspRouter());
  router.use(authRouter(config, deps.auth, codec, deps.appTokens ?? null));
  router.use(
    dataRouter(config, deps.auth, deps.data, codec, deps.demo ?? null),
  );
  router.use(() => {
    throw new HttpError(404, 'Not found');
  });
  return router;
}
