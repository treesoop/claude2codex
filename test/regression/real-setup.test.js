import path from 'node:path';
import fs from 'fs-extra';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.resolve(__dirname, '../fixtures/real-anon/anonymized-ir.json');

describe('real-setup regression', () => {
  test('anonymized IR has expected item types', async () => {
    const ir = JSON.parse(await fs.readFile(fixturePath, 'utf8'));
    const types = new Set(ir.items.map((i) => i.type));
    expect(types.has('mcp')).toBe(true);
    expect(types.has('skill')).toBe(true);
    expect(types.has('plugin')).toBe(true);
    expect(types.has('setting')).toBe(true);
  });

  test('no real paths leaked in anonymized IR', async () => {
    const content = await fs.readFile(fixturePath, 'utf8');
    expect(content).not.toContain('/Users/');
    expect(content).not.toContain('/home/');
  });

  test('no real secrets in envKeys', async () => {
    const ir = JSON.parse(await fs.readFile(fixturePath, 'utf8'));
    for (const item of ir.items) {
      if (item.envKeys) {
        for (const k of item.envKeys) {
          expect(k).toMatch(/^SECRET_\d+$/);
        }
      }
    }
  });
});
