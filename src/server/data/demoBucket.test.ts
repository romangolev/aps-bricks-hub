import { describe, expect, it, vi } from 'vitest';
import type { ViewState } from '../../shared/viewState.js';
import { type AppTokenSource, createAppTokenSource } from '../auth/appToken.js';
import { encodeId } from '../ids.js';
import { createDemoBucket } from './demoBucket.js';

const NEXT =
  'https://developer.api.autodesk.com/oss/v2/buckets/aps_bricks_demo/objects?startAt=B&limit=100';

const objectId = (key: string) =>
  `urn:adsk.objects:os.object:aps_bricks_demo/${encodeURIComponent(key)}`;

function page(keys: string[], next = '') {
  return {
    items: keys.map((key) => ({
      objectKey: key,
      objectId: objectId(key),
      size: 10,
    })),
    ...(next ? { next } : {}),
  };
}

function setup(
  states: Record<string, ViewState>,
  pages: unknown[] = [page(Object.keys(states))],
  tokens: AppTokenSource = {
    get: vi.fn().mockResolvedValue({ accessToken: 'app', expiresIn: 3600 }),
  },
) {
  const queue = [...pages];
  const fetchImpl = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => queue.shift() ?? page([]),
  }));
  const views = {
    check: vi.fn(async (_token: string, urn: string) => {
      const key = Object.keys(states).find(
        (k) => encodeId(objectId(k)) === urn,
      );
      return key ? (states[key] as ViewState) : 'unknown';
    }),
    clear: vi.fn(),
  };
  const now = { value: 0 };
  const bucket = createDemoBucket(tokens, {
    fetchImpl,
    views,
    now: () => now.value,
  });
  return { bucket, tokens, fetchImpl, now };
}

