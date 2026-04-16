import { convertAll } from '../../src/converters/index.js';
import { newIR, ItemTypes } from '../../src/ir/schema.js';

describe('convertAll filtering', () => {
  function makeIR() {
    const ir = newIR({ claudeHome: '/a', claudeJsonPath: '/b' });
    ir.items.push(
      {
        id: 'mcp:1',
        type: ItemTypes.MCP,
        scope: 'user',
        origin: { file: '/x' },
        name: 'test',
        transport: 'stdio',
        command: 'echo',
        envKeys: [],
      },
      {
        id: 'skill:1',
        type: ItemTypes.SKILL,
        scope: 'user',
        origin: { file: '/x' },
        name: 'sk',
        description: '',
        skillDir: '/tmp/sk',
        droppedFrontmatterKeys: [],
      },
      {
        id: 'cmd:1',
        type: ItemTypes.COMMAND,
        scope: 'user',
        origin: { file: '/x' },
        name: 'cm',
        body: 'hi',
      },
    );
    return ir;
  }

  test('--only filters to specified types', () => {
    const { changes } = convertAll(makeIR(), {
      codexHome: '/tmp',
      agentsSkillsHome: '/tmp/sk',
      only: ['mcp'],
    });
    expect(changes.every((c) => c.path?.includes('config.toml') || false)).toBe(true);
  });

  test('--skip excludes specified types', () => {
    const { changes } = convertAll(makeIR(), {
      codexHome: '/tmp',
      agentsSkillsHome: '/tmp/sk',
      skip: ['mcp'],
    });
    expect(changes.some((c) => c.path?.includes('config.toml'))).toBe(false);
    expect(changes.length).toBeGreaterThan(0);
  });
});
