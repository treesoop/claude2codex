export const ItemTypes = Object.freeze({
  MCP: 'mcp',
  SKILL: 'skill',
  COMMAND: 'command',
  AGENT: 'agent',
  CLAUDE_MD: 'claude-md',
  HOOK: 'hook',
  PERMISSION: 'permission',
  PLUGIN: 'plugin',
  SETTING: 'setting',
  UNKNOWN: 'unknown',
});

const KNOWN = new Set(Object.values(ItemTypes));

export function newIR({ claudeHome, claudeJsonPath }) {
  return {
    version: '1',
    scannedAt: new Date().toISOString(),
    source: { claudeHome, claudeJsonPath },
    items: [],
    warnings: [],
  };
}

export function validateIR(ir) {
  if (ir.version !== '1') throw new Error('ir.version must be "1"');
  if (!Array.isArray(ir.items)) throw new Error('ir.items must be an array');
  if (!Array.isArray(ir.warnings)) throw new Error('ir.warnings must be an array');
  for (const item of ir.items) validateItem(item);
  return ir;
}

function validateItem(item) {
  if (!item || typeof item !== 'object') throw new Error('item must be object');
  if (!KNOWN.has(item.type)) throw new Error(`unknown item type: ${item.type}`);
  if (!item.id) throw new Error('item.id required');
  if (item.scope !== 'user' && item.scope !== 'project') {
    throw new Error(`invalid scope: ${item.scope}`);
  }
  if (item.scope === 'project' && !item.projectPath) {
    throw new Error('projectPath required when scope=project');
  }
  if (!item.origin || typeof item.origin.file !== 'string') {
    throw new Error('origin.file required');
  }
  if (item.type === ItemTypes.MCP && item.env && Object.keys(item.env).length > 0) {
    throw new Error('env values must not appear in IR — use envKeys');
  }
}

export function stableId(parts) {
  return parts.filter(Boolean).join(':');
}
