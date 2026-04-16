import { run, createTempSetup, flags } from './helpers.js';
import fs from 'fs-extra';
import path from 'node:path';

describe('claude2codex migrate (e2e)', () => {
  let setup;
  beforeEach(async () => {
    setup = await createTempSetup();
  });
  afterEach(async () => {
    await fs.remove(setup.tmp);
  });

  test('migrate --yes creates codex config and snapshot', () => {
    const output = run(`migrate ${flags(setup)} --yes 2>&1`);
    expect(output).toContain('change');
    expect(fs.pathExistsSync(path.join(setup.codexHome, 'config.toml'))).toBe(true);
  });
});
