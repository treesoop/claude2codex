import { mergeToml } from '../../src/applier/toml-merge.js';

describe('mergeToml', () => {
  test('deep-merges new keys into existing TOML', () => {
    const existing = '[mcp_servers.playwright]\ncommand = "npx"\n';
    const incoming = '[mcp_servers.github]\ncommand = "npx"\nargs = ["-y", "@mcp/github"]\n';
    const result = mergeToml(existing, incoming, 'deep-merge');
    expect(result).toContain('playwright');
    expect(result).toContain('github');
  });

  test('deep-merge preserves existing keys on conflict', () => {
    const existing = 'model = "gpt-5"\n';
    const incoming = 'model = "gpt-4"\nsandbox_mode = "workspace-write"\n';
    const result = mergeToml(existing, incoming, 'deep-merge');
    expect(result).toContain('gpt-5');
    expect(result).toContain('sandbox_mode');
  });

  test('overwrite-keys replaces on conflict', () => {
    const existing = 'model = "gpt-5"\n';
    const incoming = 'model = "gpt-4"\n';
    const result = mergeToml(existing, incoming, 'overwrite-keys');
    expect(result).toContain('gpt-4');
  });

  test('merges into empty string', () => {
    const result = mergeToml('', '[features]\nmulti_agent = true\n', 'deep-merge');
    expect(result).toContain('multi_agent');
  });

  test('throws on unparseable existing TOML', () => {
    expect(() => mergeToml('{{bad', 'ok = true', 'deep-merge')).toThrow();
  });
});
