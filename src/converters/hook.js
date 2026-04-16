import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const hookConverter = {
  name: 'hook',
  canHandle(item) {
    return item.type === 'hook';
  },
  convert(item, ctx) {
    if (item.event === 'Stop') {
      return [
        createChange('merge', {
          path: path.join(ctx.codexHome, 'config.toml'),
          format: 'toml',
          content: `[notify]\ncommand = ["${item.command}"]\n`,
          strategy: 'deep-merge',
        }),
      ];
    }
    return [
      createLoss({
        itemId: item.id,
        reason: `Codex has no equivalent for ${item.event} hook`,
        severity: 'warn',
        manualSteps: ['Consider converting this hook logic into a Codex skill or prompt'],
      }),
    ];
  },
};
