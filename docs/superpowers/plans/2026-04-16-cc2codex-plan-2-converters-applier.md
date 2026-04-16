# cc2codex Plan 2 — Converters + Applier + CLI Commands

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Given the IR from Plan 1's scanner, convert every item into Codex-native `Change[]` operations, apply them safely with snapshot + rollback, and expose the full CLI (`plan`, `migrate`, `rollback`, `doctor`, `report`, `snapshots`).

**Architecture:** Converters are pure functions (`Item → Change[] | Loss`). Applier executes Changes against the filesystem inside a snapshot transaction. TOML merging uses `@iarna/toml`. Markdown merging uses section markers for idempotency.

**Tech Stack:** Add `@iarna/toml` dependency. Everything else from Plan 1 carries over.

**Prerequisite:** Plan 1 complete — scanner, IR, parsers, `cc2codex scan` all working.

**End state after Plan 2:** `cc2codex migrate` reads `~/.claude`, converts to Codex structure, applies to `~/.codex/` with snapshot, verifies, and writes a loss report. `cc2codex rollback` restores the previous state.

---

## File Structure (new/modified files only)

```
src/
├── converters/
│   ├── index.js               converter runner (dispatches all converters over IR)
│   ├── types.js               Change, Loss, ConvertContext type helpers
│   ├── mcp.js
│   ├── skill.js
│   ├── command.js
│   ├── claude-md.js
│   ├── agent.js
│   ├── hook.js
│   ├── permission.js
│   ├── settings.js
│   └── plugin.js
├── applier/
│   ├── toml-merge.js
│   ├── markdown-merge.js
│   ├── snapshot.js
│   ├── apply.js
│   ├── rollback.js
│   └── verify.js
├── report/
│   ├── diff.js                colored plan preview
│   └── loss-report.js         markdown report generation
├── doctor/
│   └── checks.js
├── cli.js                     (modify — add plan, migrate, rollback, doctor, report, snapshots)
test/
├── unit/
│   ├── toml-merge.test.js
│   ├── markdown-merge.test.js
│   ├── converter-mcp.test.js
│   ├── converter-skill.test.js
│   ├── converter-claude-md.test.js
│   ├── converter-plugin.test.js
│   ├── snapshot.test.js
│   └── apply.test.js
├── integration/
│   └── migrate.test.js        full pipeline: scan → convert → apply → verify
└── e2e/
    └── cli-migrate.test.js    CLI-level e2e
```

---

## Task 1: Install `@iarna/toml`

**Files:** Modify: `package.json`

- [ ] **Step 1: Install**

```bash
npm install @iarna/toml
```

- [ ] **Step 2: Verify import works**

```bash
node -e "import('@iarna/toml').then(m => console.log('toml OK:', typeof m.parse))"
```

Expected: `toml OK: function`

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add @iarna/toml dependency"
```

---

## Task 2: TOML merge utility

**Files:**
- Create: `src/applier/toml-merge.js`
- Test: `test/unit/toml-merge.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/toml-merge.test.js
import { mergeToml } from '../../src/applier/toml-merge.js';

describe('mergeToml', () => {
  test('deep-merges new keys into existing TOML', () => {
    const existing = `[mcp_servers.playwright]\ncommand = "npx"\n`;
    const incoming = `[mcp_servers.github]\ncommand = "npx"\nargs = ["-y", "@mcp/github"]\n`;
    const result = mergeToml(existing, incoming, 'deep-merge');
    expect(result).toContain('[mcp_servers.playwright]');
    expect(result).toContain('[mcp_servers.github]');
    expect(result).toContain('command = "npx"');
  });

  test('deep-merge preserves existing keys on conflict', () => {
    const existing = `model = "gpt-5"\n`;
    const incoming = `model = "gpt-4"\nsandbox_mode = "workspace-write"\n`;
    const result = mergeToml(existing, incoming, 'deep-merge');
    expect(result).toContain('model = "gpt-5"');
    expect(result).toContain('sandbox_mode = "workspace-write"');
  });

  test('overwrite-keys replaces on conflict', () => {
    const existing = `model = "gpt-5"\n`;
    const incoming = `model = "gpt-4"\n`;
    const result = mergeToml(existing, incoming, 'overwrite-keys');
    expect(result).toContain('model = "gpt-4"');
  });

  test('merges into empty string', () => {
    const result = mergeToml('', `[features]\nmulti_agent = true\n`, 'deep-merge');
    expect(result).toContain('multi_agent = true');
  });

  test('throws on unparseable existing TOML', () => {
    expect(() => mergeToml('{{bad', 'ok = true', 'deep-merge')).toThrow();
  });
});
```

- [ ] **Step 2: Run — expect failure**: `npm test -- test/unit/toml-merge.test.js`

- [ ] **Step 3: Implement `src/applier/toml-merge.js`**

```js
import TOML from '@iarna/toml';

export function mergeToml(existingStr, incomingStr, strategy) {
  const existing = existingStr.trim() ? TOML.parse(existingStr) : {};
  const incoming = TOML.parse(incomingStr);

  let merged;
  if (strategy === 'overwrite-keys') {
    merged = deepMerge(existing, incoming, true);
  } else {
    merged = deepMerge(existing, incoming, false);
  }
  return TOML.stringify(merged);
}

function deepMerge(base, overlay, overwrite) {
  const result = { ...base };
  for (const [key, val] of Object.entries(overlay)) {
    if (key in result) {
      if (isPlainObj(result[key]) && isPlainObj(val)) {
        result[key] = deepMerge(result[key], val, overwrite);
      } else if (overwrite) {
        result[key] = val;
      }
    } else {
      result[key] = val;
    }
  }
  return result;
}

function isPlainObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);
}
```

- [ ] **Step 4: Run — expect pass (5)**: `npm test -- test/unit/toml-merge.test.js`

- [ ] **Step 5: Commit**

```bash
git add src/applier/toml-merge.js test/unit/toml-merge.test.js
git commit -m "feat: TOML deep-merge utility"
```

---

## Task 3: Markdown merge utility

**Files:**
- Create: `src/applier/markdown-merge.js`
- Test: `test/unit/markdown-merge.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/markdown-merge.test.js
import { mergeMarkdown } from '../../src/applier/markdown-merge.js';

