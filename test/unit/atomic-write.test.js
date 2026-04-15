import { atomicWriteFile } from '../../src/utils/atomic-write.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('atomicWriteFile', () => {
  test('writes full content via temp rename', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'aw-'));
    const target = path.join(tmp, 'file.txt');
    await atomicWriteFile(target, 'hello');
    expect(await fs.readFile(target, 'utf8')).toBe('hello');
    const siblings = await fs.readdir(tmp);
    expect(siblings).toEqual(['file.txt']);
    await fs.remove(tmp);
  });
});
