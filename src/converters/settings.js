import path from 'node:path';
import { createChange } from './types.js';

const SETTING_MAP = {
  skipDangerousModePermissionPrompt: (val) =>
    val ? { toml: 'approval_policy = "never"\n' } : null,
  model: () => null,
  language: () => null,
  voice: () => null,
  voiceEnabled: () => null,
};

export const settingsConverter = {
  name: 'settings',
  canHandle(item) {
    return item.type === 'setting';
  },
  convert(item, ctx) {
    const handler = SETTING_MAP[item.key];
    if (!handler) return [];
    const mapped = handler(item.value);
    if (!mapped) return [];
    return [
      createChange('merge', {
        path: path.join(ctx.codexHome, 'config.toml'),
        format: 'toml',
        content: mapped.toml,
        strategy: 'deep-merge',
      }),
    ];
  },
};
