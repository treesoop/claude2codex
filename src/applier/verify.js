import fs from 'fs-extra';
import TOML from '@iarna/toml';

export async function verifyChanges(changes) {
  const errors = [];
  for (const ch of changes) {
    if (ch.op === 'skip') continue;
    const target = ch.path || ch.to || ch.from;
    if (!target) continue;
    if (!(await fs.pathExists(target))) {
      errors.push(`Missing: ${target}`);
      continue;
    }
    if (ch.format === 'toml') {
      try {
        TOML.parse(await fs.readFile(target, 'utf8'));
      } catch (e) {
        errors.push(`TOML parse error in ${target}: ${e.message}`);
      }
    }
  }
  return errors;
}
