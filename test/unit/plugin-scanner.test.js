import { resolvePluginSource } from '../../src/scanner/plugin-scanner.js';

describe('resolvePluginSource', () => {
  test('github source from marketplace', () => {
    const marketplace = {
      source: { source: 'github', repo: 'obra/superpowers' },
    };
    expect(resolvePluginSource(marketplace)).toEqual({
      type: 'github',
      owner: 'obra',
      repo: 'superpowers',
    });
  });

  test('git URL source', () => {
    expect(
      resolvePluginSource({ source: { source: 'git', url: 'https://example.com/x.git' } }),
    ).toEqual({ type: 'git', url: 'https://example.com/x.git' });
  });

  test('local directory source', () => {
    expect(resolvePluginSource({ source: { source: 'directory', path: '/tmp/plug' } })).toEqual({
      type: 'directory',
      path: '/tmp/plug',
    });
  });

  test('unknown source returns null', () => {
    expect(resolvePluginSource({ source: { source: 'weird' } })).toBeNull();
  });
});