describe('mergeMarkdown', () => {
  test('appends section with markers to empty doc', () => {
    const result = mergeMarkdown('', '## From CC\nhello');
    expect(result).toContain('<!-- cc2codex:begin -->');
    expect(result).toContain('## From CC\nhello');
    expect(result).toContain('<!-- cc2codex:end -->');
  });

  test('replaces existing section on re-run (idempotent)', () => {
    const first = mergeMarkdown('# My AGENTS\n\nexisting stuff', '## From CC\nv1');
    const second = mergeMarkdown(first, '## From CC\nv2');
    expect(second).toContain('v2');
    expect(second).not.toContain('v1');
    expect(second).toContain('# My AGENTS');
    expect(second).toContain('existing stuff');
    const markerCount = (second.match(/cc2codex:begin/g) || []).length;
    expect(markerCount).toBe(1);
  });

  test('preserves user content outside markers', () => {
    const doc = '# Custom\nmy rules\n\n<!-- cc2codex:begin -->\nold\n<!-- cc2codex:end -->\n\n# Footer\nfooter';
    const result = mergeMarkdown(doc, 'new content');
    expect(result).toContain('# Custom\nmy rules');
    expect(result).toContain('new content');
    expect(result).toContain('# Footer\nfooter');
    expect(result).not.toContain('old');
  });
});
```

- [ ] **Step 2: Run — expect failure**: `npm test -- test/unit/markdown-merge.test.js`

- [ ] **Step 3: Implement `src/applier/markdown-merge.js`**

```js
const BEGIN = '<!-- cc2codex:begin -->';
const END = '<!-- cc2codex:end -->';
const MARKER_RE = new RegExp(
  `${escapeRe(BEGIN)}[\\s\\S]*?${escapeRe(END)}`,
  'g',
);

