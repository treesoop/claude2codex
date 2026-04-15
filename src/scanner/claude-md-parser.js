import path from 'node:path';
import fs from 'fs-extra';

const MD_REF = /(?:\[[^\]]*]\(([^)\s]+\.md)\))|(?:`([^`]+\.md)`)|(?:@([\w./-]+\.md))/g;

export async function parseClaudeMd(content, baseDir) {
  const found = new Set();
  let m;
  while ((m = MD_REF.exec(content)) !== null) {
    const ref = m[1] || m[2] || m[3];
    if (!ref) continue;
    const abs = path.resolve(baseDir, ref);
    if (await fs.pathExists(abs)) found.add(abs);
  }
  return { content, references: [...found] };
}
