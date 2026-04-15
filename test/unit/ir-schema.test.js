import { validateIR, newIR, ItemTypes } from '../../src/ir/schema.js';

describe('IR schema', () => {
  test('newIR returns valid empty IR', () => {
    const ir = newIR({ claudeHome: '/home/u/.claude', claudeJsonPath: '/home/u/.claude.json' });
    expect(ir.version).toBe('1');
    expect(ir.items).toEqual([]);
    expect(() => validateIR(ir)).not.toThrow();
  });

  test('rejects item with unknown type', () => {
    const ir = newIR({ claudeHome: '/a', claudeJsonPath: '/b' });
    ir.items.push({ id: 'x', type: 'nope', scope: 'user', origin: { file: '/a' } });
    expect(() => validateIR(ir)).toThrow(/unknown item type/);
  });

  test('rejects project item without projectPath', () => {
    const ir = newIR({ claudeHome: '/a', claudeJsonPath: '/b' });
    ir.items.push({
      id: 'x',
      type: ItemTypes.MCP,
      scope: 'project',
      origin: { file: '/a' },
      name: 'x',
      transport: 'stdio',
      envKeys: [],
    });
    expect(() => validateIR(ir)).toThrow(/projectPath required/);
  });

  test('rejects mcp item leaking env values', () => {
    const ir = newIR({ claudeHome: '/a', claudeJsonPath: '/b' });
    ir.items.push({
      id: 'x',
      type: ItemTypes.MCP,
      scope: 'user',
      origin: { file: '/a' },
      name: 'x',
      transport: 'stdio',
      envKeys: ['K'],
      env: { K: 'secret' },
    });
    expect(() => validateIR(ir)).toThrow(/env values must not appear/);
  });
});
