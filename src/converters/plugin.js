import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const pluginConverter = {
  name: 'plugin',
  canHandle(item) {
    return item.type === 'plugin';
  },
  convert(item, ctx) {
    const hint = item.upstreamCodexHint;
    if (!hint?.found) {
      return [
        createLoss({
          itemId: item.id,
          reason: `Plugin ${item.name} has no upstream Codex hints — inner items unpacked by individual converters`,
          severity: 'info',
        }),
      ];
    }
    const repoUrl = resolveRepoUrl(item.source);
    const targetDir = path.join(ctx.codexHome, 'plugins', item.name);
    if (hint.method === 'codex-dir' || hint.method === 'install-md') {
      const results = [createChange('clone', { repo: repoUrl, to: targetDir, ref: item.version })];
      if (hint.method === 'install-md' && hint.instructions) {
        results.push(
          createLoss({
            itemId: item.id,
            reason: `Plugin ${item.name} has INSTALL.md — review instructions manually after clone`,
            severity: 'info',
            manualSteps: hint.instructions
              .split('\n')
              .filter((l) => l.trim().startsWith('`') || l.trim().startsWith('-')),
          }),
        );
      }
      return results;
    }
    if (hint.method === 'agents-md') {
      return [createChange('clone', { repo: repoUrl, to: targetDir })];
    }
    if (hint.method === 'readme-section') {
      return [
        createLoss({
          itemId: item.id,
          reason: `Plugin ${item.name} has Codex section in README — install manually`,
          severity: 'warn',
          manualSteps: ['Check README.md in the plugin repo for Codex install instructions'],
        }),
      ];
    }
    return [];
  },
};

function resolveRepoUrl(source) {
  if (!source) return '';
  if (source.type === 'github') return `https://github.com/${source.owner}/${source.repo}.git`;
  if (source.type === 'git') return source.url;
  return '';
}
