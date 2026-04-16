import { execSync } from 'node:child_process';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

const BIN = path.resolve('bin/claude2codex.js');

export function run(args, { env } = {}) {
  return execSync(`node ${BIN} ${args}`, {
    encoding: 'utf8',
    timeout: 30_000,
    env: { ...process.env, ...env },
    cwd: process.cwd(),
  });
}

export async function createTempSetup() {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'claude2codex-e2e-'));
  const claudeHome = path.join(tmp, '.claude');
  const codexHome = path.join(tmp, '.codex');
  await fs.ensureDir(path.join(claudeHome, 'skills', 'demo'));
  await fs.writeFile(
    path.join(claudeHome, 'skills', 'demo', 'SKILL.md'),
    '---\nname: demo\ndescription: demo\n---\nbody',
  );
  await fs.writeFile(
    path.join(claudeHome, 'settings.json'),
    '{"enabledPlugins":{},"extraKnownMarketplaces":{}}',
  );
  const claudeJson = path.join(tmp, '.claude.json');
  await fs.writeFile(
    claudeJson,
    '{"projects":{},"mcpServers":{"test":{"command":"echo","env":{"TOKEN":"x"}}}}',
  );
  return { tmp, claudeHome, codexHome, claudeJson };
}

export function flags({ claudeHome, claudeJson, codexHome }) {
  return `--claude-home "${claudeHome}" --claude-json "${claudeJson}" --codex-home "${codexHome}" --no-network --no-projects`;
}
