import { skillConverter } from '../../src/converters/skill.js';

describe('skill converter', () => {
  const ctx = { codexHome: '/tmp/codex', agentsSkillsHome: '/tmp/skills', mergeMode: 'merge' };

  test('copies skill dir to ~/.agents/skills/', () => {
    const item = {
      id: 'skill:user:seo',
      type: 'skill',
      scope: 'user',
      origin: { file: '/x' },
      name: 'seo-audit',
      description: 'SEO',
      skillDir: '/home/.claude/skills/seo-audit',
      droppedFrontmatterKeys: ['allowed-tools'],
    };
    const result = skillConverter.convert(item, ctx);
    const copy = result.find((c) => c.op === 'copy');
    expect(copy.from).toBe('/home/.claude/skills/seo-audit');
    expect(copy.to).toBe('/tmp/skills/seo-audit');
  });

  test('plugin skill gets prefix', () => {
    const item = {
      id: 'skill:user:sp:brainstorming',
      type: 'skill',
      scope: 'user',
      origin: { file: '/x', pluginName: 'superpowers' },
      name: 'brainstorming',
      description: 'x',
      skillDir: '/src',
      droppedFrontmatterKeys: [],
    };
    const result = skillConverter.convert(item, ctx);
    const copy = result.find((c) => c.op === 'copy');
    expect(copy.to).toBe('/tmp/skills/superpowers__brainstorming');
  });

  test('dropped frontmatter emits info loss', () => {
    const item = {
      id: 'skill:user:x',
      type: 'skill',
      scope: 'user',
      origin: { file: '/x' },
      name: 'x',
      description: 'x',
      skillDir: '/x',
      droppedFrontmatterKeys: ['allowed-tools', 'context'],
    };
    const result = skillConverter.convert(item, ctx);
    const loss = result.find((r) => r.type === 'loss');
    expect(loss).toBeDefined();
    expect(loss.severity).toBe('info');
  });
});
