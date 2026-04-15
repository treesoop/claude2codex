import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan } from '../../src/scanner/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.resolve(__dirname, '../fixtures/minimal-setup');

describe('scan (integration)', () => {
  test('produces IR with expected item types from fixture', async () => {
    const ir = await scan({
      claudeHome: path.join(fixture, '.claude'),
      claudeJsonPath: path.join(fixture, 'home-claude.json'),
      includeProjects: false,
      network: false,
      cacheDir: path.join(fixture, '.cache'),
    });

    expect(ir.version).toBe('1');
    const types = new Set(ir.items.map((i) => i.type));
    expect(types.has('mcp')).toBe(true);
    expect(types.has('skill')).toBe(true);
    expect(types.has('command')).toBe(true);
    expect(types.has('agent')).toBe(true);
    expect(types.has('claude-md')).toBe(true);
    expect(types.has('setting')).toBe(true);

    const skill = ir.items.find((i) => i.type === 'skill');
    expect(skill.name).toBe('sample');
    expect(skill.droppedFrontmatterKeys).toContain('allowed-tools');

    const claudeMd = ir.items.find((i) => i.type === 'claude-md');
    expect(claudeMd.references.some((r) => r.endsWith('profile.md'))).toBe(true);
  });
});
