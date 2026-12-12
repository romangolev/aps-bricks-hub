import { describe, expect, it, vi } from 'vitest';
import type { ViewState } from '../../shared/viewState.js';
import type { AppTokenSource } from '../auth/appToken.js';
import { encodeId } from '../ids.js';
import { createDemoBucket } from './demoBucket.js';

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
  pages = [page(Object.keys(states))],
) {
  const tokens: AppTokenSource = {
    get: vi.fn().mockResolvedValue({ accessToken: 'app', expiresIn: 3600 }),
  };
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
    const { bucket } = setup(
      { 'B.rvt': 'ready', 'A.rvt': 'ready', 'C.rvt': 'failed' },
      [page(['B.rvt', 'C.rvt'], 'https://next.test/page2'), page(['A.rvt'])],
    );
    const objects = await bucket.objects();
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

  it('does not cache a listing with models still processing or unknown', async () => {
    for (const unsettled of ['processing', 'unknown'] as const) {
      const states: Record<string, ViewState> = {
        'A.rvt': 'ready',
        'B.rvt': unsettled,
      };
      const { bucket, fetchImpl } = setup(states, [
        page(['A.rvt', 'B.rvt']),
        page(['A.rvt', 'B.rvt']),
      ]);
      expect((await bucket.objects()).map((o) => o.key)).toEqual(['A.rvt']);
      states['B.rvt'] = 'ready';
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
});
