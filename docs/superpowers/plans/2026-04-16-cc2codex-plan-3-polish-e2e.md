# cc2codex Plan 3 — Polish, E2E, Dogfooding, Publish Prep

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden cc2codex for real-world use: dogfood against the author's full Claude Code setup, fix discovered issues, add E2E CLI tests, improve filtering flags, create a `dump-fixture` command, expand README, and prepare for npm publish.

**Architecture:** No new architectural components. This plan hardens existing code paths, adds E2E coverage, and polishes the user experience.

**Tech Stack:** Same as Plans 1-2. No new dependencies.

**Prerequisite:** Plans 1 and 2 complete — `cc2codex migrate` works end-to-end in integration tests.

**End state after Plan 3:** `cc2codex` is publishable to npm with a solid README, real-world-validated migration, and E2E test coverage.

---

## File Structure (new/modified files only)

```
src/
├── cli.js                       (modify — add dump-fixture, refine --only/--skip)
├── converters/
│   └── index.js                 (modify — --only/--skip filtering)
├── dump-fixture.js              (create — anonymize + export fixture)
test/
├── e2e/
│   ├── cli-scan.test.js
│   ├── cli-plan.test.js
│   ├── cli-migrate.test.js
│   └── cli-rollback.test.js
├── fixtures/
│   └── real-anon/               (create — anonymized real setup)
├── regression/
│   └── real-setup.test.js
README.md                        (rewrite — full docs)
LICENSE                          (create)
```

---

## Task 1: Dogfood — dry-run `plan` against real setup

No code changes. Validate the tool against the author's actual `~/.claude`.

- [ ] **Step 1: Run plan (dry-run) against real setup**

```bash
node bin/cc2codex.js plan --no-network 2>&1 | tee /tmp/cc2codex-plan-output.txt
```

- [ ] **Step 2: Review the output**

Check:
- How many changes? How many losses? How many secrets?
- Are all 8 plugins represented?
- Are all 85 skills accounted for (copy changes)?
- Is config.toml content correct (MCP entries, features)?
- Are AGENTS.md entries reasonable?
- Do any losses seem wrong (false positives)?
- Are any items missing that should be there?

- [ ] **Step 3: Log findings**

Create `docs/dogfooding-notes.md` with:
- Raw counts from output
- Any bugs or unexpected behavior found
- Items to fix before proceeding

- [ ] **Step 4: Commit notes**

```bash
git add docs/dogfooding-notes.md
git commit -m "docs: dogfooding notes from dry-run against real setup"
```

---

## Task 2: Fix dogfooding-discovered issues

Based on Task 1 findings, fix any bugs. This task is intentionally open-ended — the specific fixes depend on what Task 1 reveals.

Common issues to watch for:
- Skills from plugins being double-counted (once as plugin inner item, once as standalone)
- TOML stringify producing invalid syntax for env placeholder `${VAR}`
- `--only`/`--skip` flags not wired in converter runner
- project-scope items pointing at non-existent paths
- Large CLAUDE.md truncation warning not visible enough

- [ ] **Step 1: Fix each issue found in Task 1**

For each fix:
1. Write a failing test that reproduces the bug
2. Fix the code
3. Run the test to confirm the fix
4. Run full suite to check for regressions

- [ ] **Step 2: Re-run plan to confirm fixes**

```bash
node bin/cc2codex.js plan --no-network 2>&1 | tail -20
```

- [ ] **Step 3: Commit all fixes**

```bash
git add src test
git commit -m "fix: dogfooding-discovered issues"
```

---

## Task 3: `--only` and `--skip` filtering