describe('createDemoBucket', () => {
  it('lists only translated objects, sorted, across bucket pages', async () => {
    const { bucket, fetchImpl } = setup(
      { 'B.rvt': 'ready', 'A.rvt': 'ready', 'C.rvt': 'failed' },
      [page(['B.rvt', 'C.rvt'], NEXT), page(['A.rvt'])],
    );
    const objects = await bucket.objects();
    expect(fetchImpl).toHaveBeenLastCalledWith(NEXT, expect.anything());
    expect(objects.map((o) => o.key)).toEqual(['A.rvt', 'B.rvt']);
    expect(objects[0]?.urn).toBe(encodeId(objectId('A.rvt')));
  });

  it('reads the bucket once per five minutes', async () => {
    const { bucket, fetchImpl, now } = setup({ 'A.rvt': 'ready' }, [
      page(['A.rvt']),
      page(['A.rvt']),
    ]);
    await bucket.objects();
    await bucket.objects();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    now.value = 6 * 60 * 1000;
    await bucket.objects();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('keeps a listing with models still processing or unknown for ten seconds only', async () => {
    for (const unsettled of ['processing', 'unknown'] as const) {
      const states: Record<string, ViewState> = {
        'A.rvt': 'ready',
        'B.rvt': unsettled,
      };
      const { bucket, fetchImpl, now } = setup(states, [
        page(['A.rvt', 'B.rvt']),
        page(['A.rvt', 'B.rvt']),
      ]);
      expect((await bucket.objects()).map((o) => o.key)).toEqual(['A.rvt']);
      states['B.rvt'] = 'ready';
      await bucket.thumbnail(encodeId(objectId('B.rvt')), 200).catch(() => {});
      expect((await bucket.objects()).map((o) => o.key)).toEqual(['A.rvt']);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      now.value += 10_001;
      expect((await bucket.objects()).map((o) => o.key)).toEqual([
        'A.rvt',
        'B.rvt',
      ]);
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    }
  });

  it('scopes the viewer token to data:read on each listed object', async () => {
    const { bucket, tokens } = setup({ 'A.rvt': 'ready', 'B.rvt': 'ready' });
    expect(await bucket.viewerToken()).toEqual({
      accessToken: 'app',
      expiresIn: 3600,
    });
    expect(tokens.get).toHaveBeenLastCalledWith([
      `data:read:${objectId('A.rvt')}`,
      `data:read:${objectId('B.rvt')}`,
    ]);
  });

  it('refuses a viewer token when no model is ready', async () => {
    const { bucket } = setup({ 'A.rvt': 'failed' });
    await expect(bucket.viewerToken()).rejects.toMatchObject({ status: 503 });
  });

  it('refuses thumbnails outside the demo bucket without a token', async () => {
    const { bucket, tokens } = setup({});
    const other = encodeId('urn:adsk.objects:os.object:other-bucket/x.rvt');
    await expect(bucket.thumbnail(other, 200)).rejects.toMatchObject({
      status: 404,
    });
    expect(tokens.get).not.toHaveBeenCalled();
  });

  it('refuses a next page outside the demo bucket listing', async () => {
    for (const next of [
      'https://next.test/page2',
      'http://developer.api.autodesk.com/oss/v2/buckets/aps_bricks_demo/objects',
      'https://developer.api.autodesk.com/oss/v2/buckets/other/objects',
      'https://developer.api.autodesk.com/oss/v2/buckets/aps_bricks_demo',
      'https://user:pw@developer.api.autodesk.com/oss/v2/buckets/aps_bricks_demo/objects',
      'https://developer.api.autodesk.com.evil.test/oss/v2/buckets/aps_bricks_demo/objects',
      '/oss/v2/buckets/aps_bricks_demo/objects',
      42,
    ]) {
      const { bucket, fetchImpl } = setup({ 'A.rvt': 'ready' }, [
        { ...page(['A.rvt']), next },
      ]);
      await expect(bucket.objects(), String(next)).rejects.toMatchObject({
        status: 502,
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

  it('stops following next pages after a bounded number', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => page(['A.rvt'], NEXT),
    }));
    const bucket = createDemoBucket(
      { get: vi.fn().mockResolvedValue({ accessToken: 'app', expiresIn: 1 }) },
      { fetchImpl, views: { check: vi.fn(), clear: vi.fn() } },
    );
    await expect(bucket.objects()).rejects.toMatchObject({ status: 502 });
    expect(fetchImpl).toHaveBeenCalledTimes(50);
  });

  it('drops listed objects whose id is outside the demo bucket', async () => {
    const foreign = {
      items: [
        { objectKey: 'A.rvt', objectId: objectId('A.rvt'), size: 1 },
        {
          objectKey: 'X.rvt',
          objectId: 'urn:adsk.objects:os.object:other/X.rvt',
          size: 1,
        },
        { objectKey: 'Y.rvt', objectId: 'data:write', size: 1 },
      ],
    };
    const { bucket, tokens } = setup({ 'A.rvt': 'ready' }, [foreign]);
    expect((await bucket.objects()).map((o) => o.key)).toEqual(['A.rvt']);
    await bucket.viewerToken();
    expect(tokens.get).toHaveBeenLastCalledWith([
      `data:read:${objectId('A.rvt')}`,
    ]);
  });

  it('serves thumbnails only for listed demo objects', async () => {
    const { bucket } = setup({ 'A.rvt': 'ready', 'B.rvt': 'failed' });
    for (const key of ['B.rvt', 'Z.rvt']) {
      await expect(
        bucket.thumbnail(encodeId(objectId(key)), 200),
      ).rejects.toMatchObject({ status: 404 });
    }
  });

  it('mints demo tokens through the real read-only guard', async () => {
    const client = {
      getTwoLeggedToken: vi.fn(async () => ({
        access_token: 'real-guard',
        expires_in: 3600,
      })),
    };
    const tokens = createAppTokenSource('id', 'secret', client as never);
    const { bucket } = setup(
      { 'A.rvt': 'ready', 'B c.rvt': 'ready' },
      undefined,
      tokens,
    );
    await expect(bucket.viewerToken()).resolves.toMatchObject({
      accessToken: 'real-guard',
    });
    expect(client.getTwoLeggedToken).toHaveBeenCalledWith('id', 'secret', [
      'bucket:read',
      'data:read',
    ]);
    expect(client.getTwoLeggedToken).toHaveBeenLastCalledWith('id', 'secret', [
      `data:read:${objectId('A.rvt')}`,
      `data:read:${objectId('B c.rvt')}`,
    ]);
  });
});
