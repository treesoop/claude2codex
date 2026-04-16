# cc2codex Plan 1 — Foundation + Scanner

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the project skeleton, IR schema, scanning pipeline, and a working `cc2codex scan` command that reads `~/.claude` (user + project scope) and writes a validated IR JSON file.

**Architecture:** Plain Node.js (20+, ESM) with JSDoc types. Scanner reads files only, emits IR JSON. Upstream plugin inspection uses the GitHub raw+tree API with a local 7-day filesystem cache. Tests live alongside source as Jest specs; fixtures are real-looking `.claude` directories under `test/fixtures/`.

**Tech Stack:** Node.js 20+, ESM, commander, gray-matter, fs-extra, proper-lockfile, pino, jest. No TypeScript in Plan 1 (JSDoc typing only) — reduces build ceremony; a later plan may migrate.

**End state after Plan 1:** Running `cc2codex scan` on a real Claude Code setup produces `~/.cc2codex/last-scan.json` containing every MCP server, skill, command, agent, plugin, hook, permission, setting, CLAUDE.md entry and unknown file, with plugin upstream hints resolved. No Codex files are touched yet; converters and applier are Plan 2.

**Workspace:** `~/code/cc2codex` (new repo, initialized in Task 1.1). All paths below are relative to that repo root.

---

## File Structure

```
cc2codex/
├── bin/cc2codex.js                 CLI entry (shebang → src/cli.js)
├── src/
│   ├── cli.js                      commander wiring, scan subcommand
│   ├── utils/
│   │   ├── logger.js               pino wrapper with --verbose flag
│   │   ├── path-resolver.js        ~, $HOME, realpath, symlink loop
│   │   ├── atomic-write.js         tmpfile → rename
│   │   └── lockfile.js             proper-lockfile wrapper
│   ├── ir/
│   │   ├── schema.js               Item type tags + JSDoc types + validator
│   │   └── assemble.js             merge scanner outputs into one IR
│   ├── scanner/
│   │   ├── index.js                orchestrator (user + project + plugins)
│   │   ├── user-scope.js           ~/.claude, ~/.claude.json
│   │   ├── project-scope.js        per-project walks
│   │   ├── plugin-scanner.js       plugin cache walk + upstream probe
│   │   ├── claude-md-parser.js     CLAUDE.md + pointer extraction
│   │   ├── mcp-parser.js           normalize McpItem from mcpServers map
│   │   ├── skill-parser.js         SKILL.md frontmatter + body
│   │   ├── command-parser.js       commands/*.md
│   │   ├── agent-parser.js         agents/*.md
│   │   └── settings-parser.js      CC settings → SettingItem[] + derived
│   ├── upstream/
│   │   ├── github-fetch.js         raw + tree API over global fetch
│   │   ├── codex-hints.js          probe rules (.codex/, AGENTS.md, README)
│   │   ├── local-probe.js          filesystem probe for directory sources
│   │   └── cache.js                ~/.cc2codex/cache layer with TTL
│   └── index.js                    public entry for tests
├── test/
│   ├── fixtures/
│   │   ├── minimal-setup/          smallest valid ~/.claude tree
│   │   ├── multi-plugin-setup/     8-plugin setup modeled after Dion's
│   │   └── upstream-repos/
│   │       ├── obra-superpowers/
│   │       │   └── .codex/INSTALL.md
│   │       └── no-hint-repo/
│   ├── unit/
│   │   ├── path-resolver.test.js
│   │   ├── atomic-write.test.js
│   │   ├── claude-md-parser.test.js
│   │   ├── mcp-parser.test.js
│   │   ├── skill-parser.test.js
│   │   ├── codex-hints.test.js
│   │   ├── ir-schema.test.js
│   │   └── plugin-scanner.test.js
│   └── integration/
│       └── scan.test.js            fixture → IR snapshot
├── package.json
├── .eslintrc.json
├── .prettierrc.json
├── jest.config.js
├── .gitignore
└── README.md
```

---

## Task 1.1: Initialize repo

**Files:**
- Create: `package.json`, `.gitignore`, `README.md`, `.editorconfig`

- [ ] **Step 1: Initialize repo**

```bash
mkdir -p ~/code/cc2codex && cd ~/code/cc2codex
git init -b main
```

- [ ] **Step 2: Write `package.json`**

```json
{
  "name": "cc2codex",
  "version": "0.1.0-alpha.0",
  "description": "Universal migration tool from Claude Code to OpenAI Codex CLI",
  "type": "module",
  "bin": { "cc2codex": "./bin/cc2codex.js" },
  "engines": { "node": ">=20" },
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "lint": "eslint src test",
    "format": "prettier --write src test",
    "cc2codex": "node bin/cc2codex.js"
  },
  "dependencies": {
    "commander": "^12.1.0",
    "fs-extra": "^11.2.0",
    "gray-matter": "^4.0.3",
    "pino": "^9.5.0",
    "pino-pretty": "^11.3.0",
    "proper-lockfile": "^4.1.2"
  },
  "devDependencies": {
    "@types/jest": "^29.5.14",
    "eslint": "^9.15.0",
    "jest": "^29.7.0",
    "prettier": "^3.4.0"
  }
}
```

- [ ] **Step 3: Write `.gitignore`**

```
node_modules/
coverage/
.DS_Store
*.log
.cc2codex/
test/fixtures/**/out/
```

- [ ] **Step 4: Write `README.md` (one paragraph stub)**

```markdown
# cc2codex

Universal migration tool from Claude Code to OpenAI Codex CLI. Currently in pre-alpha. See `docs/superpowers/specs/` for the design and `docs/superpowers/plans/` for implementation plans.
```

- [ ] **Step 5: Install dependencies**

```bash
npm install
```

Expected: installs without errors, `node_modules/` appears.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json .gitignore README.md
git commit -m "chore: initialize cc2codex repo"
```

---

## Task 1.2: Configure tooling

**Files:**
- Create: `jest.config.js`, `.eslintrc.json`, `.prettierrc.json`

- [ ] **Step 1: Write `jest.config.js`**

```js
export default {
  testEnvironment: 'node',
  testMatch: ['**/test/**/*.test.js'],
  transform: {},
  collectCoverageFrom: ['src/**/*.js'],
  coverageThreshold: {
    global: { branches: 70, functions: 80, lines: 80, statements: 80 }
  }
};
```

- [ ] **Step 2: Write `.eslintrc.json`**

```json
{
  "env": { "node": true, "es2022": true, "jest": true },
  "extends": ["eslint:recommended"],
  "parserOptions": { "ecmaVersion": 2022, "sourceType": "module" },
  "rules": {
    "no-unused-vars": ["error", { "argsIgnorePattern": "^_" }],
    "no-console": "off"
  }
}
```

- [ ] **Step 3: Write `.prettierrc.json`**

```json
{ "semi": true, "singleQuote": true, "printWidth": 100, "trailingComma": "all" }
```

- [ ] **Step 4: Sanity-check jest**

```bash
npx jest --listTests
```

Expected: empty list, no errors.

- [ ] **Step 5: Commit**

```bash
git add jest.config.js .eslintrc.json .prettierrc.json
git commit -m "chore: configure jest, eslint, prettier"
```

---

## Task 1.3: Directory skeleton + CLI stub

**Files:**
- Create: `bin/cc2codex.js`, `src/cli.js`, `src/index.js`, `src/utils/logger.js`

- [ ] **Step 1: Write `src/utils/logger.js`**

```js
import pino from 'pino';

const isTTY = process.stdout.isTTY;

export function createLogger({ verbose = false } = {}) {
  return pino({
    level: verbose ? 'debug' : 'info',
    transport: isTTY
      ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
      : undefined,
  });
}

export const logger = createLogger();
```

- [ ] **Step 2: Write `src/cli.js`**

```js
import { Command } from 'commander';
import { createLogger } from './utils/logger.js';

