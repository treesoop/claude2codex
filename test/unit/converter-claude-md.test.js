// test/unit/converter-claude-md.test.js
import { claudeMdConverter } from '../../src/converters/claude-md.js';

describe('claude-md converter', () => {
  const ctx = { codexHome: '/tmp/codex', agentsSkillsHome: '/tmp/skills', mergeMode: 'merge' };

  test('user-scope appends to AGENTS.md with markers', () => {
    const item = {
      id: 'claude-md:user',
      type: 'claude-md',
      scope: 'user',
      origin: { file: '/home/.claude/CLAUDE.md' },
      content: '# My rules\nfollow them',
      references: ['/home/.claude/profile.md'],
    };
    const result = claudeMdConverter.convert(item, ctx);
    const merge = result.find((c) => c.op === 'merge' && c.format === 'markdown');
    expect(merge).toBeDefined();
    expect(merge.path).toBe('/tmp/codex/AGENTS.md');
    expect(merge.content).toContain('# My rules');
    const copies = result.filter((c) => c.op === 'copy');
    expect(copies).toHaveLength(1);
    expect(copies[0].to).toContain('profile.md');
  });

  test('project-scope targets project AGENTS.md', () => {
    const item = {
      id: 'claude-md:project:/proj',
      type: 'claude-md',
      scope: 'project',
      projectPath: '/proj',
      origin: { file: '/proj/CLAUDE.md' },
      content: 'proj rules',
      references: [],
    };
    const result = claudeMdConverter.convert(item, ctx);
    expect(result.find((c) => c.op === 'merge').path).toBe('/proj/AGENTS.md');
  });
});
