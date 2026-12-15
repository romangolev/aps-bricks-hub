import type { Request, RequestHandler } from 'express';
import { RateLimited } from '../errors.js';

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  maxKeys?: number;
  now?: () => number;
  skip?: (req: Request) => boolean;
}

export function rateLimit(options: RateLimitOptions): RequestHandler {
  const { windowMs, max, maxKeys = 10_000, now = Date.now, skip } = options;
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, _res, next) => {
    if (skip?.(req)) {
      next();
      return;
    }
    const time = now();
    const key = req.ip ?? '';
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= time) {
      if (hits.size >= maxKeys) {
        for (const [stale, value] of hits) {
          if (value.resetAt <= time) hits.delete(stale);
        }
        if (hits.size >= maxKeys) hits.clear();
      }
      entry = { count: 0, resetAt: time + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      throw new RateLimited(Math.ceil((entry.resetAt - time) / 1000));
    }
    next();
  };
}
