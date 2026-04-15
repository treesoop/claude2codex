import fs from 'fs-extra';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export async function atomicWriteFile(target, content, { mode } = {}) {
  const dir = path.dirname(target);
  await fs.ensureDir(dir);
  const tmp = path.join(dir, `.${path.basename(target)}.${randomBytes(4).toString('hex')}.tmp`);
  try {
    await fs.writeFile(tmp, content, mode ? { mode } : undefined);
    await fs.rename(tmp, target);
  } catch (err) {
    await fs.remove(tmp).catch(() => {});
    throw err;
  }
}
