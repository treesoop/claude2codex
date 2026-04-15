import fs from 'fs-extra';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { atomicWriteFile } from '../utils/atomic-write.js';

function hashKey(k) {
  return createHash('sha1').update(k).digest('hex');
}

export function createCache({ dir, ttlMs = 7 * 24 * 3600 * 1000 }) {
  return {
    async get(key) {
      const file = path.join(dir, `${hashKey(key)}.json`);
      if (!(await fs.pathExists(file))) return null;
      try {
        const raw = JSON.parse(await fs.readFile(file, 'utf8'));
        if (Date.now() - raw.savedAt > ttlMs) return null;
        return raw.value;
      } catch {
        return null;
      }
    },
    async set(key, value) {
      const file = path.join(dir, `${hashKey(key)}.json`);
      await atomicWriteFile(file, JSON.stringify({ savedAt: Date.now(), value }));
    },
  };
}
