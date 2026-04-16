import TOML from '@iarna/toml';
import path from 'node:path';
import { createChange } from './types.js';

export const mcpConverter = {
  name: 'mcp',
  canHandle(item) {
    return item.type === 'mcp';
  },
  convert(item, ctx) {
    const tomlObj = { mcp_servers: {} };
    const entry = {};
    if (item.transport === 'stdio') {
      if (item.command) entry.command = item.command;
      if (item.args?.length) entry.args = item.args;
      if (item.envKeys.length) {
        entry.env = {};
        for (const k of item.envKeys) entry.env[k] = `\${${k}}`;
      }
    } else {
      if (item.url) entry.url = item.url;
      if (item.envKeys.length) entry.bearer_token_env_var = item.envKeys[0];
    }
    tomlObj.mcp_servers[item.name] = entry;
    const content = TOML.stringify(tomlObj);
    const configPath =
      item.scope === 'project'
        ? path.join(item.projectPath, '.codex', 'config.toml')
        : path.join(ctx.codexHome, 'config.toml');
    return [
      createChange('merge', { path: configPath, format: 'toml', content, strategy: 'deep-merge' }),
    ];
  },
};