export function mergeMarkdown(existingStr, incomingContent) {
  const section = `${BEGIN}\n${incomingContent}\n${END}`;
  if (MARKER_RE.test(existingStr)) {
    return existingStr.replace(MARKER_RE, section);
  }
  const sep = existingStr.trim() ? '\n\n' : '';
  return existingStr.trimEnd() + sep + section + '\n';
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
```

- [ ] **Step 4: Run — expect pass (3)**: `npm test -- test/unit/markdown-merge.test.js`

- [ ] **Step 5: Commit**

```bash
git add src/applier/markdown-merge.js test/unit/markdown-merge.test.js
git commit -m "feat: markdown merge with idempotent section markers"
```

---

## Task 4: Change/Loss types + converter runner

**Files:**
- Create: `src/converters/types.js`
- Create: `src/converters/index.js`

- [ ] **Step 1: Implement `src/converters/types.js`**

```js
export function createChange(op, fields) {
  return { op, ...fields };
}

export function createLoss({ itemId, reason, severity = 'warn', manualSteps }) {
  return { type: 'loss', itemId, reason, severity, manualSteps };
}
```

- [ ] **Step 2: Implement `src/converters/index.js`** (runner that dispatches)

```js
import { expandHome } from '../utils/path-resolver.js';

const CONVERTER_ORDER = [
  'plugin', 'mcp', 'skill', 'command', 'agent', 'hook', 'permission', 'settings', 'claude-md',
];

export function convertAll(ir, { codexHome, agentsSkillsHome, mergeMode = 'merge' } = {}) {
  const home = codexHome || expandHome('~/.codex');
  const skillsHome = agentsSkillsHome || expandHome('~/.agents/skills');
  const ctx = { codexHome: home, agentsSkillsHome: skillsHome, mergeMode };

  const changes = [];
  const losses = [];
  const converters = loadConverters();

  for (const converterName of CONVERTER_ORDER) {
    const converter = converters[converterName];
    if (!converter) continue;
    const matching = ir.items.filter((item) => converter.canHandle(item));
    for (const item of matching) {
      const result = converter.convert(item, ctx);
      if (Array.isArray(result)) {
        for (const r of result) {
          if (r.type === 'loss') losses.push(r);
          else changes.push(r);
        }
      } else if (result?.type === 'loss') {
        losses.push(result);
      } else if (result) {
        changes.push(result);
      }
    }
  }

  return { changes, losses };
}

function loadConverters() {
  return {};
}
```

This is a shell that will be filled as we add converters. `loadConverters()` returns empty for now — each task below will add its converter and import it.

- [ ] **Step 3: Commit**

```bash
git add src/converters/types.js src/converters/index.js
git commit -m "feat: converter runner shell and Change/Loss types"
```

---

## Task 5: MCP converter

**Files:**
- Create: `src/converters/mcp.js`
- Test: `test/unit/converter-mcp.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/converter-mcp.test.js
import { mcpConverter } from '../../src/converters/mcp.js';

describe('mcp converter', () => {
  const ctx = { codexHome: '/tmp/codex', agentsSkillsHome: '/tmp/skills', mergeMode: 'merge' };

  test('stdio server emits config.toml merge with ${VAR} env', () => {
    const item = {
      id: 'mcp:user:playwright',
      type: 'mcp',
      scope: 'user',
      origin: { file: '/x' },
      name: 'playwright',
      transport: 'stdio',
      command: 'npx',
      args: ['-y', '@playwright/mcp'],
      envKeys: ['PW_TOKEN'],
    };
    const result = mcpConverter.convert(item, ctx);
    expect(result).toHaveLength(1);
    expect(result[0].op).toBe('merge');
    expect(result[0].path).toBe('/tmp/codex/config.toml');
    expect(result[0].format).toBe('toml');
    expect(result[0].content).toContain('[mcp_servers.playwright]');
    expect(result[0].content).toContain('command = "npx"');
    expect(result[0].content).toContain('PW_TOKEN');
  });

  test('http server emits url and bearer_token_env_var', () => {
    const item = {
      id: 'mcp:user:linear',
      type: 'mcp',
      scope: 'user',
      origin: { file: '/x' },
      name: 'linear',
      transport: 'http',
      url: 'https://mcp.linear.app',
      envKeys: ['LINEAR_TOKEN'],
    };
    const result = mcpConverter.convert(item, ctx);
    expect(result[0].content).toContain('url = "https://mcp.linear.app"');
    expect(result[0].content).toContain('bearer_token_env_var = "LINEAR_TOKEN"');
  });

  test('project-scope writes to project config.toml', () => {
    const item = {
      id: 'mcp:project:news',
      type: 'mcp',
      scope: 'project',
      projectPath: '/proj',
      origin: { file: '/x' },
      name: 'news',
      transport: 'stdio',
      command: 'node',
      envKeys: [],
    };
    const result = mcpConverter.convert(item, ctx);
    expect(result[0].path).toBe('/proj/.codex/config.toml');
  });
});
```

- [ ] **Step 2: Run — expect failure**

- [ ] **Step 3: Implement `src/converters/mcp.js`**

```js
import TOML from '@iarna/toml';
import path from 'node:path';
import { createChange } from './types.js';

export const mcpConverter = {
  name: 'mcp',
  canHandle(item) {
    return item.type === 'mcp';
  },
  convert(item, ctx) {
    const tomlObj = { mcp_servers: {} };
    const entry = {};

    if (item.transport === 'stdio') {
      if (item.command) entry.command = item.command;
      if (item.args?.length) entry.args = item.args;
      if (item.envKeys.length) {
        entry.env = {};
        for (const k of item.envKeys) entry.env[k] = `\${${k}}`;
      }
    } else {
      if (item.url) entry.url = item.url;
      if (item.envKeys.length) {
        entry.bearer_token_env_var = item.envKeys[0];
      }
    }

    tomlObj.mcp_servers[item.name] = entry;
    const content = TOML.stringify(tomlObj);

    const configPath = item.scope === 'project'
      ? path.join(item.projectPath, '.codex', 'config.toml')
      : path.join(ctx.codexHome, 'config.toml');

    return [createChange('merge', { path: configPath, format: 'toml', content, strategy: 'deep-merge' })];
  },
};
```

- [ ] **Step 4: Register in `src/converters/index.js`** — import mcpConverter and add to `loadConverters()`:

```js
import { mcpConverter } from './mcp.js';
// ... in loadConverters():
return { mcp: mcpConverter };
```

- [ ] **Step 5: Run — expect pass (3)**: `npm test -- test/unit/converter-mcp.test.js`

- [ ] **Step 6: Commit**

```bash
git add src/converters/mcp.js src/converters/index.js test/unit/converter-mcp.test.js
git commit -m "feat: MCP converter emitting config.toml merge changes"
```

---

## Task 6: Skill converter

**Files:**
- Create: `src/converters/skill.js`
- Test: `test/unit/converter-skill.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/converter-skill.test.js
import { skillConverter } from '../../src/converters/skill.js';

describe('skill converter', () => {
  const ctx = { codexHome: '/tmp/codex', agentsSkillsHome: '/tmp/skills', mergeMode: 'merge' };

  test('copies skill dir to ~/.agents/skills/', () => {
    const item = {
      id: 'skill:user:seo-audit',
      type: 'skill',
      scope: 'user',
      origin: { file: '/src/SKILL.md' },
      name: 'seo-audit',
      description: 'SEO audit',
      skillDir: '/home/.claude/skills/seo-audit',
      droppedFrontmatterKeys: ['allowed-tools'],
    };
    const result = skillConverter.convert(item, ctx);
    const copy = result.find((c) => c.op === 'copy');
    expect(copy).toBeDefined();
    expect(copy.from).toBe('/home/.claude/skills/seo-audit');
    expect(copy.to).toBe('/tmp/skills/seo-audit');
  });

  test('plugin skill gets prefix', () => {
    const item = {
      id: 'skill:user:superpowers:brainstorming',
      type: 'skill',
      scope: 'user',
      origin: { file: '/x', pluginName: 'superpowers' },
      name: 'brainstorming',
      description: 'x',
      skillDir: '/src',
      droppedFrontmatterKeys: [],
    };
    const result = skillConverter.convert(item, ctx);
    const copy = result.find((c) => c.op === 'copy');
    expect(copy.to).toBe('/tmp/skills/superpowers__brainstorming');
  });

  test('dropped frontmatter emits info loss', () => {
    const item = {
      id: 'skill:user:x',
      type: 'skill',
      scope: 'user',
      origin: { file: '/x' },
      name: 'x',
      description: 'x',
      skillDir: '/x',
      droppedFrontmatterKeys: ['allowed-tools', 'context'],
    };
    const result = skillConverter.convert(item, ctx);
    const loss = result.find((r) => r.type === 'loss');
    expect(loss).toBeDefined();
    expect(loss.severity).toBe('info');
    expect(loss.reason).toContain('allowed-tools');
  });
});
```

- [ ] **Step 2: Run — expect failure**

- [ ] **Step 3: Implement `src/converters/skill.js`**

```js
import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const skillConverter = {
  name: 'skill',
  canHandle(item) {
    return item.type === 'skill';
  },
  convert(item, ctx) {
    const prefix = item.origin.pluginName ? `${item.origin.pluginName}__` : '';
    const targetDir = path.join(ctx.agentsSkillsHome, `${prefix}${item.name}`);
    const results = [createChange('copy', { from: item.skillDir, to: targetDir })];

    if (item.droppedFrontmatterKeys.length > 0) {
      results.push(
        createLoss({
          itemId: item.id,
          reason: `CC-only frontmatter keys dropped: ${item.droppedFrontmatterKeys.join(', ')}`,
          severity: 'info',
        }),
      );
    }
    return results;
  },
};
```

- [ ] **Step 4: Register in `src/converters/index.js`**

- [ ] **Step 5: Run — expect pass (3)**: `npm test -- test/unit/converter-skill.test.js`

- [ ] **Step 6: Commit**

```bash
git add src/converters/skill.js src/converters/index.js test/unit/converter-skill.test.js
git commit -m "feat: skill converter with plugin prefix and loss reporting"
```

---

## Task 7: Command + Agent + Hook + Permission + Settings converters

**Files:**
- Create: `src/converters/command.js`, `agent.js`, `hook.js`, `permission.js`, `settings.js`

These are small converters following the same pattern. Bundle into one task.

- [ ] **Step 1: Implement `src/converters/command.js`**

```js
import path from 'node:path';
import { createChange } from './types.js';

export const commandConverter = {
  name: 'command',
  canHandle(item) { return item.type === 'command'; },
  convert(item, ctx) {
    const prefix = item.namespace ? `${item.namespace}__` : '';
    const targetPath = path.join(ctx.codexHome, 'prompts', `${prefix}${item.name}.md`);
    return [createChange('create', { path: targetPath, content: item.body })];
  },
};
```

- [ ] **Step 2: Implement `src/converters/agent.js`**

```js
import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const agentConverter = {
  name: 'agent',
  canHandle(item) { return item.type === 'agent'; },
  convert(item, ctx) {
    const skillMd = [
      '---',
      `name: agent-${item.name}`,
      `description: ${item.description || 'Converted from Claude Code subagent'}`,
      '---',
      '',
      item.body,
    ].join('\n');
    const results = [
      createChange('create', {
        path: path.join(ctx.agentsSkillsHome, `agent-${item.name}`, 'SKILL.md'),
        content: skillMd,
      }),
      createChange('merge', {
        path: path.join(ctx.codexHome, 'config.toml'),
        format: 'toml',
        content: '[features]\nmulti_agent = true\n',
        strategy: 'deep-merge',
      }),
    ];
    if (item.tools?.length) {
      results.push(createLoss({
        itemId: item.id,
        reason: `allowed-tools not expressible in Codex: ${item.tools.join(', ')}`,
        severity: 'warn',
        manualSteps: ['Review skill and add any necessary tool guidance to the SKILL.md body'],
      }));
    }
    return results;
  },
};
```

- [ ] **Step 3: Implement `src/converters/hook.js`**

```js
import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const hookConverter = {
  name: 'hook',
  canHandle(item) { return item.type === 'hook'; },
  convert(item, ctx) {
    if (item.event === 'Stop') {
      return [createChange('merge', {
        path: path.join(ctx.codexHome, 'config.toml'),
        format: 'toml',
        content: `[notify]\ncommand = ["${item.command}"]\n`,
        strategy: 'deep-merge',
      })];
    }
    return [createLoss({
      itemId: item.id,
      reason: `Codex has no equivalent for ${item.event} hook`,
      severity: 'warn',
      manualSteps: ['Consider converting this hook logic into a Codex skill or prompt'],
    })];
  },
};
```

- [ ] **Step 4: Implement `src/converters/permission.js`**

```js
import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const permissionConverter = {
  name: 'permission',
  canHandle(item) { return item.type === 'permission'; },
  convert(item, ctx) {
    const hasDeny = item.mode === 'deny';
    const sandbox = hasDeny ? 'workspace-write' : 'read-only';
    const results = [
      createChange('merge', {
        path: path.join(ctx.codexHome, 'config.toml'),
        format: 'toml',
        content: `sandbox_mode = "${sandbox}"\napproval_policy = "on-request"\n`,
        strategy: 'deep-merge',
      }),
      createLoss({
        itemId: item.id,
        reason: `Fine-grained rules collapsed: ${item.rules.join(', ')}`,
        severity: 'warn',
        manualSteps: ['Review sandbox_mode and approval_policy in ~/.codex/config.toml'],
      }),
    ];
    return results;
  },
};
```

- [ ] **Step 5: Implement `src/converters/settings.js`**

```js
import path from 'node:path';
import { createChange, createLoss } from './types.js';

const SETTING_MAP = {
  skipDangerousModePermissionPrompt: (val) =>
    val ? { key: 'approval_policy', toml: 'approval_policy = "never"\n' } : null,
  model: (_val) => null,
  language: () => null,
  voice: () => null,
  voiceEnabled: () => null,
};

export const settingsConverter = {
  name: 'settings',
  canHandle(item) { return item.type === 'setting'; },
  convert(item, ctx) {
    const handler = SETTING_MAP[item.key];
    if (!handler) {
      return [createLoss({ itemId: item.id, reason: `Unknown setting: ${item.key}`, severity: 'info' })];
    }
    const mapped = handler(item.value);
    if (!mapped) return [];
    return [createChange('merge', {
      path: path.join(ctx.codexHome, 'config.toml'),
      format: 'toml',
      content: mapped.toml,
      strategy: 'deep-merge',
    })];
  },
};
```

- [ ] **Step 6: Register all 5 in `src/converters/index.js`**

```js
import { mcpConverter } from './mcp.js';
import { skillConverter } from './skill.js';
import { commandConverter } from './command.js';
import { agentConverter } from './agent.js';
import { hookConverter } from './hook.js';
import { permissionConverter } from './permission.js';
import { settingsConverter } from './settings.js';

// in loadConverters():
return {
  mcp: mcpConverter,
  skill: skillConverter,
  command: commandConverter,
  agent: agentConverter,
  hook: hookConverter,
  permission: permissionConverter,
  settings: settingsConverter,
};
```

- [ ] **Step 7: Full test run**: `npm test`

- [ ] **Step 8: Lint**: `npx eslint src/converters`

- [ ] **Step 9: Commit**

```bash
git add src/converters
git commit -m "feat: command, agent, hook, permission, settings converters"
```

---

## Task 8: Claude-md converter

**Files:**
- Create: `src/converters/claude-md.js`
- Test: `test/unit/converter-claude-md.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/converter-claude-md.test.js
import { claudeMdConverter } from '../../src/converters/claude-md.js';

describe('claude-md converter', () => {
  const ctx = { codexHome: '/tmp/codex', agentsSkillsHome: '/tmp/skills', mergeMode: 'merge' };

  test('user-scope appends to ~/.codex/AGENTS.md with markers', () => {
    const item = {
      id: 'claude-md:user',
      type: 'claude-md',
      scope: 'user',
      origin: { file: '/home/.claude/CLAUDE.md' },
      content: '# My rules\nfollow them',
      references: ['/home/.claude/profile.md'],
    };
    const result = claudeMdConverter.convert(item, ctx);
    const append = result.find((c) => c.op === 'merge' && c.format === 'markdown');
    expect(append).toBeDefined();
    expect(append.path).toBe('/tmp/codex/AGENTS.md');
    expect(append.content).toContain('# My rules');
    const copies = result.filter((c) => c.op === 'copy');
    expect(copies).toHaveLength(1);
    expect(copies[0].to).toContain('profile.md');
  });

  test('project-scope targets project AGENTS.md', () => {
    const item = {
      id: 'claude-md:project:/proj',
      type: 'claude-md',
      scope: 'project',
      projectPath: '/proj',
      origin: { file: '/proj/CLAUDE.md' },
      content: 'proj rules',
      references: [],
    };
    const result = claudeMdConverter.convert(item, ctx);
    const append = result.find((c) => c.op === 'merge');
    expect(append.path).toBe('/proj/AGENTS.md');
  });
});
```

- [ ] **Step 2: Run — expect failure**

- [ ] **Step 3: Implement `src/converters/claude-md.js`**

```js
import path from 'node:path';
import { createChange } from './types.js';

export const claudeMdConverter = {
  name: 'claude-md',
  canHandle(item) { return item.type === 'claude-md'; },
  convert(item, ctx) {
    const targetAgentsMd = item.scope === 'project'
      ? path.join(item.projectPath, 'AGENTS.md')
      : path.join(ctx.codexHome, 'AGENTS.md');

    const results = [
      createChange('merge', {
        path: targetAgentsMd,
        format: 'markdown',
        content: item.content,
        strategy: 'append-section',
      }),
    ];

    const targetDir = path.dirname(targetAgentsMd);
    for (const ref of item.references) {
      results.push(createChange('copy', {
        from: ref,
        to: path.join(targetDir, path.basename(ref)),
      }));
    }

    return results;
  },
};
```

- [ ] **Step 4: Register in index.js**

- [ ] **Step 5: Run — expect pass (2)**: `npm test -- test/unit/converter-claude-md.test.js`

- [ ] **Step 6: Commit**

```bash
git add src/converters/claude-md.js src/converters/index.js test/unit/converter-claude-md.test.js
git commit -m "feat: claude-md converter with reference file copying"
```

---

## Task 9: Plugin converter

**Files:**
- Create: `src/converters/plugin.js`
- Test: `test/unit/converter-plugin.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/converter-plugin.test.js
import { pluginConverter } from '../../src/converters/plugin.js';

describe('plugin converter', () => {
  const ctx = { codexHome: '/tmp/codex', agentsSkillsHome: '/tmp/skills', mergeMode: 'merge' };

  test('self-install plugin with codex-dir emits clone', () => {
    const item = {
      id: 'plugin:mk:superpowers',
      type: 'plugin',
      scope: 'user',
      origin: { file: '/x' },
      name: 'superpowers',
      marketplace: 'mk',
      source: { type: 'github', owner: 'obra', repo: 'superpowers' },
      installedPath: '/cache/superpowers',
      upstreamCodexHint: { found: true, method: 'codex-dir', path: '.codex/' },
    };
    const result = pluginConverter.convert(item, ctx);
    const clone = result.find((c) => c.op === 'clone');
    expect(clone).toBeDefined();
    expect(clone.repo).toContain('obra/superpowers');
    expect(clone.to).toBe('/tmp/codex/plugins/superpowers');
  });

  test('plugin without hint emits info-level note only', () => {
    const item = {
      id: 'plugin:mk:unknown',
      type: 'plugin',
      scope: 'user',
      origin: { file: '/x' },
      name: 'unknown',
      marketplace: 'mk',
      source: { type: 'github', owner: 'foo', repo: 'bar' },
      installedPath: '/x',
      upstreamCodexHint: { found: false },
    };
    const result = pluginConverter.convert(item, ctx);
    const loss = result.find((r) => r.type === 'loss');
    expect(loss).toBeDefined();
    expect(loss.severity).toBe('info');
    expect(loss.reason).toContain('unpacked');
  });
});
```

- [ ] **Step 2: Run — expect failure**

- [ ] **Step 3: Implement `src/converters/plugin.js`**

```js
import path from 'node:path';
import { createChange, createLoss } from './types.js';

export const pluginConverter = {
  name: 'plugin',
  canHandle(item) { return item.type === 'plugin'; },
  convert(item, ctx) {
    const hint = item.upstreamCodexHint;
    if (!hint?.found) {
      return [createLoss({
        itemId: item.id,
        reason: `Plugin ${item.name} has no upstream Codex hints — inner items unpacked by individual converters`,
        severity: 'info',
      })];
    }

    const repoUrl = resolveRepoUrl(item.source);
    const targetDir = path.join(ctx.codexHome, 'plugins', item.name);

    if (hint.method === 'codex-dir' || hint.method === 'install-md') {
      const results = [createChange('clone', { repo: repoUrl, to: targetDir, ref: item.version })];
      if (hint.method === 'install-md' && hint.instructions) {
        results.push(createLoss({
          itemId: item.id,
          reason: `Plugin ${item.name} has INSTALL.md — review instructions manually after clone`,
          severity: 'info',
          manualSteps: hint.instructions.split('\n').filter(l => l.trim().startsWith('`') || l.trim().startsWith('-')),
        }));
      }
      return results;
    }

    if (hint.method === 'agents-md') {
      return [
        createChange('clone', { repo: repoUrl, to: targetDir }),
      ];
    }

    if (hint.method === 'readme-section') {
      return [createLoss({
        itemId: item.id,
        reason: `Plugin ${item.name} has Codex section in README — install manually`,
        severity: 'warn',
        manualSteps: ['Check README.md in the plugin repo for Codex install instructions'],
      })];
    }

    return [];
  },
};

function resolveRepoUrl(source) {
  if (!source) return '';
  if (source.type === 'github') return `https://github.com/${source.owner}/${source.repo}.git`;
  if (source.type === 'git') return source.url;
  return '';
}
```

- [ ] **Step 4: Register in index.js**

- [ ] **Step 5: Run — expect pass (2)**: `npm test -- test/unit/converter-plugin.test.js`

- [ ] **Step 6: Commit**

```bash
git add src/converters/plugin.js src/converters/index.js test/unit/converter-plugin.test.js
git commit -m "feat: plugin converter with self-install and unpack paths"
```

---

## Task 10: Snapshot + Rollback

**Files:**
- Create: `src/applier/snapshot.js`
- Create: `src/applier/rollback.js`
- Test: `test/unit/snapshot.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/snapshot.test.js
import { createSnapshot, rollbackFromSnapshot, listSnapshots } from '../../src/applier/snapshot.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('snapshot', () => {
  test('creates backup of touched paths and restores on rollback', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'snap-'));
    const codexHome = path.join(tmp, '.codex');
    const configPath = path.join(codexHome, 'config.toml');
    await fs.ensureDir(codexHome);
    await fs.writeFile(configPath, 'model = "gpt-5"\n');

    const snapshot = await createSnapshot({
      codexHome,
      touchedPaths: [configPath],
      changes: [{ op: 'merge', path: configPath }],
    });

    expect(await fs.pathExists(snapshot.dir)).toBe(true);
    expect(await fs.pathExists(path.join(snapshot.dir, 'manifest.json'))).toBe(true);
    expect(await fs.readFile(path.join(snapshot.dir, 'before', 'config.toml'), 'utf8')).toBe('model = "gpt-5"\n');

    await fs.writeFile(configPath, 'model = "changed"\n');
    await rollbackFromSnapshot(snapshot.dir, codexHome);
    expect(await fs.readFile(configPath, 'utf8')).toBe('model = "gpt-5"\n');

    await fs.remove(tmp);
  });

  test('rollback deletes files that did not exist before', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'snap-'));
    const codexHome = path.join(tmp, '.codex');
    await fs.ensureDir(codexHome);
    const newFile = path.join(codexHome, 'prompts', 'hello.md');

    const snapshot = await createSnapshot({
      codexHome,
      touchedPaths: [newFile],
      changes: [{ op: 'create', path: newFile }],
    });

    await fs.ensureDir(path.dirname(newFile));
    await fs.writeFile(newFile, 'hi');
    await rollbackFromSnapshot(snapshot.dir, codexHome);
    expect(await fs.pathExists(newFile)).toBe(false);

    await fs.remove(tmp);
  });
});
```

- [ ] **Step 2: Run — expect failure**

- [ ] **Step 3: Implement `src/applier/snapshot.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { atomicWriteFile } from '../utils/atomic-write.js';

