import fs from 'fs-extra';
import path from 'node:path';
import { atomicWriteFile } from '../utils/atomic-write.js';

export async function createSnapshot({ codexHome, touchedPaths, changes }) {
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(codexHome, `.claude2codex-backup-${ts}`);
  const beforeDir = path.join(dir, 'before');
  await fs.ensureDir(beforeDir);

  for (const p of touchedPaths) {
    if (await fs.pathExists(p)) {
      const rel = path.relative(codexHome, p);
      const dest = path.join(beforeDir, rel);
      await fs.ensureDir(path.dirname(dest));
      await fs.copy(p, dest);
    }
  }

  const manifest = {
    version: '1',
    createdAt: new Date().toISOString(),
    touchedPaths,
    changeCount: changes.length,
    status: 'pending',
  };
  await atomicWriteFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await atomicWriteFile(path.join(dir, 'changes.json'), JSON.stringify(changes, null, 2));
  return { dir, manifest };
}

export async function rollbackFromSnapshot(snapshotDir, codexHome) {
  const manifest = JSON.parse(await fs.readFile(path.join(snapshotDir, 'manifest.json'), 'utf8'));
  const beforeDir = path.join(snapshotDir, 'before');
  for (const p of manifest.touchedPaths) {
    const rel = path.relative(codexHome, p);
    const backup = path.join(beforeDir, rel);
    if (await fs.pathExists(backup)) {
      await fs.ensureDir(path.dirname(p));
      await fs.copy(backup, p, { overwrite: true });
    } else {
      await fs.remove(p);
    }
  }
  manifest.status = 'rolled-back';
  await fs.writeFile(path.join(snapshotDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

export async function listSnapshots(codexHome) {
  if (!(await fs.pathExists(codexHome))) return [];
  const entries = await fs.readdir(codexHome, { withFileTypes: true });
  const snapshots = [];
  for (const e of entries) {
    if (!e.isDirectory() || !e.name.startsWith('.claude2codex-backup-')) continue;
    const mp = path.join(codexHome, e.name, 'manifest.json');
    if (await fs.pathExists(mp)) {
      const m = JSON.parse(await fs.readFile(mp, 'utf8'));
      snapshots.push({ dir: path.join(codexHome, e.name), ...m });
    }
  }
  return snapshots.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
