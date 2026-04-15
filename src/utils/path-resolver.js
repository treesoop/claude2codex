import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const HOME = os.homedir();

export function expandHome(p) {
  if (p === '~') return HOME;
  if (p.startsWith('~/')) return path.join(HOME, p.slice(2));
  return p;
}

export async function resolveRealPath(p) {
  try {
    return await fs.realpath(expandHome(p));
  } catch {
    return null;
  }
}

export function safeRelative(base, target) {
  const rel = path.relative(path.resolve(base), path.resolve(target));
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`path ${target} escapes base ${base}`);
  }
  return rel;
}
