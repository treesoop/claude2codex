// test/integration/migrate.test.js
import path from 'node:path';
import os from 'node:os';
import fs from 'fs-extra';
import { fileURLToPath } from 'node:url';
import { scan } from '../../src/scanner/index.js';
import { convertAll } from '../../src/converters/index.js';
import { applyWithSnapshot } from '../../src/applier/apply.js';
import { verifyChanges } from '../../src/applier/verify.js';
import { rollbackFromSnapshot, listSnapshots } from '../../src/applier/snapshot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureRoot = path.resolve(__dirname, '../fixtures/minimal-setup');

describe('full migrate pipeline', () => {
  let workDir, codexHome;

  beforeEach(async () => {
    workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cc2codex-migrate-'));
    codexHome = path.join(workDir, '.codex');
    await fs.ensureDir(codexHome);
  });

  afterEach(async () => {
    await fs.remove(workDir);
  });

  test('scan → convert → apply → verify produces valid codex setup', async () => {
    const ir = await scan({
      claudeHome: path.join(fixtureRoot, '.claude'),
      claudeJsonPath: path.join(fixtureRoot, 'home-claude.json'),
      network: false,
      includeProjects: false,
      cacheDir: path.join(workDir, '.cache'),
    });

    const skillsHome = path.join(workDir, '.agents', 'skills');
    const { changes, losses } = convertAll(ir, { codexHome, agentsSkillsHome: skillsHome });
    expect(changes.length).toBeGreaterThan(0);

    const snapshot = await applyWithSnapshot(changes, { codexHome });
    expect(await fs.pathExists(snapshot.dir)).toBe(true);

    const errors = await verifyChanges(changes);
    expect(errors).toEqual([]);

    expect(await fs.pathExists(path.join(codexHome, 'config.toml'))).toBe(true);
    expect(await fs.pathExists(path.join(codexHome, 'AGENTS.md'))).toBe(true);
  });

  test('rollback restores to pre-migration state', async () => {
    const ir = await scan({
      claudeHome: path.join(fixtureRoot, '.claude'),
      claudeJsonPath: path.join(fixtureRoot, 'home-claude.json'),
      network: false,
      includeProjects: false,
      cacheDir: path.join(workDir, '.cache'),
    });

    const skillsHome = path.join(workDir, '.agents', 'skills');
    const { changes } = convertAll(ir, { codexHome, agentsSkillsHome: skillsHome });
    const snapshot = await applyWithSnapshot(changes, { codexHome });

    expect(await fs.pathExists(path.join(codexHome, 'config.toml'))).toBe(true);

    await rollbackFromSnapshot(snapshot.dir, codexHome);

    const snapshots = await listSnapshots(codexHome);
    const latest = snapshots[0];
    expect(latest.status).toBe('rolled-back');
  });
});
