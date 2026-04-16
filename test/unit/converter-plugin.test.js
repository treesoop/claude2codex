// test/unit/converter-plugin.test.js
import { pluginConverter } from '../../src/converters/plugin.js';

describe('plugin converter', () => {
  const ctx = { codexHome: '/tmp/codex', agentsSkillsHome: '/tmp/skills', mergeMode: 'merge' };

  test('self-install plugin with codex-dir emits clone', () => {
    const item = {
      id: 'plugin:mk:superpowers',
      type: 'plugin',
      scope: 'user',
      origin: { file: '/x' },
      name: 'superpowers',
      marketplace: 'mk',
      source: { type: 'github', owner: 'obra', repo: 'superpowers' },
      installedPath: '/cache/sp',
      upstreamCodexHint: { found: true, method: 'codex-dir', path: '.codex/' },
    };
    const result = pluginConverter.convert(item, ctx);
    const clone = result.find((c) => c.op === 'clone');
    expect(clone).toBeDefined();
    expect(clone.repo).toContain('obra/superpowers');
    expect(clone.to).toBe('/tmp/codex/plugins/superpowers');
  });

  test('plugin without hint emits info loss', () => {
    const item = {
      id: 'plugin:mk:unknown',
      type: 'plugin',
      scope: 'user',
      origin: { file: '/x' },
      name: 'unknown',
      marketplace: 'mk',
      source: { type: 'github', owner: 'foo', repo: 'bar' },
      installedPath: '/x',
      upstreamCodexHint: { found: false },
    };
    const result = pluginConverter.convert(item, ctx);
    const loss = result.find((r) => r.type === 'loss');
    expect(loss).toBeDefined();
    expect(loss.severity).toBe('info');
  });
});
