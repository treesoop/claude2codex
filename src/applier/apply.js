import fs from 'fs-extra';
import path from 'node:path';
import { atomicWriteFile } from '../utils/atomic-write.js';
import { mergeToml } from './toml-merge.js';
import { mergeMarkdown } from './markdown-merge.js';
import { createSnapshot, rollbackFromSnapshot } from './snapshot.js';

export async function applyChanges(changes, { codexHome: _codexHome, overwrite = false } = {}) {
  const created = new Set();
  for (const change of changes) {
    if (change.op === 'create' && created.has(change.path)) continue;
    await applyOne(change, { overwrite });
    if (change.op === 'create') created.add(change.path);
  }
}

async function applyOne(change, { overwrite }) {
  switch (change.op) {
    case 'create': {
      if ((await fs.pathExists(change.path)) && !overwrite) {
        throw new Error(`File exists and --overwrite not set: ${change.path}`);
      }
      await fs.ensureDir(path.dirname(change.path));
      await atomicWriteFile(change.path, change.content);
      break;
    }
    case 'merge': {
      await fs.ensureDir(path.dirname(change.path));
      const existing = (await fs.pathExists(change.path))
        ? await fs.readFile(change.path, 'utf8')
        : '';
      let merged;
      if (change.format === 'toml') {
        merged = mergeToml(existing, change.content, change.strategy);
      } else if (change.format === 'markdown') {
        merged = mergeMarkdown(existing, change.content);
      } else {
        merged = existing + '\n' + change.content;
      }
      await atomicWriteFile(change.path, merged);
      break;
    }
    case 'copy': {
      const fromReal = await fs.realpath(change.from).catch(() => change.from);
      const toReal = await fs.realpath(change.to).catch(() => change.to);
      if (fromReal === toReal) break;
      if ((await fs.pathExists(change.to)) && !overwrite) return;
      await fs.ensureDir(path.dirname(change.to));
      await fs.copy(change.from, change.to, { overwrite });
      break;
    }
    case 'symlink': {
      if (await fs.pathExists(change.from)) {
        const current = await fs.readlink(change.from).catch(() => null);
        if (current === change.to) return;
        if (!overwrite) throw new Error(`Symlink exists with different target: ${change.from}`);
        await fs.remove(change.from);
      }
      await fs.ensureDir(path.dirname(change.from));
      await fs.symlink(change.to, change.from);
      break;
    }
    case 'clone': {
      if (await fs.pathExists(change.to)) return;
      const { execSync } = await import('node:child_process');
      const args = ['git', 'clone', '--depth=1'];
      if (change.ref) args.push('--branch', change.ref);
      args.push(change.repo, change.to);
      execSync(args.join(' '), { stdio: 'pipe' });
      break;
    }
    case 'append': {
      await fs.ensureDir(path.dirname(change.path));
      const existing = (await fs.pathExists(change.path))
        ? await fs.readFile(change.path, 'utf8')
        : '';
      await atomicWriteFile(change.path, existing + '\n' + change.content);
      break;
    }
    case 'skip':
      break;
    default:
      throw new Error(`Unknown change op: ${change.op}`);
  }
}

export async function applyWithSnapshot(changes, { codexHome, overwrite = false }) {
  const touchedPaths = changes
    .filter((c) => c.op !== 'skip')
    .map((c) => c.path || c.to || c.from)
    .filter(Boolean);
  const snapshot = await createSnapshot({ codexHome, touchedPaths, changes });
  try {
    await applyChanges(changes, { codexHome, overwrite });
    const manifest = JSON.parse(
      await fs.readFile(path.join(snapshot.dir, 'manifest.json'), 'utf8'),
    );
    manifest.status = 'applied';
    await fs.writeFile(path.join(snapshot.dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    return snapshot;
  } catch (err) {
    await rollbackFromSnapshot(snapshot.dir, codexHome);
    throw err;
  }
}
