import { createSnapshot, rollbackFromSnapshot } from '../../src/applier/snapshot.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('snapshot', () => {
  test('creates backup and restores on rollback', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'snap-'));
    const codexHome = path.join(tmp, '.codex');
    const configPath = path.join(codexHome, 'config.toml');
    await fs.ensureDir(codexHome);
    await fs.writeFile(configPath, 'model = "gpt-5"\n');

    const snapshot = await createSnapshot({
      codexHome,
      touchedPaths: [configPath],
      changes: [{ op: 'merge', path: configPath }],
    });
    expect(await fs.pathExists(snapshot.dir)).toBe(true);
    expect(await fs.readFile(path.join(snapshot.dir, 'before', 'config.toml'), 'utf8')).toBe(
      'model = "gpt-5"\n',
    );

    await fs.writeFile(configPath, 'model = "changed"\n');
    await rollbackFromSnapshot(snapshot.dir, codexHome);
    expect(await fs.readFile(configPath, 'utf8')).toBe('model = "gpt-5"\n');
    await fs.remove(tmp);
  });

  test('rollback deletes files that did not exist before', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'snap-'));
    const codexHome = path.join(tmp, '.codex');
    await fs.ensureDir(codexHome);
    const newFile = path.join(codexHome, 'prompts', 'hello.md');

    const snapshot = await createSnapshot({
      codexHome,
      touchedPaths: [newFile],
      changes: [{ op: 'create', path: newFile }],
    });
    await fs.ensureDir(path.dirname(newFile));
    await fs.writeFile(newFile, 'hi');
    await rollbackFromSnapshot(snapshot.dir, codexHome);
    expect(await fs.pathExists(newFile)).toBe(false);
    await fs.remove(tmp);
  });
});
