import path from 'node:path';
import { createChange } from './types.js';

export const claudeMdConverter = {
  name: 'claude-md',
  canHandle(item) {
    return item.type === 'claude-md';
  },
  convert(item, ctx) {
    const targetAgentsMd =
      item.scope === 'project'
        ? path.join(item.projectPath, 'AGENTS.md')
        : path.join(ctx.codexHome, 'AGENTS.md');
    const results = [
      createChange('merge', {
        path: targetAgentsMd,
        format: 'markdown',
        content: item.content,
        strategy: 'append-section',
      }),
    ];
    const targetDir = path.dirname(targetAgentsMd);
    for (const ref of item.references) {
      results.push(
        createChange('copy', { from: ref, to: path.join(targetDir, path.basename(ref)) }),
      );
    }
    return results;
  },
};
