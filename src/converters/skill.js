import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const skillConverter = {
  name: 'skill',
  canHandle(item) {
    return item.type === 'skill';
  },
  convert(item, ctx) {
    const prefix = item.origin.pluginName ? `${item.origin.pluginName}__` : '';
    const targetDir = path.join(ctx.agentsSkillsHome, `${prefix}${item.name}`);
    const results = [createChange('copy', { from: item.skillDir, to: targetDir })];
    if (item.droppedFrontmatterKeys.length > 0) {
      results.push(
        createLoss({
          itemId: item.id,
          reason: `CC-only frontmatter keys dropped: ${item.droppedFrontmatterKeys.join(', ')}`,
          severity: 'info',
        }),
      );
    }
    return results;
  },
};
