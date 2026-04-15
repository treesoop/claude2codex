import { parseMcpServers } from '../../src/scanner/mcp-parser.js';

describe('parseMcpServers', () => {
  test('stdio server with env', () => {
    const items = parseMcpServers(
      {
        github: {
          command: 'npx',
          args: ['-y', '@modelcontextprotocol/server-github'],
          env: { GITHUB_TOKEN: 'abc' },
        },
      },
      { scope: 'user', originFile: '/tmp/.mcp.json' },
    );
    expect(items).toHaveLength(1);
    const it = items[0];
    expect(it.type).toBe('mcp');
    expect(it.name).toBe('github');
    expect(it.transport).toBe('stdio');
    expect(it.command).toBe('npx');
    expect(it.envKeys).toEqual(['GITHUB_TOKEN']);
    expect(it.env).toBeUndefined();
  });

  test('http server with bearer token env', () => {
    const items = parseMcpServers(
      { linear: { type: 'http', url: 'https://mcp.linear.app', bearerTokenEnvVar: 'LINEAR' } },
      { scope: 'user', originFile: '/tmp/.mcp.json' },
    );
    expect(items[0].transport).toBe('http');
    expect(items[0].url).toBe('https://mcp.linear.app');
    expect(items[0].envKeys).toEqual(['LINEAR']);
  });

  test('project scope attaches projectPath', () => {
    const items = parseMcpServers(
      { p: { command: 'p' } },
      { scope: 'project', originFile: '/proj/.mcp.json', projectPath: '/proj' },
    );
    expect(items[0].scope).toBe('project');
    expect(items[0].projectPath).toBe('/proj');
  });

  test('ignores empty map', () => {
    expect(parseMcpServers({}, { scope: 'user', originFile: '/x' })).toEqual([]);
  });
});
