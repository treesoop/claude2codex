import fs from 'fs-extra';
import path from 'node:path';
import { HINT_RULES, detectReadmeHint } from './codex-hints.js';

export async function probeLocalDir(dir) {
  for (const rule of HINT_RULES) {
    const full = path.join(dir, rule.file);
    if (rule.file.endsWith('/')) {
      if (await fs.pathExists(full)) {
        return { found: true, method: rule.method, path: rule.file };
      }
    } else if (await fs.pathExists(full)) {
      const instructions = (await fs.stat(full)).isFile()
        ? await fs.readFile(full, 'utf8')
        : undefined;
      return { found: true, method: rule.method, path: rule.file, instructions };
    }
  }
  const readmePath = path.join(dir, 'README.md');
  if (await fs.pathExists(readmePath)) {
    const readme = await fs.readFile(readmePath, 'utf8');
    const det = detectReadmeHint(readme);
    if (det) return { found: true, ...det, path: 'README.md', instructions: readme };
  }
  return { found: false };
}
