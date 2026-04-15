import { probeLocalDir } from '../../src/upstream/local-probe.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('probeLocalDir', () => {
  test('finds .codex/INSTALL.md', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pl-'));
    await fs.ensureDir(path.join(tmp, '.codex'));
    await fs.writeFile(path.join(tmp, '.codex', 'INSTALL.md'), 'instructions');
    const hint = await probeLocalDir(tmp);
    expect(hint.found).toBe(true);
    expect(hint.method).toBe('install-md');
    expect(hint.instructions).toBe('instructions');
    await fs.remove(tmp);
  });

  test('finds AGENTS.md when no .codex', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pl-'));
    await fs.writeFile(path.join(tmp, 'AGENTS.md'), 'agents doc');
    const hint = await probeLocalDir(tmp);
    expect(hint.found).toBe(true);
    expect(hint.method).toBe('agents-md');
    await fs.remove(tmp);
  });

  test('finds README Codex section', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pl-'));
    await fs.writeFile(
      path.join(tmp, 'README.md'),
      '# Thing\n\n## Install\n\n## Codex\n\nrun foo',
    );
    const hint = await probeLocalDir(tmp);
    expect(hint.found).toBe(true);
    expect(hint.method).toBe('readme-section');
    await fs.remove(tmp);
  });

  test('returns found=false when no hints', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pl-'));
    const hint = await probeLocalDir(tmp);
    expect(hint.found).toBe(false);
    await fs.remove(tmp);
  });
});
