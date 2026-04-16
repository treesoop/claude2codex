import { applyChanges } from '../../src/applier/apply.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('applyChanges', () => {
  test('applies create + merge toml + merge markdown', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'apply-'));
    const codexHome = path.join(tmp, '.codex');
    await fs.ensureDir(codexHome);
    const changes = [
      { op: 'create', path: path.join(codexHome, 'prompts', 'hello.md'), content: '# Hello' },
      {
        op: 'merge',
        path: path.join(codexHome, 'config.toml'),
        format: 'toml',
        content: '[features]\nmulti_agent = true\n',
        strategy: 'deep-merge',
      },
      {
        op: 'merge',
        path: path.join(codexHome, 'AGENTS.md'),
        format: 'markdown',
        content: '## From CC\nrules',
        strategy: 'append-section',
      },
    ];
    await applyChanges(changes, { codexHome, overwrite: false });
    expect(await fs.readFile(path.join(codexHome, 'prompts', 'hello.md'), 'utf8')).toBe('# Hello');
    const toml = await fs.readFile(path.join(codexHome, 'config.toml'), 'utf8');
    expect(toml).toContain('multi_agent = true');
    const agents = await fs.readFile(path.join(codexHome, 'AGENTS.md'), 'utf8');
    expect(agents).toContain('claude2codex:begin');
    await fs.remove(tmp);
  });

  test('create on existing file throws without overwrite', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'apply-'));
    const target = path.join(tmp, 'file.md');
    await fs.writeFile(target, 'existing');
    await expect(
      applyChanges([{ op: 'create', path: target, content: 'new' }], {
        codexHome: tmp,
        overwrite: false,
      }),
    ).rejects.toThrow(/exists/i);
    await fs.remove(tmp);
  });
});
