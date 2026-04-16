import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const agentConverter = {
  name: 'agent',
  canHandle(item) {
    return item.type === 'agent';
  },
  convert(item, ctx) {
    const skillMd = [
      '---',
      `name: agent-${item.name}`,
      `description: ${item.description || 'Converted from Claude Code subagent'}`,
      '---',
      '',
      item.body,
    ].join('\n');
    const results = [
      createChange('create', {
        path: path.join(ctx.agentsSkillsHome, `agent-${item.name}`, 'SKILL.md'),
        content: skillMd,
      }),
      createChange('merge', {
        path: path.join(ctx.codexHome, 'config.toml'),
        format: 'toml',
        content: '[features]\nmulti_agent = true\n',
        strategy: 'deep-merge',
      }),
    ];
    if (item.tools?.length) {
      results.push(
        createLoss({
          itemId: item.id,
          reason: `allowed-tools not expressible in Codex: ${item.tools.join(', ')}`,
          severity: 'warn',
          manualSteps: ['Review skill and add tool guidance to SKILL.md body'],
        }),
      );
    }
    return results;
  },
};
