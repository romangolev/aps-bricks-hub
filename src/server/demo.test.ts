import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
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

  it('is unavailable without a demo', async () => {
    const config = loadConfig({ SESSION_SECRET: 'test-secret' });
    const app = createApp(config, {
      auth: fakeAuth(),
      data: createMockDataService(),
    });
    expect((await request(app).post('/api/auth/demo')).status).toBe(404);
  });
});