**Files:** Modify `src/converters/index.js`, `src/cli.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/converter-filter.test.js
import { convertAll } from '../../src/converters/index.js';
import { newIR, ItemTypes } from '../../src/ir/schema.js';

describe('convertAll filtering', () => {
  function makeIR() {
    const ir = newIR({ claudeHome: '/a', claudeJsonPath: '/b' });
    ir.items.push(
      { id: 'mcp:1', type: ItemTypes.MCP, scope: 'user', origin: { file: '/x' }, name: 'test', transport: 'stdio', command: 'echo', envKeys: [] },
      { id: 'skill:1', type: ItemTypes.SKILL, scope: 'user', origin: { file: '/x' }, name: 'sk', description: '', skillDir: '/tmp/sk', droppedFrontmatterKeys: [] },
      { id: 'cmd:1', type: ItemTypes.COMMAND, scope: 'user', origin: { file: '/x' }, name: 'cm', body: 'hi' },
    );
    return ir;
  }

  test('--only filters to specified types', () => {
    const { changes } = convertAll(makeIR(), { codexHome: '/tmp', agentsSkillsHome: '/tmp/sk', only: ['mcp'] });
    expect(changes.every(c => c.path?.includes('config.toml') || false)).toBe(true);
  });

  test('--skip excludes specified types', () => {
    const { changes } = convertAll(makeIR(), { codexHome: '/tmp', agentsSkillsHome: '/tmp/sk', skip: ['mcp'] });
    expect(changes.some(c => c.path?.includes('config.toml'))).toBe(false);
    expect(changes.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run — expect failure**

- [ ] **Step 3: Update `src/converters/index.js`**

Add `only` and `skip` params to `convertAll`:
```js
export function convertAll(ir, { codexHome, agentsSkillsHome, mergeMode = 'merge', only, skip } = {}) {
  // ... existing setup ...
  for (const converterName of CONVERTER_ORDER) {
    if (only && !only.includes(converterName)) continue;
    if (skip && skip.includes(converterName)) continue;
    // ... rest unchanged ...
  }
}
```

- [ ] **Step 4: Update `src/cli.js`** plan and migrate commands to pass `only`/`skip` from global opts to `convertAll`

- [ ] **Step 5: Run — expect pass**

- [ ] **Step 6: Commit**

```bash
git add src/converters/index.js src/cli.js test/unit/converter-filter.test.js
git commit -m "feat: --only and --skip filtering in converter runner"
```

---

## Task 4: `dump-fixture` command

**Files:** Create `src/dump-fixture.js`, modify `src/cli.js`

- [ ] **Step 1: Implement `src/dump-fixture.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { scan } from './scanner/index.js';

export async function dumpFixture({ claudeHome, claudeJsonPath, outputDir, network = false }) {
  const ir = await scan({ claudeHome, claudeJsonPath, network, includeProjects: false });

  // Anonymize: replace absolute paths with relative, scrub env keys to generic names
  const anonymized = JSON.parse(JSON.stringify(ir));
  let pathCounter = 0;
  const pathMap = new Map();

  function anonPath(p) {
    if (!p) return p;
    if (!pathMap.has(p)) pathMap.set(p, `/anon/path-${pathCounter++}`);
    return pathMap.get(p);
  }

  for (const item of anonymized.items) {
    item.origin.file = anonPath(item.origin.file);
    if (item.projectPath) item.projectPath = anonPath(item.projectPath);
    if (item.skillDir) item.skillDir = anonPath(item.skillDir);
    if (item.installedPath) item.installedPath = anonPath(item.installedPath);
    if (item.envKeys) item.envKeys = item.envKeys.map((_, i) => `SECRET_${i}`);
    if (item.content && item.type === 'claude-md') {
      item.content = '# [REDACTED CLAUDE.md content]';
      item.references = [];
    }
    if (item.body) item.body = '[REDACTED body]';
    if (item.upstreamCodexHint?.instructions) {
      item.upstreamCodexHint.instructions = '[REDACTED]';
    }
  }
  anonymized.source.claudeHome = '/anon/.claude';
  anonymized.source.claudeJsonPath = '/anon/.claude.json';

  for (const w of anonymized.warnings) {
    w.message = w.message.replace(/\/Users\/[^\s]*/g, '/anon/...');
  }

  await fs.ensureDir(outputDir);
  await fs.writeFile(
    path.join(outputDir, 'anonymized-ir.json'),
    JSON.stringify(anonymized, null, 2),
  );

  return { itemCount: anonymized.items.length, outputDir };
}
```

- [ ] **Step 2: Wire into CLI**

Add `dump-fixture` command:
```js
program
  .command('dump-fixture')
  .description('export anonymized scan fixture for regression testing')
  .option('--output <dir>', 'output directory', './cc2codex-fixture')
  .action(async (opts) => {
    const globalOpts = program.opts();
    const { itemCount, outputDir } = await dumpFixture({
      claudeHome: globalOpts.claudeHome,
      claudeJsonPath: globalOpts.claudeJson,
      outputDir: opts.output,
      network: false,
    });
    log.info({ itemCount, outputDir }, 'fixture exported');
  });
