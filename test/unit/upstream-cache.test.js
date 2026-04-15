import { createCache } from '../../src/upstream/cache.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('upstream cache', () => {
  test('get returns null on miss then hit after set', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cache-'));
    const cache = createCache({ dir: tmp, ttlMs: 1000 });
    expect(await cache.get('k')).toBeNull();
    await cache.set('k', { hello: 'world' });
    expect(await cache.get('k')).toEqual({ hello: 'world' });
    await fs.remove(tmp);
  });

  test('expired entries return null', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cache-'));
    const cache = createCache({ dir: tmp, ttlMs: 1 });
    await cache.set('k', { x: 1 });
    await new Promise((r) => setTimeout(r, 10));
    expect(await cache.get('k')).toBeNull();
    await fs.remove(tmp);
  });
});
