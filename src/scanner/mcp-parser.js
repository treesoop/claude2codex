import { ItemTypes, stableId } from '../ir/schema.js';

export function parseMcpServers(mcpServers, { scope, originFile, projectPath, pluginName } = {}) {
  if (!mcpServers || typeof mcpServers !== 'object') return [];
  const items = [];
  for (const [name, raw] of Object.entries(mcpServers)) {
    if (!raw || typeof raw !== 'object') continue;
    const transport = raw.type === 'http' || raw.type === 'sse' ? raw.type : 'stdio';
    const envKeys = raw.env ? Object.keys(raw.env) : [];
    if (raw.bearerTokenEnvVar) envKeys.push(raw.bearerTokenEnvVar);

    const item = {
      id: stableId(['mcp', scope, projectPath || pluginName || 'user', name]),
      type: ItemTypes.MCP,
      scope,
      origin: { file: originFile, pluginName },
      name,
      transport,
      envKeys,
    };
    if (projectPath) item.projectPath = projectPath;
    if (transport === 'stdio') {
      if (raw.command) item.command = raw.command;
      if (Array.isArray(raw.args)) item.args = raw.args;
    } else {
      if (raw.url) item.url = raw.url;
      if (raw.headers) item.headers = raw.headers;
    }
    items.push(item);
  }
  return items;
}