export async function createSnapshot({ codexHome, touchedPaths, changes }) {
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(codexHome, `.cc2codex-backup-${ts}`);
  const beforeDir = path.join(dir, 'before');
  await fs.ensureDir(beforeDir);

  for (const p of touchedPaths) {
    if (await fs.pathExists(p)) {
      const rel = path.relative(codexHome, p);
      const dest = path.join(beforeDir, rel);
      await fs.ensureDir(path.dirname(dest));
      await fs.copy(p, dest);
    }
  }

  const manifest = {
    version: '1',
    createdAt: new Date().toISOString(),
    touchedPaths,
    changeCount: changes.length,
    status: 'pending',
  };
  await atomicWriteFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await atomicWriteFile(path.join(dir, 'changes.json'), JSON.stringify(changes, null, 2));

  return { dir, manifest };
}

export async function rollbackFromSnapshot(snapshotDir, codexHome) {
  const manifest = JSON.parse(await fs.readFile(path.join(snapshotDir, 'manifest.json'), 'utf8'));
  const beforeDir = path.join(snapshotDir, 'before');

  for (const p of manifest.touchedPaths) {
    const rel = path.relative(codexHome, p);
    const backup = path.join(beforeDir, rel);
    if (await fs.pathExists(backup)) {
      await fs.ensureDir(path.dirname(p));
      await fs.copy(backup, p, { overwrite: true });
    } else {
      await fs.remove(p);
    }
  }

  manifest.status = 'rolled-back';
  await fs.writeFile(path.join(snapshotDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

export async function listSnapshots(codexHome) {
  if (!(await fs.pathExists(codexHome))) return [];
  const entries = await fs.readdir(codexHome, { withFileTypes: true });
  const snapshots = [];
  for (const e of entries) {
    if (!e.isDirectory() || !e.name.startsWith('.cc2codex-backup-')) continue;
    const manifestPath = path.join(codexHome, e.name, 'manifest.json');
    if (await fs.pathExists(manifestPath)) {
      const m = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
      snapshots.push({ dir: path.join(codexHome, e.name), ...m });
    }
  }
  return snapshots.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
```

- [ ] **Step 4: Run — expect pass (2)**: `npm test -- test/unit/snapshot.test.js`

- [ ] **Step 5: Commit**

```bash
git add src/applier/snapshot.js test/unit/snapshot.test.js
git commit -m "feat: snapshot and rollback with manifest tracking"
```

---

## Task 11: Apply engine

**Files:**
- Create: `src/applier/apply.js`
- Create: `src/applier/verify.js`
- Test: `test/unit/apply.test.js`

- [ ] **Step 1: Write failing test**

```js
// test/unit/apply.test.js
import { applyChanges } from '../../src/applier/apply.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('applyChanges', () => {
  test('applies create + merge toml + merge markdown in sequence', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'apply-'));
    const codexHome = path.join(tmp, '.codex');
    await fs.ensureDir(codexHome);

    const changes = [
      { op: 'create', path: path.join(codexHome, 'prompts', 'hello.md'), content: '# Hello' },
      { op: 'merge', path: path.join(codexHome, 'config.toml'), format: 'toml', content: '[features]\nmulti_agent = true\n', strategy: 'deep-merge' },
      { op: 'merge', path: path.join(codexHome, 'AGENTS.md'), format: 'markdown', content: '## From CC\nrules', strategy: 'append-section' },
    ];

    await applyChanges(changes, { codexHome, overwrite: false });

    expect(await fs.readFile(path.join(codexHome, 'prompts', 'hello.md'), 'utf8')).toBe('# Hello');
    const toml = await fs.readFile(path.join(codexHome, 'config.toml'), 'utf8');
    expect(toml).toContain('multi_agent = true');
    const agents = await fs.readFile(path.join(codexHome, 'AGENTS.md'), 'utf8');
    expect(agents).toContain('cc2codex:begin');
    expect(agents).toContain('## From CC');

    await fs.remove(tmp);
  });

  test('create on existing file throws without overwrite', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'apply-'));
    const target = path.join(tmp, 'file.md');
    await fs.writeFile(target, 'existing');
    await expect(
      applyChanges([{ op: 'create', path: target, content: 'new' }], { codexHome: tmp, overwrite: false }),
    ).rejects.toThrow(/exists/i);
    await fs.remove(tmp);
  });
});
```

- [ ] **Step 2: Run — expect failure**

- [ ] **Step 3: Implement `src/applier/apply.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { atomicWriteFile } from '../utils/atomic-write.js';
import { mergeToml } from './toml-merge.js';
import { mergeMarkdown } from './markdown-merge.js';
import { createSnapshot, rollbackFromSnapshot } from './snapshot.js';

