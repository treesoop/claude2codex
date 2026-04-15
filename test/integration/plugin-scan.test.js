import path from 'node:path';
import fs from 'fs-extra';
import { fileURLToPath } from 'node:url';
import { scan } from '../../src/scanner/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureRoot = path.resolve(__dirname, '../fixtures/multi-plugin-setup');

describe('plugin scan (integration, offline)', () => {
  test('detects fake plugin and its codex install hint via local probe', async () => {
    const settings = path.join(fixtureRoot, '.claude', 'settings.json');
    const raw = JSON.parse(await fs.readFile(settings, 'utf8'));
    const targetDir = path.join(
      fixtureRoot,
      '.claude',
      'plugins',
      'cache',
      'fake-marketplace',
      'fake-plugin',
      '1.0.0',
    );
    raw.extraKnownMarketplaces['fake-marketplace'].source.path = targetDir;
    await fs.writeFile(settings, JSON.stringify(raw, null, 2));

    const ir = await scan({
      claudeHome: path.join(fixtureRoot, '.claude'),
      claudeJsonPath: path.join(fixtureRoot, 'home-claude.json'),
      network: false,
      includeProjects: false,
      cacheDir: path.join(fixtureRoot, '.cache'),
    });

    const plugin = ir.items.find((i) => i.type === 'plugin');
    expect(plugin).toBeDefined();
    expect(plugin.name).toBe('fake-plugin');
    expect(plugin.upstreamCodexHint.found).toBe(true);
    expect(plugin.upstreamCodexHint.method).toBe('install-md');

    const skill = ir.items.find((i) => i.type === 'skill' && i.origin.pluginName === 'fake-plugin');
    expect(skill).toBeDefined();
    expect(skill.name).toBe('fake');
  });
});
