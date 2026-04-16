import fs from 'fs-extra';
import path from 'node:path';
import { ItemTypes, stableId } from '../ir/schema.js';
import { parseSkillsDir } from './skill-parser.js';
import { parseCommandsDir } from './command-parser.js';
import { parseAgentsDir } from './agent-parser.js';
import { parseMcpServers } from './mcp-parser.js';
import { probeLocalDir } from '../upstream/local-probe.js';
import { probeGithub } from '../upstream/github-fetch.js';

export function resolvePluginSource(marketplaceEntry) {
  const src = marketplaceEntry?.source;
  if (!src || typeof src !== 'object') return null;
  if (src.source === 'github' && typeof src.repo === 'string') {
    const [owner, repo] = src.repo.split('/');
    if (!owner || !repo) return null;
    return { type: 'github', owner, repo };
  }
  if (src.source === 'git' && typeof src.url === 'string') {
    return { type: 'git', url: src.url };
  }
  if (src.source === 'directory' && typeof src.path === 'string') {
    return { type: 'directory', path: src.path };
  }
  return null;
}

export async function scanPlugin({
  name,
  marketplace,
  marketplaceEntry,
  pluginCacheDir,
  cache,
  network = true,
}) {
  const source = resolvePluginSource(marketplaceEntry);
  const versionedDir = await resolveVersionedDir(pluginCacheDir);
  const pluginItem = {
    id: stableId(['plugin', marketplace, name]),
    type: ItemTypes.PLUGIN,
    scope: 'user',
    origin: { file: versionedDir || pluginCacheDir },
    name,
    marketplace,
    source,
    installedPath: versionedDir || pluginCacheDir,
  };

  if (source) {
    if (source.type === 'directory') {
      pluginItem.upstreamCodexHint = await probeLocalDir(source.path);
    } else if (network && source.type === 'github') {
      pluginItem.upstreamCodexHint = await probeGithub(source, { cache });
    } else {
      pluginItem.upstreamCodexHint = { found: false };
    }
  }
  if (!pluginItem.upstreamCodexHint?.found && versionedDir) {
    pluginItem.upstreamCodexHint = await probeLocalDir(versionedDir);
  }

  const innerItems = [];
  if (versionedDir) {
    innerItems.push(
      ...(await parseSkillsDir(path.join(versionedDir, 'skills'), {
        scope: 'user',
        pluginName: name,
      })),
      ...(await parseCommandsDir(path.join(versionedDir, 'commands'), {
        scope: 'user',
        pluginName: name,
      })),
      ...(await parseAgentsDir(path.join(versionedDir, 'agents'), {
        scope: 'user',
        pluginName: name,
      })),
    );
    const mcpJson = path.join(versionedDir, '.mcp.json');
    if (await fs.pathExists(mcpJson)) {
      try {
        const raw = JSON.parse(await fs.readFile(mcpJson, 'utf8'));
        innerItems.push(
          ...parseMcpServers(raw.mcpServers, {
            scope: 'user',
            originFile: mcpJson,
            pluginName: name,
          }),
        );
      } catch {
        // parse errors surfaced at scanner level
      }
    }
  }

  return { pluginItem, innerItems };
}

async function resolveVersionedDir(pluginCacheDir) {
  if (!(await fs.pathExists(pluginCacheDir))) return null;
  const entries = await fs.readdir(pluginCacheDir, { withFileTypes: true });
  const versions = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  if (versions.length === 0) return pluginCacheDir;
  return path.join(pluginCacheDir, versions[versions.length - 1]);
}
