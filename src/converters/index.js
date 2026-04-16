import { expandHome } from '../utils/path-resolver.js';
import { mcpConverter } from './mcp.js';
import { skillConverter } from './skill.js';

const CONVERTER_ORDER = [
  'plugin', 'mcp', 'skill', 'command', 'agent', 'hook', 'permission', 'settings', 'claude-md',
];

export function convertAll(ir, { codexHome, agentsSkillsHome, mergeMode = 'merge' } = {}) {
  const home = codexHome || expandHome('~/.codex');
  const skillsHome = agentsSkillsHome || expandHome('~/.agents/skills');
  const ctx = { codexHome: home, agentsSkillsHome: skillsHome, mergeMode };

  const changes = [];
  const losses = [];
  const converters = loadConverters();

  for (const converterName of CONVERTER_ORDER) {
    const converter = converters[converterName];
    if (!converter) continue;
    const matching = ir.items.filter((item) => converter.canHandle(item));
    for (const item of matching) {
      const result = converter.convert(item, ctx);
      if (Array.isArray(result)) {
        for (const r of result) {
          if (r.type === 'loss') losses.push(r);
          else changes.push(r);
        }
      } else if (result?.type === 'loss') {
        losses.push(result);
      } else if (result) {
        changes.push(result);
      }
    }
  }

  return { changes, losses };
}

function loadConverters() {
  return { mcp: mcpConverter, skill: skillConverter };
}
