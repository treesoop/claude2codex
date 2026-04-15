import lockfile from 'proper-lockfile';
import fs from 'fs-extra';

export async function withLock(lockPath, fn) {
  await fs.ensureFile(lockPath);
  const release = await lockfile.lock(lockPath, { retries: 0, stale: 30_000 });
  try {
    return await fn();
  } finally {
    await release();
  }
}
