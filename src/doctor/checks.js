import fs from 'fs-extra';
import path from 'node:path';
import TOML from '@iarna/toml';
import { expandHome } from '../utils/path-resolver.js';
import { listSnapshots } from '../applier/snapshot.js';

export async function runDoctorChecks({ codexHome } = {}) {
  const home = codexHome || expandHome('~/.codex');
  const results = [];

  const configPath = path.join(home, 'config.toml');
  if (await fs.pathExists(configPath)) {
    try {
      TOML.parse(await fs.readFile(configPath, 'utf8'));
      results.push({ check: 'config.toml parses', ok: true });
    } catch (e) {
      results.push({ check: 'config.toml parses', ok: false, error: e.message });
    }
  } else {
    results.push({ check: 'config.toml exists', ok: false, error: 'not found' });
  }

  const skillsDir = expandHome('~/.agents/skills');
  if (await fs.pathExists(skillsDir)) {
    const skills = await fs.readdir(skillsDir).catch(() => []);
    results.push({ check: `skills readable (${skills.length})`, ok: true });
  } else {
    results.push({ check: 'skills dir exists', ok: false, error: 'not found' });
  }

  const promptsDir = path.join(home, 'prompts');
  if (await fs.pathExists(promptsDir)) {
    const prompts = await fs.readdir(promptsDir).catch(() => []);
    results.push({ check: `prompts readable (${prompts.length})`, ok: true });
  }

  const snapshots = await listSnapshots(home);
  results.push({ check: `snapshots (${snapshots.length})`, ok: true });

  try {
    const { execSync } = await import('node:child_process');
    const ver = execSync('codex --version 2>&1', { encoding: 'utf8', timeout: 5000 }).trim();
    results.push({ check: `codex binary (${ver})`, ok: true });
  } catch {
    results.push({ check: 'codex binary', ok: false, error: 'not found on PATH' });
  }

  return results;
}
