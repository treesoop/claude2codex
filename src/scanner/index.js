import fs from 'fs-extra';
import { scanUserScope } from './user-scope.js';
import { scanProjects } from './project-scope.js';
import { createCache } from '../upstream/cache.js';
import { assembleIR } from '../ir/assemble.js';
import { expandHome } from '../utils/path-resolver.js';

export async function scan({
  claudeHome = expandHome('~/.claude'),
  claudeJsonPath = expandHome('~/.claude.json'),
  network = true,
  cacheDir = expandHome('~/.claude2codex/cache'),
  includeProjects = true,
} = {}) {
  await fs.ensureDir(cacheDir);
  const cache = createCache({ dir: cacheDir });

  const user = await scanUserScope({ claudeHome, claudeJsonPath, cache, network });
  const parts = [user];

  if (includeProjects && user.projects?.length) {
    const proj = await scanProjects({ projects: user.projects });
    parts.push(proj);
  }

  return assembleIR({
    source: { claudeHome, claudeJsonPath },
    parts,
  });
}
