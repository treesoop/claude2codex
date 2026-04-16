import fs from 'fs-extra';
import path from 'node:path';
import matter from 'gray-matter';
import { ItemTypes, stableId } from '../ir/schema.js';

export async function parseAgentsDir(dir, { scope, projectPath, pluginName } = {}) {
  if (!(await fs.pathExists(dir))) return [];
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.md'));
  const items = [];
  for (const f of files) {
    const full = path.join(dir, f);
    const raw = await fs.readFile(full, 'utf8');
    let data, content;
    try {
      ({ data, content } = matter(raw));
    } catch {
      data = {};
      content = raw;
    }
    const name = data.name || path.basename(f, '.md');
    const item = {
      id: stableId(['agent', scope, pluginName || projectPath || 'user', name]),
      type: ItemTypes.AGENT,
      scope,
      origin: { file: full, pluginName },
      name,
      description: data.description || '',
      tools: Array.isArray(data.tools) ? data.tools : undefined,
      body: content,
    };
    if (projectPath) item.projectPath = projectPath;
    items.push(item);
  }
  return items;
}
