import { AuthenticationClient } from '@aps_sdk/authentication';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApsAuth } from './auth/types.js';
import { loadConfig } from './config.js';
import type { DataService } from './data/types.js';
import { createApp } from './index.js';
import { createMockDataService } from './mock/index.js';

function fakeAuth(): ApsAuth {
  return {
    authorizeUrl: (state) => `https://aps.test/authorize?state=${state}`,
    exchangeCode: vi.fn().mockResolvedValue({
      accessToken: 'user-access',
      refreshToken: 'user-refresh',
      expiresIn: 3600,
    }),
    refresh: vi.fn(),
    getUser: vi.fn().mockResolvedValue({ name: 'Sam Smith', picture: null }),
    revoke: vi.fn().mockResolvedValue(undefined),
  };
}

function demoService(): DataService {
  return {
    ...createMockDataService(),
    listHubs: vi.fn().mockResolvedValue([
      {
        id: 'ZGVtby1odWI',
        kind: 'hub',
        name: 'Demo',
        hasChildren: true,
        viewable: false,
      },
    ]),
  };
}

function demoApp() {
  const viewerToken = vi
    .fn()
    .mockResolvedValue({ accessToken: 'app-token', expiresIn: 3500 });
  const config = loadConfig({ SESSION_SECRET: 'test-secret' });
  const auth = fakeAuth();
  const demo = demoService();
  const app = createApp(config, {
    auth,
    data: createMockDataService(),
    demo: { data: demo, viewerToken },
  });
  return { app, auth, demo, viewerToken };
}

async function signIn(agent: ReturnType<typeof request.agent>) {
  const url = await agent.get('/api/auth/url');
  const state = new URL(url.body.url).searchParams.get('state');
  await agent.get('/api/auth/callback').query({ code: 'abc', state });
}

