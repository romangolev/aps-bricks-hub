import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AppTokenSource } from './auth/appToken.js';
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
  const appTokens: AppTokenSource = {
    get: vi
      .fn()
      .mockResolvedValue({ accessToken: 'app-token', expiresIn: 3500 }),
  };
  const config = loadConfig({ SESSION_SECRET: 'test-secret' });
  const user = createMockDataService();
  const demo = demoService();
  const app = createApp(config, {
    auth: fakeAuth(),
    data: user,
    appTokens,
    demo,
  });
  return { app, appTokens, demo };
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

  it('gives the viewer an app token limited to viewables:read', async () => {
    const { app, appTokens } = demoApp();
    const agent = request.agent(app);
    await agent.post('/api/auth/demo');
    const token = await agent.get('/api/viewer/token');
    expect(token.body).toEqual({ access_token: 'app-token', expires_in: 3500 });
    expect(appTokens.get).toHaveBeenCalledWith(['viewables:read']);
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
    const url = await agent.get('/api/auth/url');
    const state = new URL(url.body.url).searchParams.get('state');
    await agent.get('/api/auth/callback').query({ code: 'abc', state });
    const session = await agent.get('/api/session');
    expect(session.body).toMatchObject({ name: 'Sam Smith' });
    expect(session.body.demo).toBeUndefined();
  });

  it('is unavailable without app tokens', async () => {
    const config = loadConfig({ SESSION_SECRET: 'test-secret' });
    const app = createApp(config, {
      auth: fakeAuth(),
      data: createMockDataService(),
    });
    expect((await request(app).post('/api/auth/demo')).status).toBe(404);
  });
});
