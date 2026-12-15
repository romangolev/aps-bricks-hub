import { Scopes } from '@aps_sdk/authentication';
import { describe, expect, it, vi } from 'vitest';
import { createAppTokenSource, RefusedScopeError } from './appToken.js';

const READ = new Set(['bucket:read', 'viewables:read', 'data:read']);
const NON_READ = Object.values(Scopes).filter((scope) => !READ.has(scope));
const OBJECT = 'data:read:urn:adsk.objects:os.object:aps_bricks_demo/a.rvt';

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
  it('refuses every SDK scope that is not a read scope', async () => {
    expect(NON_READ).toEqual(
      expect.arrayContaining([
        Scopes.DataWrite,
        Scopes.DataCreate,
        Scopes.BucketCreate,
        Scopes.BucketUpdate,
        Scopes.BucketDelete,
        Scopes.AccountWrite,
        Scopes.UserWrite,
        Scopes.CodeAll,
        Scopes.DataReadUrnOfResource,
      ]),
    );
    const { tokens, client } = source({ value: 0 });
    for (const scope of NON_READ) {
      await expect(tokens.get([Scopes.DataRead, scope])).rejects.toThrow(
        RefusedScopeError,
      );
      await expect(tokens.get([scope])).rejects.toThrow(/read-only/);
    }
    expect(client.getTwoLeggedToken).not.toHaveBeenCalled();
  });

  it('refuses malformed scopes and scope lists before calling Autodesk', async () => {
    const { tokens, client } = source({ value: 0 });
    const sparse = [Scopes.DataRead];
    sparse.length = 2;
    const stateful = {
      toString: () => 'data:read',
      [Symbol.toPrimitive]: () => 'data:write',
    };
    const inputs: unknown[] = [
      [],
      sparse,
      'data:read',
      null,
      undefined,
      { 0: 'data:read', length: 1 },
      [stateful],
      [new String('data:read')],
      [1],
      [Scopes.DataRead, undefined],
      ['data:read data:write'],
      ['data:read:urn:a data:write'],
      [' data:read'],
      ['data:read '],
      ['data:read\t'],
      ['data:read\n'],
      ['DATA:READ'],
      ['data:read:'],
      ['data:read:*'],
      ['data:read:urn:adsk.*'],
      ['data:read:urn:adsk.objects:os.object:b/*'],
      ['data:read:urn:other'],
      ['data:read:urn:adsk.objects:os.object:b/a b.rvt'],
      ['data:read:urn:adsk.objects:os.object:b/a\u0000.rvt'],
      ['data:read:urn:adsk.objects:os.object:b/a\u200b.rvt'],
      ['data:read:urn:adsk.objects:os.object:b/a\u00e9.rvt'],
      ['bucket:read:x'],
    ];
    for (const input of inputs) {
      await expect(tokens.get(input as never)).rejects.toThrow(
        RefusedScopeError,
      );
    }
    expect(client.getTwoLeggedToken).not.toHaveBeenCalled();
  });

  it('never returns a cached token for a refused scope', async () => {
    const { tokens, client } = source({ value: 0 });
    await tokens.get([Scopes.DataRead]);
    const tricky = ['data:read', 'data:write'] as Scopes[];
    await expect(tokens.get(tricky)).rejects.toThrow(RefusedScopeError);
    await expect(tokens.get([Scopes.DataWrite])).rejects.toThrow(
      RefusedScopeError,
    );
    expect(client.getTwoLeggedToken).toHaveBeenCalledTimes(1);
  });

  it('sends Autodesk a copy of the validated scopes, not the caller array', async () => {
    const { tokens, client } = source({ value: 0 });
    const scopes = [OBJECT] as Scopes[];
    await tokens.get(scopes);
    const sent = (client.getTwoLeggedToken.mock.calls[0] as unknown[])[2];
    expect(sent).toEqual([OBJECT]);
    expect(sent).not.toBe(scopes);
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