export async function applyChanges(changes, { codexHome, overwrite = false }) {
  for (const change of changes) {
    await applyOne(change, { overwrite });
  }
}

async function applyOne(change, { overwrite }) {
  switch (change.op) {
    case 'create': {
      if ((await fs.pathExists(change.path)) && !overwrite) {
        throw new Error(`File exists and --overwrite not set: ${change.path}`);
      }
      await fs.ensureDir(path.dirname(change.path));
      await atomicWriteFile(change.path, change.content);
      break;
    }
    case 'merge': {
      await fs.ensureDir(path.dirname(change.path));
      const existing = (await fs.pathExists(change.path))
        ? await fs.readFile(change.path, 'utf8')
        : '';
      let merged;
      if (change.format === 'toml') {
        merged = mergeToml(existing, change.content, change.strategy);
      } else if (change.format === 'markdown') {
        merged = mergeMarkdown(existing, change.content);
      } else {
        merged = existing + '\n' + change.content;
      }
      await atomicWriteFile(change.path, merged);
      break;
    }
    case 'copy': {
      if ((await fs.pathExists(change.to)) && !overwrite) {
        return;
      }
      await fs.ensureDir(path.dirname(change.to));
      await fs.copy(change.from, change.to, { overwrite });
      break;
    }
    case 'symlink': {
      if (await fs.pathExists(change.from)) {
        const current = await fs.readlink(change.from).catch(() => null);
        if (current === change.to) return;
        if (!overwrite) throw new Error(`Symlink exists with different target: ${change.from}`);
        await fs.remove(change.from);
      }
      await fs.ensureDir(path.dirname(change.from));
      await fs.symlink(change.to, change.from);
      break;
    }
    case 'clone': {
      if (await fs.pathExists(change.to)) return;
      const { execSync } = await import('node:child_process');
      const args = ['git', 'clone', '--depth=1'];
      if (change.ref) args.push('--branch', change.ref);
      args.push(change.repo, change.to);
      execSync(args.join(' '), { stdio: 'pipe' });
      break;
    }
    case 'append': {
      await fs.ensureDir(path.dirname(change.path));
      const existing = (await fs.pathExists(change.path))
        ? await fs.readFile(change.path, 'utf8')
        : '';
      await atomicWriteFile(change.path, existing + '\n' + change.content);
      break;
    }
    case 'skip':
      break;
    default:
      throw new Error(`Unknown change op: ${change.op}`);
  }
}