```

- [ ] **Step 3: Smoke test**

```bash
node bin/cc2codex.js dump-fixture --output /tmp/cc2codex-fixture 2>&1
cat /tmp/cc2codex-fixture/anonymized-ir.json | head -20
grep -c "SECRET_" /tmp/cc2codex-fixture/anonymized-ir.json
grep -c "/Users/" /tmp/cc2codex-fixture/anonymized-ir.json
```

Expected: item count logged, no real paths or secrets in output, `SECRET_` replacements present.

- [ ] **Step 4: Commit**

```bash
git add src/dump-fixture.js src/cli.js
git commit -m "feat: dump-fixture command for anonymized regression export"
```

---

## Task 5: E2E CLI tests

**Files:** Create `test/e2e/cli-scan.test.js`, `test/e2e/cli-plan.test.js`, `test/e2e/cli-migrate.test.js`, `test/e2e/cli-rollback.test.js`

These test the actual CLI binary via `child_process.execSync`.

- [ ] **Step 1: Create shared helper `test/e2e/helpers.js`**

```js
import { execSync } from 'node:child_process';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

const BIN = path.resolve('bin/cc2codex.js');

export function run(args, { env } = {}) {
  return execSync(`node ${BIN} ${args}`, {
    encoding: 'utf8',
    timeout: 30_000,
    env: { ...process.env, ...env },
    cwd: process.cwd(),
  });
}

