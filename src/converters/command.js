import path from 'node:path';
import { createChange } from './types.js';

export const commandConverter = {
  name: 'command',
  canHandle(item) {
    return item.type === 'command';
  },
  convert(item, ctx) {
    const prefix = item.namespace ? `${item.namespace}__` : '';
    const targetPath = path.join(ctx.codexHome, 'prompts', `${prefix}${item.name}.md`);
    return [createChange('create', { path: targetPath, content: item.body })];
  },
};
