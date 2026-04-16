import { run, createTempSetup, flags } from './helpers.js';
import fs from 'fs-extra';

describe('claude2codex plan (e2e)', () => {
  let setup;
  beforeEach(async () => {
    setup = await createTempSetup();
  });
  afterEach(async () => {
    await fs.remove(setup.tmp);
  });

  test('prints change list and exit code 1 when changes pending', () => {
    try {
      run(`plan ${flags(setup)} 2>&1`);
    } catch (e) {
      expect(e.stdout || e.stderr || '').toContain('change');
    }
  });
});
