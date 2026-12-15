import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../errors.js';
import { rateLimit } from './rateLimit.js';

function app(now: { value: number }, maxKeys?: number) {
  const server = express();
  server.set('trust proxy', true);
  server.get(
    '/',
    rateLimit({ windowMs: 1000, max: 2, maxKeys, now: () => now.value }),
    (_req, res) => {
      res.status(204).end();
    },
  );
  server.use(errorHandler);
  return server;
}

const hit = (server: express.Express, ip: string) =>
  request(server).get('/').set('X-Forwarded-For', ip);

describe('rateLimit', () => {
  it('allows max requests per window per client, then answers 429', async () => {
    const now = { value: 0 };
    const server = app(now);
    expect((await hit(server, '1.1.1.1')).status).toBe(204);
    expect((await hit(server, '1.1.1.1')).status).toBe(204);
    const limited = await hit(server, '1.1.1.1');
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBe('1');
    expect((await hit(server, '2.2.2.2')).status).toBe(204);
    now.value = 1000;
    expect((await hit(server, '1.1.1.1')).status).toBe(204);
  });

  it('keeps its memory bounded', async () => {
    const now = { value: 0 };
    const server = app(now, 2);
    for (const ip of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) {
      expect((await hit(server, ip)).status).toBe(204);
    }
  });
});