export function buildCli() {
  const program = new Command();
  program
    .name('cc2codex')
    .description('Universal migration tool from Claude Code to Codex CLI')
    .version('0.1.0-alpha.0')
    .option('-v, --verbose', 'enable verbose logging', false);

  program
    .command('scan')
    .description('scan the Claude Code setup and emit IR JSON')
    .action(() => {
      const log = createLogger({ verbose: program.opts().verbose });
      log.info('cc2codex scan — not yet implemented');
    });

  return program;
}

export async function main(argv) {
  const program = buildCli();
  await program.parseAsync(argv);
}
```

- [ ] **Step 3: Write `bin/cc2codex.js`**

```js
#!/usr/bin/env node
import { main } from '../src/cli.js';
main(process.argv).catch((err) => {
  console.error(err.stack || err.message);
  process.exit(1);
});
```

- [ ] **Step 4: Write `src/index.js`**

```js
export { main, buildCli } from './cli.js';
```

- [ ] **Step 5: Smoke test the CLI**

```bash
chmod +x bin/cc2codex.js
node bin/cc2codex.js --version
node bin/cc2codex.js scan
```

Expected: prints `0.1.0-alpha.0`, then `cc2codex scan — not yet implemented`.

- [ ] **Step 6: Commit**

```bash
git add bin src
git commit -m "feat: cli skeleton with stub scan command"
```

---

## Task 1.4: `path-resolver` utility

**Files:**
- Create: `src/utils/path-resolver.js`
- Test: `test/unit/path-resolver.test.js`

- [ ] **Step 1: Write failing tests**

```js
// test/unit/path-resolver.test.js
import { expandHome, resolveRealPath, safeRelative } from '../../src/utils/path-resolver.js';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const HOME = os.homedir();

