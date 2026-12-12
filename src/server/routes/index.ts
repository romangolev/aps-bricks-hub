import { Router } from 'express';
import { createSessionCodec } from '../auth/sessionTokens.js';
import type { ApsAuth } from '../auth/types.js';
import type { ServerConfig } from '../config.js';
import type { Demo } from '../data/demoDataService.js';
import type { DataService } from '../data/types.js';
import { HttpError } from '../errors.js';
import { sessionAccess } from './access.js';
import { authRouter } from './auth.js';
import { cspRouter } from './csp.js';
import { dataRouter } from './data.js';
import { healthRouter } from './health.js';

export interface AppDeps {
  auth: ApsAuth;
  data: DataService;
  demo?: Demo | null;
}

export function apiRouter(config: ServerConfig, deps: AppDeps): Router {
  const router = Router();
  const codec = createSessionCodec(config.sessionSecret);
  router.use(healthRouter(config));
  router.use(cspRouter());
  const access = sessionAccess(
    config,
    deps.auth,
    codec,
    deps.data,
    deps.demo ?? null,
  );
  router.use(authRouter(config, deps.auth, codec, access, Boolean(deps.demo)));
  router.use(dataRouter(access));
  router.use(() => {
    throw new HttpError(404, 'Not found');
  });
  return router;
}