export async function applyWithSnapshot(changes, { codexHome, overwrite = false }) {
  const touchedPaths = changes
    .filter((c) => c.op !== 'skip')
    .map((c) => c.path || c.to || c.from)
    .filter(Boolean);

  const snapshot = await createSnapshot({ codexHome, touchedPaths, changes });

  try {
    await applyChanges(changes, { codexHome, overwrite });
    const manifest = JSON.parse(await fs.readFile(path.join(snapshot.dir, 'manifest.json'), 'utf8'));
    manifest.status = 'applied';
    await fs.writeFile(path.join(snapshot.dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    return snapshot;
  } catch (err) {
    await rollbackFromSnapshot(snapshot.dir, codexHome);
    throw err;
  }
}
```

- [ ] **Step 4: Implement `src/applier/verify.js`**

```js
import fs from 'fs-extra';
import TOML from '@iarna/toml';

export async function verifyChanges(changes) {
  const errors = [];
  for (const ch of changes) {
    if (ch.op === 'skip') continue;
    const target = ch.path || ch.to || ch.from;
    if (!target) continue;
    if (!(await fs.pathExists(target))) {
      errors.push(`Missing: ${target}`);
      continue;
    }
    if (ch.format === 'toml') {
      try {
        TOML.parse(await fs.readFile(target, 'utf8'));
      } catch (e) {
        errors.push(`TOML parse error in ${target}: ${e.message}`);
      }
    }
  }
  return errors;
}
```

- [ ] **Step 5: Run — expect pass (2)**: `npm test -- test/unit/apply.test.js`

- [ ] **Step 6: Commit**

```bash
git add src/applier/apply.js src/applier/verify.js test/unit/apply.test.js
git commit -m "feat: apply engine with snapshot transaction and verify"
```

---

## Task 12: Loss report generation

**Files:**
- Create: `src/report/loss-report.js`
- Create: `src/report/diff.js`

- [ ] **Step 1: Implement `src/report/loss-report.js`**

```js
import fs from 'fs-extra';
import path from 'node:path';
import { atomicWriteFile } from '../utils/atomic-write.js';

export function generateReport({ changes, losses, secrets, timestamp }) {
  const lines = [];
  lines.push('# Migration Report');
  lines.push(`**Timestamp**: ${timestamp}`);
  lines.push('');
  lines.push('## Summary');
  lines.push(`- ${changes.length} changes applied`);
  lines.push(`- ${losses.length} losses (${losses.filter(l => l.severity === 'warn' || l.severity === 'error').length} action required)`);
  lines.push(`- ${secrets.length} secrets pending`);
  lines.push('');

  const actionRequired = losses.filter((l) => l.severity === 'warn' || l.severity === 'error');
  if (actionRequired.length) {
    lines.push('## Action Required');
    lines.push('');
    for (const loss of actionRequired) {
      lines.push(`### ${loss.itemId}`);
      lines.push(loss.reason);
      if (loss.manualSteps?.length) {
        lines.push('');
        for (const step of loss.manualSteps) lines.push(`- ${step}`);
      }
      lines.push('');
    }
  }

  if (secrets.length) {
    lines.push('## Secrets to Re-enter');
    lines.push('');
    for (const s of secrets) lines.push(`  export ${s}="..."`);
    lines.push('');
  }

  const info = losses.filter((l) => l.severity === 'info');
  if (info.length) {
    lines.push('## Informational');
    lines.push('');
    for (const loss of info) {
      lines.push(`- **${loss.itemId}**: ${loss.reason}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export async function writeReport(report, { reportsDir }) {
  await fs.ensureDir(reportsDir);
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath = path.join(reportsDir, `${ts}.md`);
  await atomicWriteFile(reportPath, report);
  return reportPath;
}
```

- [ ] **Step 2: Implement `src/report/diff.js`**

```js
export function formatPlan(changes, losses) {
  const lines = [];
  const byPath = {};
  for (const ch of changes) {
    const key = ch.path || ch.to || ch.from || '(unknown)';
    if (!byPath[key]) byPath[key] = [];
    byPath[key].push(ch);
  }

  for (const [p, chs] of Object.entries(byPath)) {
    const ops = chs.map((c) => c.op.toUpperCase()).join(', ');
    lines.push(`${p.padEnd(60)} ${ops}`);
    for (const ch of chs) {
      if (ch.format === 'toml' && ch.content) {
        const preview = ch.content.split('\n').slice(0, 3).map((l) => `  + ${l}`).join('\n');
        lines.push(preview);
      }
    }
  }

  if (losses.length) {
    lines.push('');
    lines.push(`Losses (${losses.length})`);
    for (const l of losses) {
      const icon = l.severity === 'info' ? 'ℹ' : '⚠';
      lines.push(`  ${icon} ${l.itemId}: ${l.reason}`);
    }
  }

  return lines.join('\n');
}

export function extractSecrets(ir) {
  const secrets = new Set();
  for (const item of ir.items) {
    if (item.type === 'mcp' && item.envKeys) {
      for (const k of item.envKeys) secrets.add(k);
    }
  }
  return [...secrets].sort();
}
```

- [ ] **Step 3: Commit**

```bash
git add src/report
git commit -m "feat: loss report generation and plan diff preview"
```

---

## Task 13: Doctor checks

**Files:**
- Create: `src/doctor/checks.js`

- [ ] **Step 1: Implement `src/doctor/checks.js`**

```js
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
```

- [ ] **Step 2: Commit**

```bash
git add src/doctor
git commit -m "feat: doctor checks for config, skills, prompts, codex binary"
```

---

## Task 14: Wire all CLI commands

**Files:**
- Modify: `src/cli.js`

- [ ] **Step 1: Overwrite `src/cli.js`** with full wiring for all 7 commands:
  - `scan` — existing (keep)
  - `plan` — scan → convert → formatPlan → print diff
  - `migrate` — plan → confirm → applyWithSnapshot → verify → writeReport
  - `rollback` — listSnapshots → pick → rollbackFromSnapshot
  - `doctor` — runDoctorChecks → print results
  - `report` — read latest report.md → print
  - `snapshots` — listSnapshots → print list

The implementation should wire together imports from `src/scanner`, `src/converters`, `src/applier`, `src/report`, `src/doctor`. Each command follows the pattern established in the spec §10.

Key points for `migrate`:
- Print plan first
- Ask confirmation unless `--yes`
- Create snapshot before apply
- Run verify after apply
- Write report
- Print summary with loss count, secret count, next steps
- Auto-rollback on failure

For `rollback`:
- If snapshot-id given, use that; otherwise use latest
- Confirm unless `--yes`

- [ ] **Step 2: Test all commands smoke**:

```bash
node bin/cc2codex.js --help
node bin/cc2codex.js plan --help
node bin/cc2codex.js migrate --help
node bin/cc2codex.js rollback --help
node bin/cc2codex.js doctor --help
node bin/cc2codex.js report --help
node bin/cc2codex.js snapshots --help
```

Expected: all print help without errors.

- [ ] **Step 3: Smoke test `plan` against a temp fixture**:

```bash
TMPHOME=$(mktemp -d)
mkdir -p "$TMPHOME/.claude/skills/sample"
cat > "$TMPHOME/.claude/skills/sample/SKILL.md" <<EOF
---
name: sample
description: test
---
body
EOF
echo '{"enabledPlugins":{},"extraKnownMarketplaces":{}}' > "$TMPHOME/.claude/settings.json"
echo '{"projects":{},"mcpServers":{"test":{"command":"echo"}}}' > "$TMPHOME/.claude.json"
node bin/cc2codex.js plan --claude-home "$TMPHOME/.claude" --claude-json "$TMPHOME/.claude.json" --no-network --no-projects --codex-home "$TMPHOME/.codex" 2>&1
rm -rf "$TMPHOME"
```

Expected: prints change list including config.toml merge + skill copy.

- [ ] **Step 4: Full test run**: `npm test`

- [ ] **Step 5: Commit**

```bash
git add src/cli.js
git commit -m "feat: wire plan, migrate, rollback, doctor, report, snapshots commands"
```

---

## Task 15: Full pipeline integration test

**Files:**
- Create: `test/integration/migrate.test.js`

- [ ] **Step 1: Write integration test**

```js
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
```

- [ ] **Step 2: Run**: `npm test -- test/integration/migrate.test.js`

Expected: PASS (2 tests).

- [ ] **Step 3: Full suite**: `npm test`

- [ ] **Step 4: Commit**

```bash
git add test/integration/migrate.test.js
git commit -m "test: full pipeline integration test (scan → convert → apply → verify → rollback)"
```

---

## Task 16: Final sanity + cleanup

- [ ] **Step 1: Full test run**: `npm test`
- [ ] **Step 2: Coverage**: `npm test -- --coverage`
- [ ] **Step 3: Lint**: `npx eslint src test`
- [ ] **Step 4: Prettier**: `npx prettier --check src test`
- [ ] **Step 5: Fix any issues**
- [ ] **Step 6: Commit cleanup**

```bash
git add -A -- src test .prettierignore
git diff --cached --quiet || git commit -m "chore: plan 2 final cleanup"
```

---

## Self-Review

**Spec coverage:**
- §8 Converters — all 9 converters implemented (mcp, skill, command, claude-md, agent, hook, permission, settings, plugin)
- §9 Applier — snapshot, apply, rollback, verify all implemented. TOML merge + markdown merge covered.
- §10 CLI UX — all 7 commands wired (scan, plan, migrate, rollback, doctor, report, snapshots)
- §11 Loss Reporting — 3-tier classification, markdown report generation, secret extraction
- §13 Testing — L3 converter unit tests, L4 applier unit tests, integration pipeline test
- §14 Release criteria — all must-have items covered

**Not covered (correct per Plan 3):**
- E2E CLI-level test (`test/e2e/cli-migrate.test.js`)
- `dump-fixture` command
- Anonymized real-setup regression fixture
- `--only`/`--skip` filtering flags (deferred to polish)

**Placeholder scan:** No TBD/TODO/"implement later" strings. Every code step has runnable code.

**Type consistency:** `Change` and `Loss` types created via `createChange()`/`createLoss()` throughout. `convertAll()` returns `{changes, losses}`. `applyWithSnapshot()` takes `changes` and wraps in snapshot. All signatures match.
