import { Scopes } from '@aps_sdk/authentication';
import { describe, expect, it, vi } from 'vitest';
import { createAppTokenSource } from './appToken.js';

function source(now: { value: number }) {
  let issued = 0;
  const client = {
    getTwoLeggedToken: vi.fn(async () => {
      issued += 1;
      return { access_token: `token-${issued}`, expires_in: 3600 };
    }),
  };
  const tokens = createAppTokenSource(
    'id',
    'secret',
    client as never,
    () => now.value,
  );
  return { tokens, client };
}

describe('createAppTokenSource', () => {
  it('refuses any scope that could write, create or delete', async () => {
    const { tokens, client } = source({ value: 0 });
    for (const scope of [
      Scopes.DataWrite,
      Scopes.DataCreate,
      Scopes.BucketCreate,
      Scopes.BucketDelete,
      'data:read:urn:a data:write',
    ]) {
      await expect(
        tokens.get([Scopes.DataRead, scope as Scopes]),
      ).rejects.toThrow(/read-only/);
    }
    expect(client.getTwoLeggedToken).not.toHaveBeenCalled();
  });

  it('issues read scopes, including one scoped to an object', async () => {
    const { tokens } = source({ value: 0 });
    const scopes = [
      Scopes.BucketRead,
      Scopes.DataRead,
      Scopes.ViewablesRead,
      'data:read:urn:adsk.objects:os.object:aps_bricks_demo/a%20b.rvt',
    ] as Scopes[];
    await expect(tokens.get(scopes)).resolves.toMatchObject({
      accessToken: 'token-1',
    });
  });

  it('reuses a token until five minutes before it expires', async () => {
    const now = { value: 0 };
    const { tokens, client } = source(now);
    expect((await tokens.get([Scopes.ViewablesRead])).accessToken).toBe(
      'token-1',
    );
    now.value = 50 * 60 * 1000;
    const reused = await tokens.get([Scopes.ViewablesRead]);
    expect(reused).toEqual({ accessToken: 'token-1', expiresIn: 600 });
    now.value = 56 * 60 * 1000;
    expect((await tokens.get([Scopes.ViewablesRead])).accessToken).toBe(
      'token-2',
    );
    expect(client.getTwoLeggedToken).toHaveBeenCalledTimes(2);
  });

  it('keeps one token per scope set and shares a request in flight', async () => {
    const { tokens, client } = source({ value: 0 });
    const [a, b] = await Promise.all([
      tokens.get([Scopes.DataRead, Scopes.BucketRead]),
      tokens.get([Scopes.BucketRead, Scopes.DataRead]),
    ]);
    expect(a.accessToken).toBe(b.accessToken);
    const viewer = await tokens.get([Scopes.ViewablesRead]);
    expect(viewer.accessToken).not.toBe(a.accessToken);
    expect(client.getTwoLeggedToken).toHaveBeenCalledTimes(2);
    expect(client.getTwoLeggedToken).toHaveBeenLastCalledWith('id', 'secret', [
      'viewables:read',
    ]);
  });

  it('reports a refused app token as an upstream error, not an expired session', async () => {
    for (const status of [401, 403]) {
      const client = {
        getTwoLeggedToken: vi.fn().mockRejectedValue({
          httpStatusCode: () => status,
        }),
      };
      const tokens = createAppTokenSource('id', 'secret', client as never);
      await expect(tokens.get([Scopes.DataRead])).rejects.toMatchObject({
        status: 502,
      });
    }
  });

  it('keeps a rate limit as 429', async () => {
    const client = {
      getTwoLeggedToken: vi
        .fn()
        .mockRejectedValue({ httpStatusCode: () => 429 }),
    };
    const tokens = createAppTokenSource('id', 'secret', client as never);
    await expect(tokens.get([Scopes.DataRead])).rejects.toMatchObject({
      status: 429,
    });
  });
});