describe('path-resolver', () => {
  test('expandHome rewrites leading ~', () => {
    expect(expandHome('~/foo')).toBe(path.join(HOME, 'foo'));
    expect(expandHome('~')).toBe(HOME);
    expect(expandHome('/abs')).toBe('/abs');
    expect(expandHome('rel')).toBe('rel');
  });

  test('resolveRealPath normalizes and resolves symlinks', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pr-'));
    const real = path.join(tmp, 'real.txt');
    const link = path.join(tmp, 'link.txt');
    await fs.writeFile(real, 'x');
    await fs.symlink(real, link);
    expect(await resolveRealPath(link)).toBe(await fs.realpath(real));
    await fs.remove(tmp);
  });

  test('resolveRealPath returns null on missing path', async () => {
    expect(await resolveRealPath('/definitely/not/here')).toBeNull();
  });

  test('safeRelative stays within base', () => {
    expect(safeRelative('/a/b', '/a/b/c')).toBe('c');
    expect(() => safeRelative('/a/b', '/a/other')).toThrow(/escapes/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx jest test/unit/path-resolver.test.js
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/utils/path-resolver.js`**

```js
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const HOME = os.homedir();

export function expandHome(p) {
  if (p === '~') return HOME;
  if (p.startsWith('~/')) return path.join(HOME, p.slice(2));
  return p;
}

export async function resolveRealPath(p) {
  try {
    return await fs.realpath(expandHome(p));
  } catch {
    return null;
  }
}

export function safeRelative(base, target) {
  const rel = path.relative(path.resolve(base), path.resolve(target));
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`path ${target} escapes base ${base}`);
  }
  return rel;
}
```

- [ ] **Step 4: Run tests**

```bash
npx jest test/unit/path-resolver.test.js
```

Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/utils/path-resolver.js test/unit/path-resolver.test.js
git commit -m "feat: path-resolver utility with home expansion and symlink realpath"
```

---

## Task 1.5: `atomic-write` and `lockfile`

**Files:**
- Create: `src/utils/atomic-write.js`, `src/utils/lockfile.js`
- Test: `test/unit/atomic-write.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/atomic-write.test.js
import { atomicWriteFile } from '../../src/utils/atomic-write.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('atomicWriteFile', () => {
  test('writes full content via temp rename', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'aw-'));
    const target = path.join(tmp, 'file.txt');
    await atomicWriteFile(target, 'hello');
    expect(await fs.readFile(target, 'utf8')).toBe('hello');
    const siblings = await fs.readdir(tmp);
    expect(siblings).toEqual(['file.txt']); // temp file cleaned up
    await fs.remove(tmp);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx jest test/unit/atomic-write.test.js
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/utils/atomic-write.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export async function atomicWriteFile(target, content, { mode } = {}) {
  const dir = path.dirname(target);
  await fs.ensureDir(dir);
  const tmp = path.join(dir, `.${path.basename(target)}.${randomBytes(4).toString('hex')}.tmp`);
  try {
    await fs.writeFile(tmp, content, mode ? { mode } : undefined);
    await fs.rename(tmp, target);
  } catch (err) {
    await fs.remove(tmp).catch(() => {});
    throw err;
  }
}
```

- [ ] **Step 4: Implement `src/utils/lockfile.js`**

```js
import lockfile from 'proper-lockfile';
import fs from 'fs-extra';
import path from 'node:path';

export async function withLock(lockPath, fn) {
  await fs.ensureFile(lockPath);
  const release = await lockfile.lock(lockPath, { retries: 0, stale: 30_000 });
  try {
    return await fn();
  } finally {
    await release();
  }
}
```

- [ ] **Step 5: Run test**

```bash
npx jest test/unit/atomic-write.test.js
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/utils/atomic-write.js src/utils/lockfile.js test/unit/atomic-write.test.js
git commit -m "feat: atomic-write and lockfile utilities"
```

---

## Task 2.1: IR schema and validator

**Files:**
- Create: `src/ir/schema.js`, `src/ir/assemble.js`
- Test: `test/unit/ir-schema.test.js`

- [ ] **Step 1: Write failing tests**

```js
// test/unit/ir-schema.test.js
import { validateIR, newIR, ItemTypes } from '../../src/ir/schema.js';

describe('IR schema', () => {
  test('newIR returns valid empty IR', () => {
    const ir = newIR({ claudeHome: '/home/u/.claude', claudeJsonPath: '/home/u/.claude.json' });
    expect(ir.version).toBe('1');
    expect(ir.items).toEqual([]);
    expect(() => validateIR(ir)).not.toThrow();
  });

  test('rejects item with unknown type', () => {
    const ir = newIR({ claudeHome: '/a', claudeJsonPath: '/b' });
    ir.items.push({ id: 'x', type: 'nope', scope: 'user', origin: { file: '/a' } });
    expect(() => validateIR(ir)).toThrow(/unknown item type/);
  });

  test('rejects project item without projectPath', () => {
    const ir = newIR({ claudeHome: '/a', claudeJsonPath: '/b' });
    ir.items.push({
      id: 'x',
      type: ItemTypes.MCP,
      scope: 'project',
      origin: { file: '/a' },
      name: 'x',
      transport: 'stdio',
      envKeys: [],
    });
    expect(() => validateIR(ir)).toThrow(/projectPath required/);
  });

  test('rejects mcp item leaking env values', () => {
    const ir = newIR({ claudeHome: '/a', claudeJsonPath: '/b' });
    ir.items.push({
      id: 'x',
      type: ItemTypes.MCP,
      scope: 'user',
      origin: { file: '/a' },
      name: 'x',
      transport: 'stdio',
      envKeys: ['K'],
      env: { K: 'secret' },
    });
    expect(() => validateIR(ir)).toThrow(/env values must not appear/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx jest test/unit/ir-schema.test.js
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/ir/schema.js`**

```js
export const ItemTypes = Object.freeze({
  MCP: 'mcp',
  SKILL: 'skill',
  COMMAND: 'command',
  AGENT: 'agent',
  CLAUDE_MD: 'claude-md',
  HOOK: 'hook',
  PERMISSION: 'permission',
  PLUGIN: 'plugin',
  SETTING: 'setting',
  UNKNOWN: 'unknown',
});

const KNOWN = new Set(Object.values(ItemTypes));

export function newIR({ claudeHome, claudeJsonPath }) {
  return {
    version: '1',
    scannedAt: new Date().toISOString(),
    source: { claudeHome, claudeJsonPath },
    items: [],
    warnings: [],
  };
}

export function validateIR(ir) {
  if (ir.version !== '1') throw new Error('ir.version must be "1"');
  if (!Array.isArray(ir.items)) throw new Error('ir.items must be an array');
  if (!Array.isArray(ir.warnings)) throw new Error('ir.warnings must be an array');
  for (const item of ir.items) validateItem(item);
  return ir;
}

function validateItem(item) {
  if (!item || typeof item !== 'object') throw new Error('item must be object');
  if (!KNOWN.has(item.type)) throw new Error(`unknown item type: ${item.type}`);
  if (!item.id) throw new Error('item.id required');
  if (item.scope !== 'user' && item.scope !== 'project') {
    throw new Error(`invalid scope: ${item.scope}`);
  }
  if (item.scope === 'project' && !item.projectPath) {
    throw new Error('projectPath required when scope=project');
  }
  if (!item.origin || typeof item.origin.file !== 'string') {
    throw new Error('origin.file required');
  }
  if (item.type === ItemTypes.MCP && item.env && Object.keys(item.env).length > 0) {
    throw new Error('env values must not appear in IR — use envKeys');
  }
}

export function stableId(parts) {
  return parts.filter(Boolean).join(':');
}
```

- [ ] **Step 4: Implement `src/ir/assemble.js`**

```js
import { newIR, validateIR } from './schema.js';

export function assembleIR({ source, parts }) {
  const ir = newIR(source);
  for (const part of parts) {
    if (part?.items) ir.items.push(...part.items);
    if (part?.warnings) ir.warnings.push(...part.warnings);
  }
  validateIR(ir);
  return ir;
}
```

- [ ] **Step 5: Run tests**

```bash
npx jest test/unit/ir-schema.test.js
```

Expected: PASS (4 tests).

- [ ] **Step 6: Commit**

```bash
git add src/ir test/unit/ir-schema.test.js
git commit -m "feat: IR schema with validation and stable ids"
```

---

## Task 3.1: `claude-md-parser`

**Files:**
- Create: `src/scanner/claude-md-parser.js`
- Test: `test/unit/claude-md-parser.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/claude-md-parser.test.js
import { parseClaudeMd } from '../../src/scanner/claude-md-parser.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('parseClaudeMd', () => {
  test('extracts referenced .md files that exist', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cmd-'));
    await fs.writeFile(path.join(tmp, 'user_profile.md'), '# profile');
    await fs.writeFile(path.join(tmp, 'playwright-rule.md'), 'rule');
    const content = [
      '# Rules',
      '- See [user profile](./user_profile.md)',
      '- playwright rules live in `playwright-rule.md`',
      '- missing file: [ghost](./ghost.md)',
    ].join('\n');
    const result = await parseClaudeMd(content, tmp);
    expect(result.content).toBe(content);
    expect(result.references.sort()).toEqual(
      [path.join(tmp, 'playwright-rule.md'), path.join(tmp, 'user_profile.md')].sort(),
    );
    await fs.remove(tmp);
  });

  test('ignores non-md references', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cmd-'));
    const content = 'see [image](./img.png)';
    const r = await parseClaudeMd(content, tmp);
    expect(r.references).toEqual([]);
    await fs.remove(tmp);
  });
});
```

- [ ] **Step 2: Run test**

```bash
npx jest test/unit/claude-md-parser.test.js
```

Expected: FAIL.

- [ ] **Step 3: Implement `src/scanner/claude-md-parser.js`**

```js
import path from 'node:path';
import fs from 'fs-extra';

const MD_REF = /(?:\[[^\]]*]\(([^)\s]+\.md)\))|(?:`([^`]+\.md)`)|(?:@([\w./-]+\.md))/g;

export async function parseClaudeMd(content, baseDir) {
  const found = new Set();
  let m;
  while ((m = MD_REF.exec(content)) !== null) {
    const ref = m[1] || m[2] || m[3];
    if (!ref) continue;
    const abs = path.resolve(baseDir, ref);
    if (await fs.pathExists(abs)) found.add(abs);
  }
  return { content, references: [...found] };
}
```

- [ ] **Step 4: Run tests**

```bash
npx jest test/unit/claude-md-parser.test.js
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/scanner/claude-md-parser.js test/unit/claude-md-parser.test.js
git commit -m "feat: claude-md-parser with pointer reference extraction"
```

---

## Task 3.2: `mcp-parser`

**Files:**
- Create: `src/scanner/mcp-parser.js`
- Test: `test/unit/mcp-parser.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/mcp-parser.test.js
import { parseMcpServers } from '../../src/scanner/mcp-parser.js';

describe('parseMcpServers', () => {
  test('stdio server with env', () => {
    const items = parseMcpServers(
      {
        github: {
          command: 'npx',
          args: ['-y', '@modelcontextprotocol/server-github'],
          env: { GITHUB_TOKEN: 'abc' },
        },
      },
      { scope: 'user', originFile: '/tmp/.mcp.json' },
    );
    expect(items).toHaveLength(1);
    const it = items[0];
    expect(it.type).toBe('mcp');
    expect(it.name).toBe('github');
    expect(it.transport).toBe('stdio');
    expect(it.command).toBe('npx');
    expect(it.envKeys).toEqual(['GITHUB_TOKEN']);
    expect(it.env).toBeUndefined();
  });

  test('http server with bearer token env', () => {
    const items = parseMcpServers(
      { linear: { type: 'http', url: 'https://mcp.linear.app', bearerTokenEnvVar: 'LINEAR' } },
      { scope: 'user', originFile: '/tmp/.mcp.json' },
    );
    expect(items[0].transport).toBe('http');
    expect(items[0].url).toBe('https://mcp.linear.app');
    expect(items[0].envKeys).toEqual(['LINEAR']);
  });

  test('project scope attaches projectPath', () => {
    const items = parseMcpServers(
      { p: { command: 'p' } },
      { scope: 'project', originFile: '/proj/.mcp.json', projectPath: '/proj' },
    );
    expect(items[0].scope).toBe('project');
    expect(items[0].projectPath).toBe('/proj');
  });

  test('ignores empty map', () => {
    expect(parseMcpServers({}, { scope: 'user', originFile: '/x' })).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test**

```bash
npx jest test/unit/mcp-parser.test.js
```

Expected: FAIL.

- [ ] **Step 3: Implement `src/scanner/mcp-parser.js`**

```js
import { ItemTypes, stableId } from '../ir/schema.js';

export function parseMcpServers(mcpServers, { scope, originFile, projectPath, pluginName } = {}) {
  if (!mcpServers || typeof mcpServers !== 'object') return [];
  const items = [];
  for (const [name, raw] of Object.entries(mcpServers)) {
    if (!raw || typeof raw !== 'object') continue;
    const transport = raw.type === 'http' || raw.type === 'sse' ? raw.type : 'stdio';
    const envKeys = raw.env ? Object.keys(raw.env) : [];
    if (raw.bearerTokenEnvVar) envKeys.push(raw.bearerTokenEnvVar);

    const item = {
      id: stableId(['mcp', scope, projectPath || pluginName || 'user', name]),
      type: ItemTypes.MCP,
      scope,
      origin: { file: originFile, pluginName },
      name,
      transport,
      envKeys,
    };
    if (projectPath) item.projectPath = projectPath;
    if (transport === 'stdio') {
      if (raw.command) item.command = raw.command;
      if (Array.isArray(raw.args)) item.args = raw.args;
    } else {
      if (raw.url) item.url = raw.url;
      if (raw.headers) item.headers = raw.headers;
    }
    items.push(item);
  }
  return items;
}
```

- [ ] **Step 4: Run tests**

```bash
npx jest test/unit/mcp-parser.test.js
```

Expected: PASS (4).

- [ ] **Step 5: Commit**

```bash
git add src/scanner/mcp-parser.js test/unit/mcp-parser.test.js
git commit -m "feat: mcp-parser producing IR items with envKeys only"
```

---

## Task 3.3: `skill-parser` + `command-parser` + `agent-parser`

**Files:**
- Create: `src/scanner/skill-parser.js`, `src/scanner/command-parser.js`, `src/scanner/agent-parser.js`
- Test: `test/unit/skill-parser.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/skill-parser.test.js
import { parseSkillsDir } from '../../src/scanner/skill-parser.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('parseSkillsDir', () => {
  test('loads SKILL.md frontmatter and lists extra files', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'sk-'));
    const dir = path.join(tmp, 'my-skill');
    await fs.ensureDir(dir);
    await fs.writeFile(
      path.join(dir, 'SKILL.md'),
      '---\nname: my-skill\ndescription: does things\nallowed-tools: [Bash]\n---\nbody',
    );
    await fs.writeFile(path.join(dir, 'helper.md'), 'extra');
    const items = await parseSkillsDir(tmp, { scope: 'user' });
    expect(items).toHaveLength(1);
    expect(items[0].name).toBe('my-skill');
    expect(items[0].description).toBe('does things');
    expect(items[0].droppedFrontmatterKeys).toContain('allowed-tools');
    expect(items[0].skillDir).toBe(dir);
    await fs.remove(tmp);
  });

  test('skips non-skill directories', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'sk-'));
    await fs.ensureDir(path.join(tmp, 'not-a-skill'));
    const items = await parseSkillsDir(tmp, { scope: 'user' });
    expect(items).toEqual([]);
    await fs.remove(tmp);
  });
});
```

- [ ] **Step 2: Run test**

```bash
npx jest test/unit/skill-parser.test.js
```

Expected: FAIL.

- [ ] **Step 3: Implement `src/scanner/skill-parser.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import matter from 'gray-matter';
import { ItemTypes, stableId } from '../ir/schema.js';

const CC_ONLY_KEYS = new Set([
  'allowed-tools',
  'disable-model-invocation',
  'context',
  'paths',
  'hooks',
  'agent',
  'model',
  'effort',
]);

export async function parseSkillsDir(dir, { scope, projectPath, pluginName, originFile } = {}) {
  if (!(await fs.pathExists(dir))) return [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const items = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillDir = path.join(dir, entry.name);
    const skillMd = path.join(skillDir, 'SKILL.md');
    if (!(await fs.pathExists(skillMd))) continue;
    const raw = await fs.readFile(skillMd, 'utf8');
    const { data } = matter(raw);
    const dropped = Object.keys(data).filter((k) => CC_ONLY_KEYS.has(k));
    const item = {
      id: stableId(['skill', scope, pluginName || projectPath || 'user', entry.name]),
      type: ItemTypes.SKILL,
      scope,
      origin: { file: originFile || skillMd, pluginName },
      name: data.name || entry.name,
      description: data.description || '',
      skillDir,
      droppedFrontmatterKeys: dropped,
    };
    if (projectPath) item.projectPath = projectPath;
    items.push(item);
  }
  return items;
}
```

- [ ] **Step 4: Implement `src/scanner/command-parser.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import matter from 'gray-matter';
import { ItemTypes, stableId } from '../ir/schema.js';

export async function parseCommandsDir(dir, { scope, projectPath, pluginName } = {}) {
  if (!(await fs.pathExists(dir))) return [];
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.md'));
  const items = [];
  for (const f of files) {
    const full = path.join(dir, f);
    const raw = await fs.readFile(full, 'utf8');
    const { data, content } = matter(raw);
    const name = data.name || path.basename(f, '.md');
    const item = {
      id: stableId(['command', scope, pluginName || projectPath || 'user', name]),
      type: ItemTypes.COMMAND,
      scope,
      origin: { file: full, pluginName },
      name,
      namespace: pluginName,
      body: content,
    };
    if (projectPath) item.projectPath = projectPath;
    items.push(item);
  }
  return items;
}
```

- [ ] **Step 5: Implement `src/scanner/agent-parser.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import matter from 'gray-matter';
import { ItemTypes, stableId } from '../ir/schema.js';

export async function parseAgentsDir(dir, { scope, projectPath, pluginName } = {}) {
  if (!(await fs.pathExists(dir))) return [];
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.md'));
  const items = [];
  for (const f of files) {
    const full = path.join(dir, f);
    const raw = await fs.readFile(full, 'utf8');
    const { data, content } = matter(raw);
    const name = data.name || path.basename(f, '.md');
    const item = {
      id: stableId(['agent', scope, pluginName || projectPath || 'user', name]),
      type: ItemTypes.AGENT,
      scope,
      origin: { file: full, pluginName },
      name,
      description: data.description || '',
      tools: Array.isArray(data.tools) ? data.tools : undefined,
      body: content,
    };
    if (projectPath) item.projectPath = projectPath;
    items.push(item);
  }
  return items;
}
```

- [ ] **Step 6: Run skill-parser tests**

```bash
npx jest test/unit/skill-parser.test.js
```

Expected: PASS (2).

- [ ] **Step 7: Commit**

```bash
git add src/scanner/skill-parser.js src/scanner/command-parser.js src/scanner/agent-parser.js test/unit/skill-parser.test.js
git commit -m "feat: skill, command, and agent parsers for scanner"
```

---

## Task 4.1: Upstream cache layer

**Files:**
- Create: `src/upstream/cache.js`
- Test: `test/unit/upstream-cache.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/upstream-cache.test.js
import { createCache } from '../../src/upstream/cache.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('upstream cache', () => {
  test('get returns null on miss then hit after set', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cache-'));
    const cache = createCache({ dir: tmp, ttlMs: 1000 });
    expect(await cache.get('k')).toBeNull();
    await cache.set('k', { hello: 'world' });
    expect(await cache.get('k')).toEqual({ hello: 'world' });
    await fs.remove(tmp);
  });

  test('expired entries return null', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cache-'));
    const cache = createCache({ dir: tmp, ttlMs: 1 });
    await cache.set('k', { x: 1 });
    await new Promise((r) => setTimeout(r, 10));
    expect(await cache.get('k')).toBeNull();
    await fs.remove(tmp);
  });
});
```

- [ ] **Step 2: Run test**

```bash
npx jest test/unit/upstream-cache.test.js
```

Expected: FAIL.

- [ ] **Step 3: Implement `src/upstream/cache.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { atomicWriteFile } from '../utils/atomic-write.js';

function hashKey(k) {
  return createHash('sha1').update(k).digest('hex');
}

export function createCache({ dir, ttlMs = 7 * 24 * 3600 * 1000 }) {
  return {
    async get(key) {
      const file = path.join(dir, `${hashKey(key)}.json`);
      if (!(await fs.pathExists(file))) return null;
      try {
        const raw = JSON.parse(await fs.readFile(file, 'utf8'));
        if (Date.now() - raw.savedAt > ttlMs) return null;
        return raw.value;
      } catch {
        return null;
      }
    },
    async set(key, value) {
      const file = path.join(dir, `${hashKey(key)}.json`);
      await atomicWriteFile(file, JSON.stringify({ savedAt: Date.now(), value }));
    },
  };
}
```

- [ ] **Step 4: Run tests**

```bash
npx jest test/unit/upstream-cache.test.js
```

Expected: PASS (2).

- [ ] **Step 5: Commit**

```bash
git add src/upstream/cache.js test/unit/upstream-cache.test.js
git commit -m "feat: upstream cache with TTL"
```

---

## Task 4.2: `codex-hints` and `local-probe`

**Files:**
- Create: `src/upstream/codex-hints.js`, `src/upstream/local-probe.js`
- Test: `test/unit/codex-hints.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/codex-hints.test.js
import { probeLocalDir } from '../../src/upstream/local-probe.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('probeLocalDir', () => {
  test('finds .codex/INSTALL.md', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pl-'));
    await fs.ensureDir(path.join(tmp, '.codex'));
    await fs.writeFile(path.join(tmp, '.codex', 'INSTALL.md'), 'instructions');
    const hint = await probeLocalDir(tmp);
    expect(hint.found).toBe(true);
    expect(hint.method).toBe('install-md');
    expect(hint.instructions).toBe('instructions');
    await fs.remove(tmp);
  });

  test('finds AGENTS.md when no .codex', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pl-'));
    await fs.writeFile(path.join(tmp, 'AGENTS.md'), 'agents doc');
    const hint = await probeLocalDir(tmp);
    expect(hint.found).toBe(true);
    expect(hint.method).toBe('agents-md');
    await fs.remove(tmp);
  });

  test('finds README Codex section', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pl-'));
    await fs.writeFile(
      path.join(tmp, 'README.md'),
      '# Thing\n\n## Install\n\n## Codex\n\nrun foo',
    );
    const hint = await probeLocalDir(tmp);
    expect(hint.found).toBe(true);
    expect(hint.method).toBe('readme-section');
    await fs.remove(tmp);
  });

  test('returns found=false when no hints', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pl-'));
    const hint = await probeLocalDir(tmp);
    expect(hint.found).toBe(false);
    await fs.remove(tmp);
  });
});
```

- [ ] **Step 2: Run test**

```bash
npx jest test/unit/codex-hints.test.js
```

Expected: FAIL.

- [ ] **Step 3: Implement `src/upstream/codex-hints.js`** (shared rules)

```js
export const HINT_RULES = [
  { method: 'install-md', file: '.codex/INSTALL.md' },
  { method: 'codex-dir', file: '.codex/' },
  { method: 'agents-md', file: 'AGENTS.md' },
  { method: 'codex-dir', file: 'docs/codex.md' },
];

const README_CODEX_SECTION = /^##+\s+Codex\b/im;

export function detectReadmeHint(readme) {
  return README_CODEX_SECTION.test(readme) ? { method: 'readme-section' } : null;
}
```

- [ ] **Step 4: Implement `src/upstream/local-probe.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { HINT_RULES, detectReadmeHint } from './codex-hints.js';

export async function probeLocalDir(dir) {
  for (const rule of HINT_RULES) {
    const full = path.join(dir, rule.file);
    if (rule.file.endsWith('/')) {
      if (await fs.pathExists(full)) {
        return { found: true, method: rule.method, path: rule.file };
      }
    } else if (await fs.pathExists(full)) {
      const instructions = (await fs.stat(full)).isFile()
        ? await fs.readFile(full, 'utf8')
        : undefined;
      return { found: true, method: rule.method, path: rule.file, instructions };
    }
  }
  const readmePath = path.join(dir, 'README.md');
  if (await fs.pathExists(readmePath)) {
    const readme = await fs.readFile(readmePath, 'utf8');
    const det = detectReadmeHint(readme);
    if (det) return { found: true, ...det, path: 'README.md', instructions: readme };
  }
  return { found: false };
}
```

- [ ] **Step 5: Run tests**

```bash
npx jest test/unit/codex-hints.test.js
```

Expected: PASS (4).

- [ ] **Step 6: Commit**

```bash
git add src/upstream/codex-hints.js src/upstream/local-probe.js test/unit/codex-hints.test.js
git commit -m "feat: local upstream probe with codex hint detection"
```

---

## Task 4.3: `github-fetch` with cache wiring

**Files:**
- Create: `src/upstream/github-fetch.js`

- [ ] **Step 1: Implement `src/upstream/github-fetch.js`** (pure-fetch; unit tests mock fetch)

```js
import { HINT_RULES, detectReadmeHint } from './codex-hints.js';

const RAW = (owner, repo, ref, p) =>
  `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${p}`;
const TREE = (owner, repo, ref) =>
  `https://api.github.com/repos/${owner}/${repo}/git/trees/${ref}?recursive=1`;

async function fetchJson(url, { token } = {}) {
  const headers = { 'user-agent': 'cc2codex' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.json();
}

async function fetchText(url, { token } = {}) {
  const headers = { 'user-agent': 'cc2codex' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.text();
}

export async function probeGithub({ owner, repo, ref = 'HEAD' }, { cache, token } = {}) {
  const cacheKey = `github:${owner}/${repo}@${ref}`;
  if (cache) {
    const hit = await cache.get(cacheKey);
    if (hit) return hit;
  }

  const tree = await fetchJson(TREE(owner, repo, ref), { token });
  if (!tree?.tree) {
    const miss = { found: false };
    if (cache) await cache.set(cacheKey, miss);
    return miss;
  }
  const paths = new Set(tree.tree.map((n) => n.path));

  let result = { found: false };
  for (const rule of HINT_RULES) {
    const hit = rule.file.endsWith('/')
      ? [...paths].some((p) => p.startsWith(rule.file))
      : paths.has(rule.file);
    if (!hit) continue;
    let instructions;
    if (!rule.file.endsWith('/')) {
      instructions = (await fetchText(RAW(owner, repo, ref, rule.file), { token })) ?? undefined;
    }
    result = { found: true, method: rule.method, path: rule.file, instructions };
    break;
  }

  if (!result.found && paths.has('README.md')) {
    const readme = await fetchText(RAW(owner, repo, ref, 'README.md'), { token });
    if (readme) {
      const det = detectReadmeHint(readme);
      if (det) result = { found: true, ...det, path: 'README.md', instructions: readme };
    }
  }

  if (cache) await cache.set(cacheKey, result);
  return result;
}
```

- [ ] **Step 2: Smoke check (manual only, skipped in unit tests)**

```bash
node -e "import('./src/upstream/github-fetch.js').then(async m => console.log(await m.probeGithub({owner:'obra', repo:'superpowers'})))"
```

Expected: `{ found: true, method: 'install-md', ... }` if network is available; skip if offline.

- [ ] **Step 3: Commit**

```bash
git add src/upstream/github-fetch.js
git commit -m "feat: github upstream probe using tree+raw API"
```

---

## Task 5.1: `plugin-scanner` — marketplace source resolution

**Files:**
- Create: `src/scanner/plugin-scanner.js`
- Test: `test/unit/plugin-scanner.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/plugin-scanner.test.js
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
    expect(
      resolvePluginSource({ source: { source: 'directory', path: '/tmp/plug' } }),
    ).toEqual({ type: 'directory', path: '/tmp/plug' });
  });

  test('unknown source returns null', () => {
    expect(resolvePluginSource({ source: { source: 'weird' } })).toBeNull();
  });
});
```

- [ ] **Step 2: Run test**

```bash
npx jest test/unit/plugin-scanner.test.js
```

Expected: FAIL.

- [ ] **Step 3: Implement initial `src/scanner/plugin-scanner.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { ItemTypes, stableId } from '../ir/schema.js';
import { parseSkillsDir } from './skill-parser.js';
import { parseCommandsDir } from './command-parser.js';
import { parseAgentsDir } from './agent-parser.js';
import { parseMcpServers } from './mcp-parser.js';
import { probeLocalDir } from '../upstream/local-probe.js';
import { probeGithub } from '../upstream/github-fetch.js';

export function resolvePluginSource(marketplaceEntry) {
  const src = marketplaceEntry?.source;
  if (!src || typeof src !== 'object') return null;
  if (src.source === 'github' && typeof src.repo === 'string') {
    const [owner, repo] = src.repo.split('/');
    if (!owner || !repo) return null;
    return { type: 'github', owner, repo };
  }
  if (src.source === 'git' && typeof src.url === 'string') {
    return { type: 'git', url: src.url };
  }
  if (src.source === 'directory' && typeof src.path === 'string') {
    return { type: 'directory', path: src.path };
  }
  return null;
}

export async function scanPlugin({
  name,
  marketplace,
  marketplaceEntry,
  pluginCacheDir,
  cache,
  network = true,
}) {
  const source = resolvePluginSource(marketplaceEntry);
  const versionedDir = await resolveVersionedDir(pluginCacheDir);
  const pluginItem = {
    id: stableId(['plugin', marketplace, name]),
    type: ItemTypes.PLUGIN,
    scope: 'user',
    origin: { file: versionedDir || pluginCacheDir },
    name,
    marketplace,
    source,
    installedPath: versionedDir || pluginCacheDir,
  };

  if (source) {
    if (source.type === 'directory') {
      pluginItem.upstreamCodexHint = await probeLocalDir(source.path);
    } else if (network && source.type === 'github') {
      pluginItem.upstreamCodexHint = await probeGithub(source, { cache });
    } else {
      pluginItem.upstreamCodexHint = { found: false };
    }
  }

  const innerItems = [];
  if (versionedDir) {
    innerItems.push(
      ...(await parseSkillsDir(path.join(versionedDir, 'skills'), { scope: 'user', pluginName: name })),
      ...(await parseCommandsDir(path.join(versionedDir, 'commands'), {
        scope: 'user',
        pluginName: name,
      })),
      ...(await parseAgentsDir(path.join(versionedDir, 'agents'), {
        scope: 'user',
        pluginName: name,
      })),
    );
    const mcpJson = path.join(versionedDir, '.mcp.json');
    if (await fs.pathExists(mcpJson)) {
      try {
        const raw = JSON.parse(await fs.readFile(mcpJson, 'utf8'));
        innerItems.push(
          ...parseMcpServers(raw.mcpServers, {
            scope: 'user',
            originFile: mcpJson,
            pluginName: name,
          }),
        );
      } catch {
        // ignore parse errors here; warning recorded at scanner level
      }
    }
  }

  return { pluginItem, innerItems };
}

async function resolveVersionedDir(pluginCacheDir) {
  if (!(await fs.pathExists(pluginCacheDir))) return null;
  const entries = await fs.readdir(pluginCacheDir, { withFileTypes: true });
  const versions = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
  if (versions.length === 0) return pluginCacheDir;
  return path.join(pluginCacheDir, versions[versions.length - 1]);
}
```

- [ ] **Step 4: Run resolvePluginSource tests**

```bash
npx jest test/unit/plugin-scanner.test.js
```

Expected: PASS (4).

- [ ] **Step 5: Commit**

```bash
git add src/scanner/plugin-scanner.js test/unit/plugin-scanner.test.js
git commit -m "feat: plugin-scanner with source resolution and upstream probe wiring"
```

---

## Task 5.2: `settings-parser`

**Files:**
- Create: `src/scanner/settings-parser.js`
- Test: inline in Task 6 (exercised through user-scope scanner integration test)

- [ ] **Step 1: Implement `src/scanner/settings-parser.js`**

```js
import { ItemTypes, stableId } from '../ir/schema.js';

const INTERESTING = new Set([
  'language',
  'model',
  'skipDangerousModePermissionPrompt',
  'voice',
  'voiceEnabled',
]);

export function parseSettings(settings, { scope, originFile, projectPath } = {}) {
  if (!settings || typeof settings !== 'object') return [];
  const items = [];
  for (const [key, value] of Object.entries(settings)) {
    if (!INTERESTING.has(key)) continue;
    const item = {
      id: stableId(['setting', scope, projectPath || 'user', key]),
      type: ItemTypes.SETTING,
      scope,
      origin: { file: originFile },
      key,
      value,
    };
    if (projectPath) item.projectPath = projectPath;
    items.push(item);
  }
  return items;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/scanner/settings-parser.js
git commit -m "feat: settings-parser for interesting top-level keys"
```

---

## Task 6.1: `user-scope` scanner

**Files:**
- Create: `src/scanner/user-scope.js`

- [ ] **Step 1: Implement `src/scanner/user-scope.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { ItemTypes, stableId } from '../ir/schema.js';
import { parseMcpServers } from './mcp-parser.js';
import { parseSkillsDir } from './skill-parser.js';
import { parseCommandsDir } from './command-parser.js';
import { parseAgentsDir } from './agent-parser.js';
import { parseClaudeMd } from './claude-md-parser.js';
import { parseSettings } from './settings-parser.js';
import { scanPlugin } from './plugin-scanner.js';

export async function scanUserScope({ claudeHome, claudeJsonPath, cache, network = true }) {
  const items = [];
  const warnings = [];

  const settingsPath = path.join(claudeHome, 'settings.json');
  const localSettingsPath = path.join(claudeHome, 'settings.local.json');

  let globalSettings = {};
  if (await fs.pathExists(settingsPath)) {
    globalSettings = await readJsonSafe(settingsPath, warnings);
    items.push(...parseSettings(globalSettings, { scope: 'user', originFile: settingsPath }));
  }
  if (await fs.pathExists(localSettingsPath)) {
    const local = await readJsonSafe(localSettingsPath, warnings);
    items.push(...parseSettings(local, { scope: 'user', originFile: localSettingsPath }));
  }

  // CLAUDE.md + pointer references
  const claudeMd = path.join(claudeHome, 'CLAUDE.md');
  if (await fs.pathExists(claudeMd)) {
    const content = await fs.readFile(claudeMd, 'utf8');
    const parsed = await parseClaudeMd(content, claudeHome);
    items.push({
      id: stableId(['claude-md', 'user']),
      type: ItemTypes.CLAUDE_MD,
      scope: 'user',
      origin: { file: claudeMd },
      content: parsed.content.slice(0, 32 * 1024),
      references: parsed.references,
    });
    if (parsed.content.length > 32 * 1024) {
      warnings.push({
        severity: 'warn',
        code: 'CLAUDE_MD_TRUNCATED',
        message: `${claudeMd} exceeds 32KB; truncated in IR`,
      });
    }
  }

  // skills, commands, agents at user scope
  items.push(...(await parseSkillsDir(path.join(claudeHome, 'skills'), { scope: 'user' })));
  items.push(...(await parseCommandsDir(path.join(claudeHome, 'commands'), { scope: 'user' })));
  items.push(...(await parseAgentsDir(path.join(claudeHome, 'agents'), { scope: 'user' })));

  // user-scope MCP from ~/.claude.json
  if (await fs.pathExists(claudeJsonPath)) {
    const claudeJson = await readJsonSafe(claudeJsonPath, warnings);
    items.push(
      ...parseMcpServers(claudeJson?.mcpServers, { scope: 'user', originFile: claudeJsonPath }),
    );

    // plugins
    const enabled = globalSettings.enabledPlugins || {};
    const marketplaces = globalSettings.extraKnownMarketplaces || {};
    const pluginCacheRoot = path.join(claudeHome, 'plugins', 'cache');
    for (const [entry, isEnabled] of Object.entries(enabled)) {
      if (!isEnabled) continue;
      const [pluginName, marketplaceName] = entry.split('@');
      if (!pluginName || !marketplaceName) continue;
      const marketplaceEntry = marketplaces[marketplaceName];
      if (!marketplaceEntry) {
        warnings.push({
          severity: 'warn',
          code: 'MARKETPLACE_MISSING',
          message: `marketplace ${marketplaceName} referenced by ${entry} is not in extraKnownMarketplaces`,
        });
        continue;
      }
      const pluginCacheDir = path.join(pluginCacheRoot, marketplaceName, pluginName);
      try {
        const { pluginItem, innerItems } = await scanPlugin({
          name: pluginName,
          marketplace: marketplaceName,
          marketplaceEntry,
          pluginCacheDir,
          cache,
          network,
        });
        items.push(pluginItem, ...innerItems);
      } catch (err) {
        warnings.push({
          severity: 'error',
          code: 'PLUGIN_SCAN_FAILED',
          message: `${entry}: ${err.message}`,
        });
      }
    }

    // project list is consumed by project-scope scanner
    return { items, warnings, projects: Object.keys(claudeJson?.projects || {}) };
  }

  return { items, warnings, projects: [] };
}

async function readJsonSafe(p, warnings) {
  try {
    return JSON.parse(await fs.readFile(p, 'utf8'));
  } catch (err) {
    warnings.push({
      severity: 'error',
      code: 'JSON_PARSE',
      message: `failed to parse ${p}: ${err.message}`,
    });
    return {};
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/scanner/user-scope.js
git commit -m "feat: user-scope scanner producing IR parts"
```

---

## Task 6.2: `project-scope` scanner

**Files:**
- Create: `src/scanner/project-scope.js`

- [ ] **Step 1: Implement `src/scanner/project-scope.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { ItemTypes, stableId } from '../ir/schema.js';
import { parseMcpServers } from './mcp-parser.js';
import { parseSkillsDir } from './skill-parser.js';
import { parseCommandsDir } from './command-parser.js';
import { parseAgentsDir } from './agent-parser.js';
import { parseClaudeMd } from './claude-md-parser.js';
import { parseSettings } from './settings-parser.js';

export async function scanProjects({ projects }) {
  const items = [];
  const warnings = [];

  for (const projectPath of projects) {
    if (!(await fs.pathExists(projectPath))) {
      warnings.push({
        severity: 'info',
        code: 'STALE_PROJECT_PATH',
        message: `project ${projectPath} listed in ~/.claude.json but does not exist`,
      });
      continue;
    }

    const claudeDir = path.join(projectPath, '.claude');
    const mcpJsonPath = path.join(projectPath, '.mcp.json');
    const claudeMd = path.join(projectPath, 'CLAUDE.md');

    if (await fs.pathExists(path.join(claudeDir, 'settings.json'))) {
      const raw = await readJsonSafe(path.join(claudeDir, 'settings.json'), warnings);
      items.push(
        ...parseSettings(raw, {
          scope: 'project',
          projectPath,
          originFile: path.join(claudeDir, 'settings.json'),
        }),
      );
      items.push(
        ...parseMcpServers(raw.mcpServers, {
          scope: 'project',
          originFile: path.join(claudeDir, 'settings.json'),
          projectPath,
        }),
      );
    }

    if (await fs.pathExists(mcpJsonPath)) {
      const raw = await readJsonSafe(mcpJsonPath, warnings);
      items.push(
        ...parseMcpServers(raw.mcpServers, {
          scope: 'project',
          originFile: mcpJsonPath,
          projectPath,
        }),
      );
    }

    if (await fs.pathExists(claudeMd)) {
      const content = await fs.readFile(claudeMd, 'utf8');
      const parsed = await parseClaudeMd(content, projectPath);
      items.push({
        id: stableId(['claude-md', 'project', projectPath]),
        type: ItemTypes.CLAUDE_MD,
        scope: 'project',
        projectPath,
        origin: { file: claudeMd },
        content: parsed.content.slice(0, 32 * 1024),
        references: parsed.references,
      });
    }

    items.push(
      ...(await parseSkillsDir(path.join(claudeDir, 'skills'), { scope: 'project', projectPath })),
      ...(await parseCommandsDir(path.join(claudeDir, 'commands'), {
        scope: 'project',
        projectPath,
      })),
      ...(await parseAgentsDir(path.join(claudeDir, 'agents'), {
        scope: 'project',
        projectPath,
      })),
    );
  }

  return { items, warnings };
}

async function readJsonSafe(p, warnings) {
  try {
    return JSON.parse(await fs.readFile(p, 'utf8'));
  } catch (err) {
    warnings.push({
      severity: 'error',
      code: 'JSON_PARSE',
      message: `failed to parse ${p}: ${err.message}`,
    });
    return {};
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/scanner/project-scope.js
git commit -m "feat: project-scope scanner"
```

---

## Task 6.3: Scanner orchestrator

**Files:**
- Create: `src/scanner/index.js`

- [ ] **Step 1: Implement `src/scanner/index.js`**

```js
import path from 'node:path';
import fs from 'fs-extra';
import { scanUserScope } from './user-scope.js';
import { scanProjects } from './project-scope.js';
import { createCache } from '../upstream/cache.js';
import { assembleIR } from '../ir/assemble.js';
import { expandHome } from '../utils/path-resolver.js';

export async function scan({
  claudeHome = expandHome('~/.claude'),
  claudeJsonPath = expandHome('~/.claude.json'),
  network = true,
  cacheDir = expandHome('~/.cc2codex/cache'),
  includeProjects = true,
} = {}) {
  await fs.ensureDir(cacheDir);
  const cache = createCache({ dir: cacheDir });

  const user = await scanUserScope({ claudeHome, claudeJsonPath, cache, network });
  const parts = [user];

  if (includeProjects && user.projects?.length) {
    const proj = await scanProjects({ projects: user.projects });
    parts.push(proj);
  }

  return assembleIR({
    source: { claudeHome, claudeJsonPath },
    parts,
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add src/scanner/index.js
git commit -m "feat: scanner orchestrator assembling user + project IR"
```

---

## Task 7.1: Wire `scan` command

**Files:**
- Modify: `src/cli.js`

- [ ] **Step 1: Update `src/cli.js`**

```js
import { Command } from 'commander';
import fs from 'fs-extra';
import path from 'node:path';
import { createLogger } from './utils/logger.js';
import { scan } from './scanner/index.js';
import { expandHome } from './utils/path-resolver.js';
import { atomicWriteFile } from './utils/atomic-write.js';

export function buildCli() {
  const program = new Command();
  program
    .name('cc2codex')
    .description('Universal migration tool from Claude Code to Codex CLI')
    .version('0.1.0-alpha.0')
    .option('-v, --verbose', 'enable verbose logging', false);

  program
    .command('scan')
    .description('scan the Claude Code setup and emit IR JSON')
    .option('--claude-home <path>', 'path to ~/.claude', expandHome('~/.claude'))
    .option('--claude-json <path>', 'path to ~/.claude.json', expandHome('~/.claude.json'))
    .option('--no-projects', 'skip project-scope scanning')
    .option('--no-network', 'skip upstream plugin inspection')
    .option('--json', 'print IR to stdout as JSON', false)
    .action(async (opts) => {
      const log = createLogger({ verbose: program.opts().verbose });
      const ir = await scan({
        claudeHome: opts.claudeHome,
        claudeJsonPath: opts.claudeJson,
        includeProjects: opts.projects !== false,
        network: opts.network !== false,
      });

      const outPath = path.join(expandHome('~/.cc2codex'), 'last-scan.json');
      await atomicWriteFile(outPath, JSON.stringify(ir, null, 2));

      if (opts.json) {
        process.stdout.write(JSON.stringify(ir, null, 2) + '\n');
      } else {
        printSummary(ir, log);
      }
      log.info({ outPath }, 'wrote IR');
    });

  return program;
}

function printSummary(ir, log) {
  const counts = ir.items.reduce((m, it) => ({ ...m, [it.type]: (m[it.type] || 0) + 1 }), {});
  log.info(counts, 'scan summary');
  if (ir.warnings.length) log.warn({ warnings: ir.warnings.length }, 'warnings present');
}

export async function main(argv) {
  const program = buildCli();
  await program.parseAsync(argv);
}
```

- [ ] **Step 2: Run the CLI against the current user's ~/.claude**

```bash
node bin/cc2codex.js --verbose scan --no-network
```

Expected: prints a summary line with counts and writes `~/.cc2codex/last-scan.json`.

- [ ] **Step 3: Inspect the output**

```bash
node -e "const j=require('fs').readFileSync(require('os').homedir()+'/.cc2codex/last-scan.json','utf8'); const ir=JSON.parse(j); console.log('items:', ir.items.length); console.log('types:', [...new Set(ir.items.map(i=>i.type))]);"
```

Expected: prints item count and set of item types found.

- [ ] **Step 4: Commit**

```bash
git add src/cli.js
git commit -m "feat: wire cc2codex scan command to scanner"
```

---

## Task 8.1: Minimal fixture + integration test

**Files:**
- Create: `test/fixtures/minimal-setup/…` (tree below), `test/integration/scan.test.js`

Directory tree to create:

```
test/fixtures/minimal-setup/
├── .claude/
│   ├── settings.json
│   ├── CLAUDE.md
│   ├── skills/
│   │   └── sample/
│   │       └── SKILL.md
│   ├── commands/
│   │   └── hello.md
│   └── agents/
│       └── foo.md
└── home-claude.json             copied to a tmp location that simulates ~/.claude.json
```

- [ ] **Step 1: Create fixture files**

```bash
mkdir -p test/fixtures/minimal-setup/.claude/skills/sample
mkdir -p test/fixtures/minimal-setup/.claude/commands
mkdir -p test/fixtures/minimal-setup/.claude/agents
```

Write `test/fixtures/minimal-setup/.claude/settings.json`:

```json
{
  "language": "korean",
  "enabledPlugins": {},
  "extraKnownMarketplaces": {}
}
```

Write `test/fixtures/minimal-setup/.claude/CLAUDE.md`:

```markdown
# Rules
- Follow [profile](./profile.md)
```

Write `test/fixtures/minimal-setup/.claude/profile.md`:

```markdown
## profile
hello
```

Write `test/fixtures/minimal-setup/.claude/skills/sample/SKILL.md`:

```markdown
---
name: sample
description: a sample skill for testing
allowed-tools: [Bash]
---
body
```

Write `test/fixtures/minimal-setup/.claude/commands/hello.md`:

```markdown
---
name: hello
---
Say hi
```

Write `test/fixtures/minimal-setup/.claude/agents/foo.md`:

```markdown
---
name: foo
description: foo agent
---
foo body
```

Write `test/fixtures/minimal-setup/home-claude.json`:

```json
{
  "mcpServers": {
    "playwright": { "command": "npx", "args": ["-y", "@playwright/mcp"] }
  },
  "projects": {}
}
```

- [ ] **Step 2: Write integration test**

```js
// test/integration/scan.test.js
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan } from '../../src/scanner/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.resolve(__dirname, '../fixtures/minimal-setup');

describe('scan (integration)', () => {
  test('produces IR with expected item types from fixture', async () => {
    const ir = await scan({
      claudeHome: path.join(fixture, '.claude'),
      claudeJsonPath: path.join(fixture, 'home-claude.json'),
      includeProjects: false,
      network: false,
      cacheDir: path.join(fixture, '.cache'),
    });

    expect(ir.version).toBe('1');
    const types = new Set(ir.items.map((i) => i.type));
    expect(types.has('mcp')).toBe(true);
    expect(types.has('skill')).toBe(true);
    expect(types.has('command')).toBe(true);
    expect(types.has('agent')).toBe(true);
    expect(types.has('claude-md')).toBe(true);
    expect(types.has('setting')).toBe(true);

    const skill = ir.items.find((i) => i.type === 'skill');
    expect(skill.name).toBe('sample');
    expect(skill.droppedFrontmatterKeys).toContain('allowed-tools');

    const claudeMd = ir.items.find((i) => i.type === 'claude-md');
    expect(claudeMd.references.some((r) => r.endsWith('profile.md'))).toBe(true);
  });
});
```

- [ ] **Step 3: Run the integration test**

```bash
npx jest test/integration/scan.test.js
```

Expected: PASS.

- [ ] **Step 4: Add fixture + test to git**

```bash
git add test/fixtures/minimal-setup test/integration/scan.test.js
git commit -m "test: minimal fixture and scan integration test"
```

---

## Task 8.2: Offline plugin fixture + plugin scan test

**Files:**
- Create: `test/fixtures/multi-plugin-setup/.claude/plugins/cache/fake-marketplace/fake-plugin/1.0.0/...`
- Create: `test/integration/plugin-scan.test.js`

- [ ] **Step 1: Create a fake plugin with `.codex/INSTALL.md`**

```bash
mkdir -p test/fixtures/multi-plugin-setup/.claude/plugins/cache/fake-marketplace/fake-plugin/1.0.0/.codex
mkdir -p test/fixtures/multi-plugin-setup/.claude/plugins/cache/fake-marketplace/fake-plugin/1.0.0/skills/fake
```

Write `.claude-plugin/plugin.json`:

```json
{ "name": "fake-plugin", "version": "1.0.0", "description": "fake" }
```

Save it at `test/fixtures/multi-plugin-setup/.claude/plugins/cache/fake-marketplace/fake-plugin/1.0.0/.claude-plugin/plugin.json` — create the directory first:

```bash
mkdir -p test/fixtures/multi-plugin-setup/.claude/plugins/cache/fake-marketplace/fake-plugin/1.0.0/.claude-plugin
```

Write `.codex/INSTALL.md` at the same version dir:

```markdown
# Codex install
git clone ... ~/.codex/fake-plugin
```

Write `skills/fake/SKILL.md`:

```markdown
---
name: fake
description: fake skill
---
body
```

Also write `test/fixtures/multi-plugin-setup/.claude/settings.json`:

```json
{
  "enabledPlugins": { "fake-plugin@fake-marketplace": true },
  "extraKnownMarketplaces": {
    "fake-marketplace": {
      "source": {
        "source": "directory",
        "path": "FIXTURE_PLACEHOLDER"
      }
    }
  }
}
```

And `home-claude.json`:

```json
{ "projects": {}, "mcpServers": {} }
```

- [ ] **Step 2: Write the integration test**

```js
// test/integration/plugin-scan.test.js
import path from 'node:path';
import fs from 'fs-extra';
import { fileURLToPath } from 'node:url';
import { scan } from '../../src/scanner/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureRoot = path.resolve(__dirname, '../fixtures/multi-plugin-setup');

describe('plugin scan (integration, offline)', () => {
  test('detects fake plugin and its codex install hint via local probe', async () => {
    // Patch marketplace directory to a real path that contains .codex/INSTALL.md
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
```

- [ ] **Step 3: Run the test**

```bash
npx jest test/integration/plugin-scan.test.js
```

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add test/fixtures/multi-plugin-setup test/integration/plugin-scan.test.js
git commit -m "test: plugin scan with local .codex/INSTALL.md hint detection"
```

---

## Task 9.1: Full test run + coverage sanity

- [ ] **Step 1: Run the entire suite**

```bash
npx jest
```

Expected: all tests pass, no open handles.

- [ ] **Step 2: Coverage check**

```bash
npx jest --coverage
```

Expected: global line coverage ≥ 80% across the implemented modules. If under threshold, add a small test for the uncovered branch and re-run before proceeding.

- [ ] **Step 3: Lint + format**

```bash
npx eslint src test
npx prettier --check src test
```

Expected: clean.

- [ ] **Step 4: Commit any cleanup**

```bash
git add -A
git diff --cached --quiet || git commit -m "chore: lint/format pass after plan 1"
```

---

## Self-Review

**Spec coverage** — Plan 1 covers spec sections:
- §4 High-level architecture (Scanner half)
- §5 Repo layout (all Plan 1 files)
- §6 IR schema (fully implemented)
- §7 Scanner (fully implemented, including pointer CLAUDE.md, plugin upstream probe, stale project warning)
- §13 Testing strategy (unit + integration levels for Plan 1 scope)

Out of scope for Plan 1 (correctly deferred to Plan 2/3):
- §8 Converters
- §9 Applier
- §10 CLI `plan`, `migrate`, `rollback`, `doctor`, `report`, `snapshots` commands
- §11 Loss reporting
- §12 Open issues items 2, 3, 5 (converter/applier-side)

**Placeholder scan** — no TBD/TODO/"implement later" strings. Every code step has runnable code. Every test step has concrete assertions. Every command step has an expected outcome.

**Type consistency** — `ItemTypes` exported from `src/ir/schema.js` is used by every parser. `stableId` is used consistently. `MapItem` fields match the IR schema block-for-block. The `scanPlugin` signature matches what `user-scope.js` calls. The `parseMcpServers` signature accepts `{ scope, originFile, projectPath, pluginName }` the same way in every caller. `upstreamCodexHint` shape matches between `probeLocalDir`, `probeGithub`, and `scanPlugin`.

**Gap check** — CLAUDE.md 32KB cap is enforced in `user-scope.js`; stale project path warning is emitted in `project-scope.js`; upstream probe falls back to `{ found: false }` when network is disabled, matching §12 open issue 4; lockfile utility is built but not used in Plan 1 — it will be used by Plan 2's applier.

**Plan 1 terminal state** — running `node bin/cc2codex.js scan --no-network` against any Claude Code setup produces a valid, schema-checked IR JSON, with plugins, skills, commands, agents, CLAUDE.md, MCP servers, and settings represented. That IR is the only input Plan 2 (converters + applier) needs to proceed.
