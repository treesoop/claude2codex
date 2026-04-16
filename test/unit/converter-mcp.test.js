import { mcpConverter } from '../../src/converters/mcp.js';

describe('mcp converter', () => {
  const ctx = { codexHome: '/tmp/codex', agentsSkillsHome: '/tmp/skills', mergeMode: 'merge' };

  test('stdio server emits config.toml merge', () => {
    const item = {
      id: 'mcp:user:playwright',
      type: 'mcp',
      scope: 'user',
      origin: { file: '/x' },
      name: 'playwright',
      transport: 'stdio',
      command: 'npx',
      args: ['-y', '@playwright/mcp'],
      envKeys: ['PW_TOKEN'],
    };
    const result = mcpConverter.convert(item, ctx);
    expect(result).toHaveLength(1);
    expect(result[0].op).toBe('merge');
    expect(result[0].path).toBe('/tmp/codex/config.toml');
    expect(result[0].format).toBe('toml');
    expect(result[0].content).toContain('[mcp_servers.playwright]');
    expect(result[0].content).toContain('command = "npx"');
  });

  test('http server emits url and bearer_token_env_var', () => {
    const item = {
      id: 'mcp:user:linear',
      type: 'mcp',
      scope: 'user',
      origin: { file: '/x' },
      name: 'linear',
      transport: 'http',
      url: 'https://mcp.linear.app',
      envKeys: ['LINEAR_TOKEN'],
    };
    const result = mcpConverter.convert(item, ctx);
    expect(result[0].content).toContain('url = "https://mcp.linear.app"');
    expect(result[0].content).toContain('bearer_token_env_var = "LINEAR_TOKEN"');
  });

  test('project-scope writes to project config.toml', () => {
    const item = {
      id: 'mcp:project:news',
      type: 'mcp',
      scope: 'project',
      projectPath: '/proj',
      origin: { file: '/x' },
      name: 'news',
      transport: 'stdio',
      command: 'node',
      envKeys: [],
    };
    const result = mcpConverter.convert(item, ctx);
    expect(result[0].path).toBe('/proj/.codex/config.toml');
  });
});