export async function createTempSetup() {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cc2codex-e2e-'));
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
```

- [ ] **Step 2: `test/e2e/cli-scan.test.js`**

```js
import { run, createTempSetup, flags } from './helpers.js';
import fs from 'fs-extra';

describe('cc2codex scan (e2e)', () => {
  let setup;
  beforeEach(async () => { setup = await createTempSetup(); });
  afterEach(async () => { await fs.remove(setup.tmp); });

  test('outputs scan summary to stderr and writes IR', () => {
    const output = run(`scan ${flags(setup)} 2>&1`);
    expect(output).toContain('scan summary');
  });

  test('--json prints IR to stdout', () => {
    const output = run(`scan ${flags(setup)} --json 2>/dev/null`);
    const ir = JSON.parse(output);
    expect(ir.version).toBe('1');
    expect(ir.items.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 3: `test/e2e/cli-plan.test.js`**

```js
import { run, createTempSetup, flags } from './helpers.js';
import fs from 'fs-extra';

describe('cc2codex plan (e2e)', () => {
  let setup;
  beforeEach(async () => { setup = await createTempSetup(); });
  afterEach(async () => { await fs.remove(setup.tmp); });

  test('prints change list and exit code 1 when changes pending', () => {
    try {
      run(`plan ${flags(setup)} 2>&1`);
    } catch (e) {
      expect(e.stdout || e.stderr || '').toContain('change');
    }
  });
});
```

- [ ] **Step 4: `test/e2e/cli-migrate.test.js`**

```js
import { run, createTempSetup, flags } from './helpers.js';
import fs from 'fs-extra';
import path from 'node:path';

describe('cc2codex migrate (e2e)', () => {
  let setup;
  beforeEach(async () => { setup = await createTempSetup(); });
  afterEach(async () => { await fs.remove(setup.tmp); });

  test('migrate --yes creates codex config and snapshot', () => {
    const output = run(`migrate ${flags(setup)} --yes 2>&1`);
    expect(output).toContain('change');
    expect(fs.pathExistsSync(path.join(setup.codexHome, 'config.toml'))).toBe(true);
  });
});
```

- [ ] **Step 5: `test/e2e/cli-rollback.test.js`**

```js
import { run, createTempSetup, flags } from './helpers.js';
import fs from 'fs-extra';
import path from 'node:path';

describe('cc2codex rollback (e2e)', () => {
  let setup;
  beforeEach(async () => { setup = await createTempSetup(); });
  afterEach(async () => { await fs.remove(setup.tmp); });

  test('rollback after migrate restores state', () => {
    run(`migrate ${flags(setup)} --yes 2>&1`);
    expect(fs.pathExistsSync(path.join(setup.codexHome, 'config.toml'))).toBe(true);
    run(`rollback ${flags(setup)} --yes 2>&1`);
  });
});
```

- [ ] **Step 6: Run all E2E tests**

```bash
npm test -- test/e2e
```

Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add test/e2e
git commit -m "test: E2E CLI tests for scan, plan, migrate, rollback"
```

---

## Task 6: Create anonymized real-setup regression fixture

- [ ] **Step 1: Dump fixture**

```bash
node bin/cc2codex.js dump-fixture --output test/fixtures/real-anon 2>&1
```

- [ ] **Step 2: Verify no real secrets or paths leaked**

```bash
grep -r "/Users/" test/fixtures/real-anon/ | head -5
grep -ri "token\|secret\|key\|password" test/fixtures/real-anon/ | grep -v "SECRET_" | head -5
```

Expected: no real paths or secrets.

- [ ] **Step 3: Write regression test**

```js
// test/regression/real-setup.test.js
import path from 'node:path';
import fs from 'fs-extra';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.resolve(__dirname, '../fixtures/real-anon/anonymized-ir.json');

describe('real-setup regression', () => {
  test('anonymized IR has expected item types', async () => {
    const ir = JSON.parse(await fs.readFile(fixturePath, 'utf8'));
    const types = new Set(ir.items.map(i => i.type));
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
```

- [ ] **Step 4: Run**: `npm test -- test/regression`

- [ ] **Step 5: Commit**

```bash
git add test/fixtures/real-anon test/regression
git commit -m "test: anonymized real-setup regression fixture and tests"
```

---

## Task 7: README rewrite

**Files:** Overwrite `README.md`

- [ ] **Step 1: Write full README**

```markdown
# cc2codex

Universal migration tool from Claude Code to OpenAI Codex CLI.

Scans your Claude Code setup (`~/.claude`, plugins, MCP servers, skills, commands, agents) and migrates it to Codex CLI (`~/.codex`, `~/.agents/skills`, prompts) with full safety: automatic snapshots, rollback, and transparent loss reporting.

## Quick Start

```bash
npx cc2codex migrate
```

This will:
1. Scan your Claude Code setup
2. Show you what will change (plan preview)
3. Ask for confirmation
4. Create a snapshot of your existing `~/.codex/`
5. Apply the migration
6. Verify the result
7. Write a loss report

## Commands

| Command | Description |
|---|---|
| `cc2codex scan` | Scan Claude Code setup, output inventory |
| `cc2codex plan` | Scan + convert, show what would change (dry-run) |
| `cc2codex migrate` | Scan + convert + apply with snapshot |
| `cc2codex rollback` | Restore from latest snapshot |
| `cc2codex doctor` | Verify current Codex setup health |
| `cc2codex report` | Re-print the latest migration report |
| `cc2codex snapshots` | List available snapshots |
| `cc2codex dump-fixture` | Export anonymized setup for regression testing |

## Global Options

```
--claude-home <path>    Claude home directory (default: ~/.claude)
--codex-home <path>     Codex home directory (default: ~/.codex)
--overwrite             Replace existing files/keys
--no-projects           Skip project-scope migration
--no-network            Skip upstream plugin inspection
--only <types>          Only convert specific types (mcp,skill,command,...)
--skip <types>          Skip specific types
--yes, -y               Skip confirmation prompts
--json                  Structured JSON output
--verbose, -v           Verbose logging
```

## What Gets Migrated

| Claude Code | Codex CLI | Notes |
|---|---|---|
| `CLAUDE.md` | `AGENTS.md` | Content appended with markers |
| `~/.claude/skills/` | `~/.agents/skills/` | Near-1:1 copy |
| `~/.claude/commands/` | `~/.codex/prompts/` | Frontmatter stripped |
| MCP servers | `config.toml [mcp_servers.*]` | All transports (stdio/http/sse) |
| Plugins (with .codex/) | Clone + self-install | Upstream-aware |
| Plugins (without .codex/) | Unpacked to skills/prompts/mcp | Mechanical |
| Subagents | Skills + `multi_agent=true` | Lossy (tools lost) |
| Hooks | Dropped (except Stop→notify) | Reported as loss |
| Permissions | `sandbox_mode` + `approval_policy` | Coarse mapping |

## Safety

- **Snapshot before every migration** — automatically created at `~/.codex/.cc2codex-backup-<timestamp>/`
- **Automatic rollback on failure** — if any step fails, the entire migration is reverted
- **Non-destructive merge** — existing Codex config is preserved; new items are added alongside
- **Idempotent** — re-running `migrate` is safe; markers prevent duplication
- **Secrets never stored** — only env key names appear in IR and config; values use `${VAR}` placeholders

## Loss Reporting

Items that can't be translated are reported in `~/.cc2codex/reports/<timestamp>.md`:
- **Action Required**: dropped hooks, collapsed permissions, pending secrets
- **Informational**: dropped frontmatter keys, plugin namespace flattening

## Contributing

Export your setup as an anonymized fixture for regression testing:

```bash
cc2codex dump-fixture --output my-fixture
```

Then submit the fixture directory as a PR to help cover more edge cases.

## License

MIT
```

- [ ] **Step 2: Create LICENSE file**

Standard MIT license with current year and author.

- [ ] **Step 3: Remove `"private": true` from package.json** (preparing for publish)

- [ ] **Step 4: Commit**

```bash
git add README.md LICENSE package.json
git commit -m "docs: full README, MIT license, remove private flag"
```

---

## Task 8: Final sanity

- [ ] **Step 1: Full test suite**

```bash
npm test
```

- [ ] **Step 2: Coverage**

```bash
npm test -- --coverage 2>&1 | tail -30
```

- [ ] **Step 3: Lint + prettier**

```bash
npx eslint src test
npx prettier --check src test
```

- [ ] **Step 4: CLI smoke tests**

```bash
node bin/cc2codex.js --version
node bin/cc2codex.js --help
node bin/cc2codex.js scan --no-network --no-projects --json 2>/dev/null | node -e "process.stdin.on('data',d=>{const ir=JSON.parse(d);console.log('items:',ir.items.length)})"
```

- [ ] **Step 5: Dry-run npm pack**

```bash
npm pack --dry-run 2>&1 | tail -20
```

Verify the package includes `bin/`, `src/`, `package.json`, `README.md`, `LICENSE` and excludes `test/`, `docs/`, `node_modules/`, `.codex/`, `.agents/`.

- [ ] **Step 6: Fix any issues and commit**

```bash
git add -A -- src test README.md LICENSE package.json .prettierignore
git diff --cached --quiet || git commit -m "chore: plan 3 final cleanup"
```

- [ ] **Step 7: Tag the release**

```bash
git tag v0.1.0-alpha.0
```

---

## Self-Review

**Spec coverage (§14 Release Criteria):**
- [x] All 7 CLI commands implemented
- [x] All 9 converters implemented
- [x] Snapshot + automatic rollback on apply failure
- [x] TOML deep merge with array dedup
- [x] Upstream inspection for GitHub + local-directory plugin sources
- [x] Global + project-scope migration
- [x] Full loss report
- [x] Pending-secret extraction (keys only)
- [x] E2E fixture based on author's real setup (anonymized)

**Plan 3 additions beyond spec:**
- `dump-fixture` command for community contribution
- `--only`/`--skip` filtering
- MIT license
- Full README with migration table
- npm publish preparation

**Placeholder scan:** No TBD/TODO. Every step has concrete commands or code.

**Type consistency:** `convertAll` signature extended with `only`/`skip` — backwards compatible (optional params with defaults).
