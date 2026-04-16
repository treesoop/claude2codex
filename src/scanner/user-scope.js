import fs from 'fs-extra';
import path from 'node:path';
import { ItemTypes, stableId } from '../ir/schema.js';
import { parseMcpServers } from './mcp-parser.js';
import { parseSkillsDir } from './skill-parser.js';
import { parseCommandsDir } from './command-parser.js';
import { parseAgentsDir } from './agent-parser.js';
import { parseClaudeMd } from './claude-md-parser.js';
import { parseSettings } from './settings-parser.js';
import { scanPlugin } from './plugin-scanner.js';

export async function scanUserScope({ claudeHome, claudeJsonPath, cache, network = true }) {
  const items = [];
  const warnings = [];

  const settingsPath = path.join(claudeHome, 'settings.json');
  const localSettingsPath = path.join(claudeHome, 'settings.local.json');

  let globalSettings = {};
  if (await fs.pathExists(settingsPath)) {
    globalSettings = await readJsonSafe(settingsPath, warnings);
    items.push(...parseSettings(globalSettings, { scope: 'user', originFile: settingsPath }));
  }
  if (await fs.pathExists(localSettingsPath)) {
    const local = await readJsonSafe(localSettingsPath, warnings);
    items.push(...parseSettings(local, { scope: 'user', originFile: localSettingsPath }));
  }

  const claudeMd = path.join(claudeHome, 'CLAUDE.md');
  if (await fs.pathExists(claudeMd)) {
    const content = await fs.readFile(claudeMd, 'utf8');
    const parsed = await parseClaudeMd(content, claudeHome);
    items.push({
      id: stableId(['claude-md', 'user']),
      type: ItemTypes.CLAUDE_MD,
      scope: 'user',
      origin: { file: claudeMd },
      content: parsed.content.slice(0, 32 * 1024),
      references: parsed.references,
    });
    if (parsed.content.length > 32 * 1024) {
      warnings.push({
        severity: 'warn',
        code: 'CLAUDE_MD_TRUNCATED',
        message: `${claudeMd} exceeds 32KB; truncated in IR`,
      });
    }
  }

  items.push(...(await parseSkillsDir(path.join(claudeHome, 'skills'), { scope: 'user' })));
  items.push(...(await parseCommandsDir(path.join(claudeHome, 'commands'), { scope: 'user' })));
  items.push(...(await parseAgentsDir(path.join(claudeHome, 'agents'), { scope: 'user' })));

  let projects = [];
  if (await fs.pathExists(claudeJsonPath)) {
    const claudeJson = await readJsonSafe(claudeJsonPath, warnings);
    items.push(
      ...parseMcpServers(claudeJson?.mcpServers, { scope: 'user', originFile: claudeJsonPath }),
    );
    projects = Object.keys(claudeJson?.projects || {});
  }

  const enabled = globalSettings.enabledPlugins || {};
  const knownMarketplacesPath = path.join(claudeHome, 'plugins', 'known_marketplaces.json');
  let knownMarketplaces = {};
  if (await fs.pathExists(knownMarketplacesPath)) {
    knownMarketplaces = await readJsonSafe(knownMarketplacesPath, warnings);
  }
  const marketplaces = {
    ...knownMarketplaces,
    ...(globalSettings.extraKnownMarketplaces || {}),
  };
  const pluginCacheRoot = path.join(claudeHome, 'plugins', 'cache');
  for (const [entry, isEnabled] of Object.entries(enabled)) {
    if (!isEnabled) continue;
    const [pluginName, marketplaceName] = entry.split('@');
    if (!pluginName || !marketplaceName) continue;
    const marketplaceEntry = marketplaces[marketplaceName];
    if (!marketplaceEntry) {
      warnings.push({
        severity: 'warn',
        code: 'MARKETPLACE_MISSING',
        message: `marketplace ${marketplaceName} referenced by ${entry} not found in known_marketplaces.json or extraKnownMarketplaces`,
      });
      continue;
    }
    const pluginCacheDir = path.join(pluginCacheRoot, marketplaceName, pluginName);
    try {
      const { pluginItem, innerItems } = await scanPlugin({
        name: pluginName,
        marketplace: marketplaceName,
        marketplaceEntry,
        pluginCacheDir,
        cache,
        network,
      });
      items.push(pluginItem, ...innerItems);
    } catch (err) {
      warnings.push({
        severity: 'error',
        code: 'PLUGIN_SCAN_FAILED',
        message: `${entry}: ${err.message}`,
      });
    }
  }

  return { items, warnings, projects };
}

async function readJsonSafe(p, warnings) {
  try {
    return JSON.parse(await fs.readFile(p, 'utf8'));
  } catch (err) {
    warnings.push({
      severity: 'error',
      code: 'JSON_PARSE',
      message: `failed to parse ${p}: ${err.message}`,
    });
    return {};
  }
}
