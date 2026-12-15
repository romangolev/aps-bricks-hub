import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config.js';
import { createApsAuth, grantedScopes, userIdOf } from './apsAuth.js';

function jwt(scope: unknown, id = 'a'): string {
  const part = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'RS256' })}.${part({ scope, jti: id })}.sig`;
}

const A = jwt(['data:read', 'viewables:read'], 'a');
const A2 = jwt(['data:read', 'viewables:read'], 'a2');

const config = loadConfig({
  SESSION_SECRET: 's',
  APS_CLIENT_ID: 'cid',
  APS_CLIENT_SECRET: 'csecret',
  APS_CALLBACK_URL: 'http://localhost:3000/api/auth/callback',
});

function fakeClient() {
  return {
    authorize: vi
      .fn()
      .mockReturnValue(
        'https://developer.api.autodesk.com/authentication/v2/authorize?x=1',
      ),
    getThreeLeggedToken: vi.fn().mockResolvedValue({
      access_token: A,
      refresh_token: 'r',
      expires_in: 3599,
    }),
    refreshToken: vi.fn().mockResolvedValue({
      access_token: A2,
      refresh_token: 'r2',
      expires_in: 3599,
    }),
    revoke: vi.fn().mockResolvedValue({}),
    getUserInfo: vi.fn().mockResolvedValue({
      name: 'Sam Smith',
      picture: 'https://img/x.png',
    }),
  };
}

describe('createApsAuth', () => {
  it('builds the authorize url with state and scopes', () => {
    const client = fakeClient();
    const auth = createApsAuth(config, client as never);
    auth.authorizeUrl('st');
    expect(client.authorize).toHaveBeenCalledWith(
      'cid',
      'code',
      config.aps.callbackUrl,
      ['data:read', 'viewables:read'],
      { state: 'st' },
    );
  });

  it('exchanges codes and refreshes tokens', async () => {
    const client = fakeClient();
    const auth = createApsAuth(config, client as never);
    await expect(auth.exchangeCode('c')).resolves.toEqual({
      accessToken: A,
      refreshToken: 'r',
      expiresIn: 3599,
    });
    expect(client.getThreeLeggedToken).toHaveBeenCalledWith(
      'cid',
      'c',
      config.aps.callbackUrl,
      { clientSecret: 'csecret' },
    );
    await expect(auth.refresh('r')).resolves.toMatchObject({
      accessToken: A2,
    });
  });

  it('reads granted scopes from the access token claims', () => {
    expect(grantedScopes(jwt(['data:read']))).toEqual(['data:read']);
    expect(grantedScopes(jwt('data:read viewables:read'))).toEqual([
      'data:read',
      'viewables:read',
    ]);
    for (const token of [
      'opaque',
      'a.!!!.b',
      jwt(undefined),
      jwt([1]),
      `x.${Buffer.from('[]').toString('base64url')}.y`,
    ]) {
      expect(grantedScopes(token)).toBeNull();
    }
  });

  it('refuses a user token granted anything beyond read scopes', async () => {
    for (const scope of [
      ['data:read', 'data:write'],
      ['data:read', 'viewables:read', 'bucket:create'],
      'data:read data:create',
      ['data:read', 'account:write'],
      ['data:read:urn:adsk.objects:os.object:b/x'],
      [],
      undefined,
    ]) {
      const client = fakeClient();
      client.getThreeLeggedToken.mockResolvedValue({
        access_token: jwt(scope),
        refresh_token: 'r',
        expires_in: 3599,
      });
      client.refreshToken.mockResolvedValue({
        access_token: jwt(scope),
        refresh_token: 'r2',
        expires_in: 3599,
      });
      const auth = createApsAuth(config, client as never);
      await expect(auth.exchangeCode('c')).rejects.toMatchObject({
        status: 401,
        message: 'Token scopes are not read-only',
      });
      await expect(auth.refresh('r')).rejects.toMatchObject({ status: 401 });
    }
    const client = fakeClient();
    client.getThreeLeggedToken.mockResolvedValue({
      access_token: 'opaque',
      refresh_token: 'r',
      expires_in: 3599,
    });
    await expect(
      createApsAuth(config, client as never).exchangeCode('c'),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('revokes the refresh token with the client credentials', async () => {
    const client = fakeClient();
    const auth = createApsAuth(config, client as never);
    await auth.revoke('r');
    expect(client.revoke).toHaveBeenCalledWith('r', 'cid', 'refresh_token', {
      clientSecret: 'csecret',
      options: { timeout: 3000 },
    });
  });

  it('maps user info, defaulting the picture to null', async () => {
    const client = fakeClient();
    const auth = createApsAuth(config, client as never);
    await expect(auth.getUser('a')).resolves.toEqual({
      name: 'Sam Smith',
      picture: 'https://img/x.png',
    });
    client.getUserInfo.mockResolvedValue({
      given_name: 'Ann',
      family_name: 'Lee',
    });
    await expect(auth.getUser('a')).resolves.toEqual({
      name: 'Ann Lee',
      picture: null,
    });
  });

  it('adds a stable hashed id from the Autodesk subject', async () => {
    const client = fakeClient();
    client.getUserInfo.mockResolvedValue({ sub: 'ABC123', name: 'Sam' });
    const auth = createApsAuth(config, client as never);
    const user = await auth.getUser('a');
    expect(user.id).toBe(userIdOf('ABC123'));
    expect(user.id).not.toContain('ABC123');
    expect(userIdOf('ABC123')).toBe(userIdOf('ABC123'));
    expect(userIdOf('ABC124')).not.toBe(userIdOf('ABC123'));
    expect(userIdOf('subject-1')).toBe('IX-EZw32eXaNJrSeG1zboiSRG7UODk_8');
  });

  it('turns SDK failures into http errors', async () => {
    const client = fakeClient();
    client.getThreeLeggedToken.mockRejectedValue(
      Object.assign(new Error('x'), { httpStatusCode: () => 400 }),
    );
    const auth = createApsAuth(config, client as never);
    await expect(auth.exchangeCode('c')).rejects.toMatchObject({ status: 502 });
  });

  it('maps refresh rejections to 401, passes 429 through and other failures to 502', async () => {
    for (const [code, expected] of [
      [400, 401],
      [401, 401],
      [403, 401],
      [429, 429],
      [500, 502],
    ] as const) {
      const client = fakeClient();
      client.refreshToken.mockRejectedValue(
        Object.assign(new Error('x'), { httpStatusCode: () => code }),
      );
      const auth = createApsAuth(config, client as never);
      await expect(auth.refresh('r')).rejects.toMatchObject({
        status: expected,
      });
    }
  });
});
