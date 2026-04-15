import { expandHome, resolveRealPath, safeRelative } from '../../src/utils/path-resolver.js';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const HOME = os.homedir();

describe('path-resolver', () => {
  test('expandHome rewrites leading ~', () => {
    expect(expandHome('~/foo')).toBe(path.join(HOME, 'foo'));
    expect(expandHome('~')).toBe(HOME);
    expect(expandHome('/abs')).toBe('/abs');
    expect(expandHome('rel')).toBe('rel');
  });

  test('resolveRealPath normalizes and resolves symlinks', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pr-'));
    const real = path.join(tmp, 'real.txt');
    const link = path.join(tmp, 'link.txt');
    await fs.writeFile(real, 'x');
    await fs.symlink(real, link);
    expect(await resolveRealPath(link)).toBe(await fs.realpath(real));
    await fs.remove(tmp);
  });

  test('resolveRealPath returns null on missing path', async () => {
    expect(await resolveRealPath('/definitely/not/here')).toBeNull();
  });

  test('safeRelative stays within base', () => {
    expect(safeRelative('/a/b', '/a/b/c')).toBe('c');
    expect(() => safeRelative('/a/b', '/a/other')).toThrow(/escapes/);
  });
});
