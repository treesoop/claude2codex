import { run, createTempSetup, flags } from './helpers.js';
import fs from 'fs-extra';
import path from 'node:path';

describe('claude2codex rollback (e2e)', () => {
  let setup;
  beforeEach(async () => {
    setup = await createTempSetup();
  });
  afterEach(async () => {
    await fs.remove(setup.tmp);
  });

  test('rollback after migrate restores state', () => {
    run(`migrate ${flags(setup)} --yes 2>&1`);
    expect(fs.pathExistsSync(path.join(setup.codexHome, 'config.toml'))).toBe(true);
    run(`rollback --codex-home "${setup.codexHome}" --yes 2>&1`);
  });
});
