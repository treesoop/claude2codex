import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const permissionConverter = {
  name: 'permission',
  canHandle(item) {
    return item.type === 'permission';
  },
  convert(item, ctx) {
    const hasDeny = item.mode === 'deny';
    const sandbox = hasDeny ? 'workspace-write' : 'read-only';
    return [
      createChange('merge', {
        path: path.join(ctx.codexHome, 'config.toml'),
        format: 'toml',
        content: `sandbox_mode = "${sandbox}"\napproval_policy = "on-request"\n`,
        strategy: 'deep-merge',
      }),
      createLoss({
        itemId: item.id,
        reason: `Fine-grained rules collapsed: ${item.rules.join(', ')}`,
        severity: 'warn',
        manualSteps: ['Review sandbox_mode and approval_policy in ~/.codex/config.toml'],
      }),
    ];
  },
};