describe('demo session', () => {
  it('starts without Autodesk sign-in and reports a demo session', async () => {
    const agent = request.agent(demoApp().app);
    expect((await agent.get('/api/session')).status).toBe(401);
    expect((await agent.post('/api/auth/demo')).status).toBe(204);
    const session = await agent.get('/api/session');
    expect(session.status).toBe(200);
    expect(session.body).toMatchObject({ demo: true, picture: null });
  });

  it('serves the tree from the demo service', async () => {
    const { app, demo } = demoApp();
    const agent = request.agent(app);
    await agent.post('/api/auth/demo');
    const hubs = await agent.get('/api/hubs');
    expect(hubs.status).toBe(200);
    expect(hubs.body).toEqual([expect.objectContaining({ name: 'Demo' })]);
    expect(demo.listHubs).toHaveBeenCalled();
  });

  it('gives the viewer the demo viewer token', async () => {
    const { app, viewerToken } = demoApp();
    const agent = request.agent(app);
    await agent.post('/api/auth/demo');
    const token = await agent.get('/api/viewer/token');
    expect(token.body).toEqual({ access_token: 'app-token', expires_in: 3500 });
    expect(viewerToken).toHaveBeenCalled();
  });

  it('ends on sign-out', async () => {
    const agent = request.agent(demoApp().app);
    await agent.post('/api/auth/demo');
    expect((await agent.post('/api/auth/signout')).status).toBe(204);
    expect((await agent.get('/api/session')).status).toBe(401);
    expect((await agent.get('/api/viewer/token')).status).toBe(401);
  });

  it('is replaced by a real sign-in', async () => {
    const agent = request.agent(demoApp().app);
    await agent.post('/api/auth/demo');
    await signIn(agent);
    const session = await agent.get('/api/session');
    expect(session.body).toMatchObject({ name: 'Sam Smith' });
    expect(session.body.demo).toBeUndefined();
  });

  it('does not replace a signed-in session', async () => {
    const { app, auth } = demoApp();
    const agent = request.agent(app);
    await signIn(agent);
    expect((await agent.post('/api/auth/demo')).status).toBe(409);
    const session = await agent.get('/api/session');
    expect(session.body).toMatchObject({ name: 'Sam Smith' });
    expect(session.body.demo).toBeUndefined();
    expect(auth.revoke).not.toHaveBeenCalled();
  });

  it('refuses cross-site auth posts', async () => {
    const agent = request.agent(demoApp().app);
    await signIn(agent);
    for (const path of ['/api/auth/demo', '/api/auth/signout']) {
      const res = await agent.post(path).set('Sec-Fetch-Site', 'cross-site');
      expect(res.status).toBe(403);
    }
    expect((await agent.get('/api/session')).body).toMatchObject({
      name: 'Sam Smith',
    });
    const sameOrigin = await agent
      .post('/api/auth/signout')
      .set('Sec-Fetch-Site', 'same-origin');
    expect(sameOrigin.status).toBe(204);
  });

  it('refuses auth posts from another origin or referer', async () => {
    const agent = request.agent(demoApp().app);
    await signIn(agent);
    for (const [header, value] of [
      ['Origin', 'https://evil.test'],
      ['Origin', 'null'],
      ['Referer', 'https://evil.test/page'],
      ['Referer', 'not a url'],
    ] as const) {
      const res = await agent.post('/api/auth/signout').set(header, value);
      expect(res.status, `${header}: ${value}`).toBe(403);
    }
    expect((await agent.get('/api/session')).body).toMatchObject({
      name: 'Sam Smith',
    });
    const same = await agent
      .post('/api/auth/signout')
      .set('Host', 'app.test')
      .set('Origin', 'http://app.test')
      .set('Referer', 'http://app.test/x');
    expect(same.status).toBe(204);
  });

  it('accepts auth posts from CLIENT_ORIGIN', async () => {
    const config = loadConfig({
      SESSION_SECRET: 'test-secret',
      CLIENT_ORIGIN: 'http://localhost:5173',
    });
    const app = createApp(config, {
      auth: fakeAuth(),
      data: createMockDataService(),
      demo: { data: demoService(), viewerToken: vi.fn() },
    });
    const res = await request(app)
      .post('/api/auth/demo')
      .set('Origin', 'http://localhost:5173');
    expect(res.status).toBe(204);
  });

  it('rate-limits demo starts per client', async () => {
    const { app } = demoApp();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      statuses.push((await request(app).post('/api/auth/demo')).status);
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(204));
    const limited = await request(app).post('/api/auth/demo');
    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(statuses[10]).toBe(429);
  });

  it('rate-limits demo thumbnails but not signed-in ones', async () => {
    const { app, demo } = demoApp();
    demo.versionThumbnail = vi.fn().mockResolvedValue(null);
    const urn = Buffer.from(
      'urn:adsk.objects:os.object:aps_bricks_demo/A.rvt',
    ).toString('base64url');
    const demoAgent = request.agent(app);
    await demoAgent.post('/api/auth/demo');
    const statuses: number[] = [];
    for (let i = 0; i < 121; i += 1) {
      statuses.push((await demoAgent.get(`/api/thumbnails/${urn}`)).status);
    }
    expect(statuses.filter((s) => s === 404)).toHaveLength(120);
    expect(statuses[120]).toBe(429);
    const user = request.agent(app);
    await signIn(user);
    expect((await user.get(`/api/thumbnails/${urn}`)).status).not.toBe(429);
  });

  it('is unavailable without a demo', async () => {
    const config = loadConfig({ SESSION_SECRET: 'test-secret' });
    const app = createApp(config, {
      auth: fakeAuth(),
      data: createMockDataService(),
    });
    expect((await request(app).post('/api/auth/demo')).status).toBe(404);
  });
});

describe('demo with the production wiring', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('mints only read scopes through the real app token source', async () => {
    const objectId = 'urn:adsk.objects:os.object:aps_bricks_demo/A.rvt';
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () =>
        url.includes('/oss/v2/buckets/')
          ? { items: [{ objectKey: 'A.rvt', objectId, size: 1 }] }
          : {
              status: 'success',
              derivatives: [{ outputType: 'svf2', status: 'success' }],
            },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const twoLegged = vi
      .spyOn(AuthenticationClient.prototype, 'getTwoLeggedToken')
      .mockResolvedValue({ access_token: 'app', expires_in: 3600 } as never);
    const app = createApp(
      loadConfig({
        SESSION_SECRET: 'test-secret',
        APS_CLIENT_ID: 'cid',
        APS_CLIENT_SECRET: 'csecret',
      }),
    );
    const agent = request.agent(app);
    expect((await agent.post('/api/auth/demo')).status).toBe(204);
    const token = await agent.get('/api/viewer/token');
    expect(token.body).toMatchObject({ access_token: 'app' });
    expect(twoLegged.mock.calls.map((call) => call[2])).toEqual([
      ['bucket:read', 'data:read'],
      [`data:read:${objectId}`],
    ]);
    for (const [url] of fetchMock.mock.calls) {
      expect(url).not.toMatch(/\/job|\/oss\/v2\/buckets\/?$/);
    }
  });
});
