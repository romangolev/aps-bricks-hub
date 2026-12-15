import { type RequestHandler, Router } from 'express';
import type { ThumbnailSize } from '../data/thumbnails.js';
import type { DataService } from '../data/types.js';
import { HttpError } from '../errors.js';
import { decodeId, decodeUrn } from '../ids.js';
import { type AccessFor, isDemoSession } from './access.js';
import { rateLimit } from './rateLimit.js';

const THUMBNAIL_SIZES = new Set([100, 200, 400]);
const DEMO_THUMBNAILS_PER_MINUTE = 120;

export function dataRouter(access: AccessFor): Router {
  const router = Router();

  function route<T>(
    path: string,
    load: (
      data: DataService,
      token: string,
      params: Record<string, string>,
    ) => Promise<T>,
    paramNames: string[],
  ): void {
    const handler: RequestHandler = async (req, res) => {
      const params: Record<string, string> = {};
      for (const name of paramNames) {
        params[name] = decodeId(String(req.params[name]));
      }
      const { service, token } = await access(req).data();
      res.json(await load(service, token, params));
    };
    router.get(path, handler);
  }

  route('/hubs', (data, token) => data.listHubs(token), []);
  route(
    '/hubs/:hubId/projects',
    (data, token, p) => data.listProjects(token, p.hubId as string),
    ['hubId'],
  );
  route(
    '/hubs/:hubId/projects/:projectId/folders',
    (data, token, p) =>
      data.listTopFolders(token, p.hubId as string, p.projectId as string),
    ['hubId', 'projectId'],
  );
  route(
    '/projects/:projectId/folders/:folderId/contents',
    (data, token, p) =>
      data.listFolderContents(
        token,
        p.projectId as string,
        p.folderId as string,
      ),
    ['projectId', 'folderId'],
  );
  route(
    '/projects/:projectId/items/:itemId/versions',
    (data, token, p) =>
      data.listItemVersions(token, p.projectId as string, p.itemId as string),
    ['projectId', 'itemId'],
  );

  route(
    '/projects/:projectId/items/:itemId/versions/:versionId/view-state',
    (data, token, p) =>
      data.versionViewState(
        token,
        p.projectId as string,
        p.itemId as string,
        p.versionId as string,
      ),
    ['projectId', 'itemId', 'versionId'],
  );

  const demoThumbnailLimit = rateLimit({
    windowMs: 60_000,
    max: DEMO_THUMBNAILS_PER_MINUTE,
    skip: (req) => !isDemoSession(req),
  });

  router.get('/thumbnails/:urn', demoThumbnailLimit, async (req, res) => {
    const urn = String(req.params.urn);
    decodeUrn(urn);
    const size = req.query.size === undefined ? 200 : Number(req.query.size);
    if (!THUMBNAIL_SIZES.has(size)) {
      throw new HttpError(400, 'Invalid size');
    }
    const { service, token } = await access(req).data();
    const closed = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) closed.abort();
    });
    const thumb = await service.versionThumbnail(
      token,
      urn,
      size as ThumbnailSize,
      closed.signal,
    );
    if (!thumb) {
      res.status(404).json({ error: 'No thumbnail' });
      return;
    }
    res
      .set('Cache-Control', 'private, max-age=3600')
      .set('X-Content-Type-Options', 'nosniff')
      .type(thumb.contentType)
      .send(thumb.body);
  });

  return router;
}
