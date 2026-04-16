import fs from 'fs-extra';
import path from 'node:path';
import matter from 'gray-matter';
import { ItemTypes, stableId } from '../ir/schema.js';

const CC_ONLY_KEYS = new Set([
  'allowed-tools',
  'disable-model-invocation',
  'context',
  'paths',
  'hooks',
  'agent',
  'model',
  'effort',
]);

export async function parseSkillsDir(
  dir,
  { scope, projectPath, pluginName, originFile, warnings } = {},
) {
  if (!(await fs.pathExists(dir))) return [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const items = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillDir = path.join(dir, entry.name);
    const skillMd = path.join(skillDir, 'SKILL.md');
    if (!(await fs.pathExists(skillMd))) continue;
    const raw = await fs.readFile(skillMd, 'utf8');
    let data;
    try {
      ({ data } = matter(raw));
    } catch {
      if (warnings)
        warnings.push({
          severity: 'warn',
          code: 'FRONTMATTER_PARSE',
          message: `failed to parse frontmatter: ${skillMd}`,
        });
      data = {};
    }
    const dropped = Object.keys(data).filter((k) => CC_ONLY_KEYS.has(k));
    const item = {
      id: stableId(['skill', scope, pluginName || projectPath || 'user', entry.name]),
      type: ItemTypes.SKILL,
      scope,
      origin: { file: originFile || skillMd, pluginName },
      name: data.name || entry.name,
      description: data.description || '',
      skillDir,
      droppedFrontmatterKeys: dropped,
    };
    if (projectPath) item.projectPath = projectPath;
    items.push(item);
  }
  return items;
}
