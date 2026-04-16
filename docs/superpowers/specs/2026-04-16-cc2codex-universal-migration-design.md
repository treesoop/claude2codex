# cc2codex — Universal Claude Code → Codex CLI Migration Tool

**Date**: 2026-04-16
**Status**: Design
**Owner**: Dion
**Target release**: v0.1.0 (MVP)

---

## 1. Purpose

Build a universal, Node.js-based CLI tool (`cc2codex`) that migrates any Claude Code setup — user-scope and project-scope — into an OpenAI Codex CLI setup with minimal loss, full safety (snapshot + rollback), and transparent reporting of anything that can't be translated.

The tool is not a syntactic 1:1 converter. It combines mechanical conversion for standard items (MCP servers, skills, commands, instructions) with **upstream repository inspection** for plugins: if the plugin's upstream repo already ships Codex install hints (`.codex/`, `INSTALL.md`, `AGENTS.md`), we honor them; otherwise we unpack the plugin mechanically into Codex's four native channels.

## 2. Goals & Non-Goals

### Goals
- Migrate any Claude Code setup to Codex CLI with a single command.
- Preserve user intent when the upstream plugin author documents it.
- Never lose data silently — every loss surfaces in a report.
- Support merging into an existing `~/.codex/` safely (non-destructive by default).
- Cover global scope (`~/.claude/`, `~/.claude.json`) and every project in `projects[]`.
- Provide snapshot, rollback, and idempotent re-runs.
- Run anywhere Node.js runs; no platform-specific binaries.

### Non-Goals (v0.1)
- Multi-target migration (Gemini CLI, Cursor, OpenCode) — reserved for v1.
- Bidirectional sync (Codex → Claude Code) — reserved for v2.
- Automated hook translation — most Claude hooks have no Codex equivalent, and they will be reported as losses for manual handling.
- Running an arbitrary upstream install script — we only read hints; we never `curl | bash`.
- Windows first-class support — best-effort, v0.1 targets macOS and Linux.

## 3. Decisions (resolved during brainstorming)

| # | Decision |
|---|---|
| 1 | New dedicated repository; during design we iterate in the local `cc2codex_migration/` workspace. |
| 2 | Target audience: every Claude Code user, not only the author. |
| 3 | Implementation language and runtime: Node.js, distributed via npm. |
| 4 | No registry. Generic converters only. Special cases are handled by `plugin.js` via upstream inspection, not a separate lookup table. |
| 5 | v0.1 target CLI: Codex only. |
| 6 | Install model: direct write to `~/.codex/` with mandatory automatic snapshot. |
| 7 | Default merge strategy: non-destructive. `--overwrite` flag required to replace existing keys. |
| 8 | Plugin handling: inspect upstream repo for Codex hints first, fall back to mechanical unpacking. |
| 9 | Migration scope: global settings + every project listed in `~/.claude.json`. |

## 4. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                       cc2codex                              │
│                                                             │
│  CLI                                                        │
│   ├─ scan      produce IR only                              │
│   ├─ plan      IR → Changes + diff preview                  │
│   ├─ migrate   plan + apply                                 │
│   ├─ rollback  restore latest/selected snapshot             │
│   ├─ doctor    post-migration verification                  │
│   ├─ report    re-print loss report                         │
│   └─ snapshots list available snapshots                     │
│                                                             │
│  Scanner ──▶ IR ──▶ Converters ──▶ Changes ──▶ Applier ──▶  │
│                                                             │
│  Safety: Snapshot → Verify → Rollback on failure            │
└─────────────────────────────────────────────────────────────┘
```

Data flow invariants:
- Scanner only reads, never writes.
- Converters are pure functions over IR; they never touch the filesystem.
- Applier is the only component that writes; it always takes a snapshot first.
- Every stage's output is serializable JSON for debugging and testing.

## 5. Repository Layout

```
cc2codex/
├── bin/cc2codex.js              ← CLI entry
├── src/
│   ├── cli.js                   ← commander/yargs wiring
│   ├── scanner/
│   │   ├── index.js             ← orchestrator
│   │   ├── user-scope.js        ← ~/.claude, ~/.claude.json
│   │   ├── project-scope.js     ← per-project .claude/, .mcp.json
│   │   ├── plugin-scanner.js    ← installed plugins + upstream probe
│   │   ├── claude-md-parser.js  ← CLAUDE.md + pointer references
│   │   ├── mcp-parser.js
│   │   ├── skill-parser.js
│   │   └── path-resolver.js
│   ├── ir/
│   │   └── schema.js            ← IR types + JSON Schema validator
│   ├── upstream/
│   │   ├── github-fetch.js      ← raw content + tree API
│   │   ├── codex-hints.js       ← detect .codex/, INSTALL.md, AGENTS.md
│   │   └── cache.js             ← ~/.cc2codex/cache/
│   ├── converters/
│   │   ├── mcp.js
│   │   ├── skill.js
│   │   ├── command.js
│   │   ├── claude-md.js
│   │   ├── agent.js             ← Claude subagent → Codex skill
│   │   ├── hook.js              ← mostly drop with report
│   │   ├── permission.js
│   │   ├── settings.js
│   │   └── plugin.js            ← branch: self-install vs unpack
│   ├── applier/
│   │   ├── snapshot.js
│   │   ├── apply.js
│   │   ├── rollback.js
│   │   ├── toml-merge.js
│   │   ├── json-merge.js
│   │   └── markdown-merge.js
│   ├── doctor/
│   │   ├── codex-bootstrap.js
│   │   └── checks.js
│   ├── report/
│   │   ├── diff.js
│   │   └── loss-report.js
│   └── utils/
│       ├── atomic-write.js
│       ├── lockfile.js
│       └── logging.js
├── test/
│   ├── fixtures/
│   │   ├── minimal/
│   │   ├── superpowers-only/
│   │   ├── multi-plugin/
│   │   ├── project-scope/
│   │   ├── pointer-claude-md/
│   │   ├── local-plugin-source/
│   │   ├── broken-toml/
│   │   ├── unknown-files/
│   │   └── upstream-repos/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── package.json
└── README.md
```

## 6. Intermediate Representation (IR)

The IR is a fully serializable JSON document persisted at `~/.cc2codex/last-scan.json`. It is the single source of truth between scanning and conversion.

```ts
type IR = {
  version: "1";
  scannedAt: string;                 // ISO timestamp
  source: {
    claudeHome: string;              // ~/.claude
    claudeJsonPath: string;          // ~/.claude.json
  };
  items: Item[];
  warnings: Warning[];
};

type Item =
  | McpItem
  | SkillItem
  | CommandItem
  | AgentItem
  | ClaudeMdItem
  | HookItem
  | PermissionItem
  | PluginItem
  | SettingItem
  | UnknownItem;

type Base = {
  id: string;                        // stable hash
  scope: "user" | "project";
  projectPath?: string;
  origin: {
    file: string;
    pluginName?: string;
  };
};

type McpItem = Base & {
  type: "mcp";
  name: string;
  transport: "stdio" | "http" | "sse";
  command?: string;
  args?: string[];
  envKeys: string[];                 // key names only; values never leave the source
  url?: string;
  headers?: Record<string, string>;
};

type SkillItem = Base & {
  type: "skill";
  name: string;
  description: string;
  skillDir: string;                  // source dir, copied verbatim
  droppedFrontmatterKeys: string[];  // CC-specific keys removed on conversion
};

type CommandItem = Base & {
  type: "command";
  name: string;
  namespace?: string;                // plugin namespace, flattened later
  body: string;
};

type AgentItem = Base & {
  type: "agent";
  name: string;
  description: string;
  tools?: string[];                  // allowed-tools — lossy
  body: string;
};

type ClaudeMdItem = Base & {
  type: "claude-md";
  content: string;
  references: string[];              // pointer pattern: other .md files referenced
};

type HookItem = Base & {
  type: "hook";
  event:
    | "SessionStart"
    | "PreToolUse"
    | "PostToolUse"
    | "UserPromptSubmit"
    | "Stop"
    | "PreCompact"
    | "Notification";
  matcher?: string;
  command: string;
};

type PermissionItem = Base & {
  type: "permission";
  mode: "allow" | "deny" | "ask";
  rules: string[];
};

type PluginItem = Base & {
  type: "plugin";
  name: string;
  marketplace: string;
  source:
    | { type: "github"; owner: string; repo: string }
    | { type: "git"; url: string }
    | { type: "directory"; path: string };
  version?: string;
  installedPath: string;
  upstreamCodexHint?: {
    found: boolean;
    method?: "codex-dir" | "install-md" | "agents-md" | "readme-section";
    path?: string;
    instructions?: string;
  };
};

type SettingItem = Base & {
  type: "setting";
  key: string;
  value: unknown;
};

type UnknownItem = Base & {
  type: "unknown";
  hint: string;
  path: string;
};

type Warning = {
  severity: "info" | "warn" | "error";
  itemId?: string;
  message: string;
  code: string;
};
```

**Invariants:**
- Secrets never appear in IR. MCP `env` emits `envKeys: string[]` only.
- Every item tracks `origin.file` for traceability and error messages.
- Unknown files become `UnknownItem` rather than being silently dropped.
- Plugin items carry upstream inspection results so converters don't re-fetch.

## 7. Scanner

Responsible for producing the IR. Reads from these sources in order:

1. `~/.claude/settings.json` — enabled plugins, extraKnownMarketplaces, global settings
2. `~/.claude/settings.local.json` — local overrides
3. `~/.claude.json` — user-scope MCP, full projects list
4. `~/.claude/CLAUDE.md` + pointer references
5. `~/.claude/skills/*/SKILL.md`
6. `~/.claude/commands/*.md`
7. `~/.claude/agents/*.md`
8. `~/.claude/plugins/cache/<marketplace>/<plugin>/<version>/` for each enabled plugin
9. For each project in `~/.claude.json:projects`:
   - `<proj>/.claude/settings.json`
   - `<proj>/.mcp.json`
   - `<proj>/CLAUDE.md`
   - `<proj>/.claude/{skills,commands,agents}/*`

### Plugin scanning detail

For each installed plugin:
1. Read `.claude-plugin/plugin.json` from the cached install.
2. Resolve marketplace source → git repo URL (GitHub owner/repo, git URL, or local directory).
3. Call `inspectUpstreamForCodex()` with a 7-day cache in `~/.cc2codex/cache/`.
4. Walk the plugin directory to produce inner `SkillItem`, `CommandItem`, `McpItem`, `HookItem` entries with `origin.pluginName` set.
5. Return the `PluginItem` plus inner items.

### Upstream probe (`inspectUpstreamForCodex`)

Check in order:
1. `.codex/INSTALL.md` (superpowers pattern)
2. `.codex/` directory presence
3. `AGENTS.md`
4. `docs/codex.md` or `docs/codex/README.md`
5. `README.md` with a `## Codex` section matched via regex

For `github` sources, use the GitHub tree + raw content API. For `git` URLs, shallow-clone into the cache. For `directory` sources, read the filesystem directly. Cache results keyed by source hash.

### Pointer-pattern CLAUDE.md

The scanner must handle Claude CLAUDE.md files that reference other Markdown files as plain text (not `@import` directives). Pattern extraction finds `(./foo.md)`, `[x](./foo.md)`, `` `foo.md` ``, `@foo.md`. Resolved paths that exist are stored in `references[]` so the converter can copy them alongside the main file.

### Safety

- Unreadable files → warning + skip (e.g., `history.jsonl`).
- Files larger than 1 MB (e.g., huge CLAUDE.md) → warning + truncate at 32 KB in IR.
- Symlinks normalized via `realpath`; loops detected and broken.
- `projects[]` entries whose path no longer exists → warning under "Stale project paths".

### Output

- `~/.cc2codex/last-scan.json` — full IR.
- Human-readable summary to stdout.

## 8. Converters

Each converter implements:

```ts
interface Converter {
  name: string;
  canHandle(item: Item): boolean;
  convert(item: Item, ctx: ConvertContext): Change[] | Loss;
}

type Change =
  | { op: "create"; path: string; content: string; mode?: number }
  | { op: "merge"; path: string; format: "toml" | "json" | "markdown"; content: string; strategy: MergeStrategy }
  | { op: "symlink"; from: string; to: string }
  | { op: "copy"; from: string; to: string }
  | { op: "clone"; repo: string; to: string; ref?: string }
  | { op: "append"; path: string; content: string; sectionMarker?: string }
  | { op: "skip"; reason: string; itemId: string };

type MergeStrategy = "deep-merge" | "append-section" | "overwrite-keys";

type Loss = {
  type: "loss";
  itemId: string;
  reason: string;
  severity: "info" | "warn" | "error";
  manualSteps?: string[];
};
```

### Per-type mapping rules

**`mcp.js`**: Emit `[mcp_servers.<name>]` TOML block. For stdio, copy `command`/`args`; for env, rewrite every value to `${KEY_NAME}` so secrets never land in `~/.codex/config.toml`. For http/sse, use `url` + `bearer_token_env_var`. Record `envKeys` in report as "secrets to re-enter".

**`skill.js`**: Copy `skillDir` verbatim to `~/.agents/skills/[<pluginPrefix>__]<name>/`. Strip CC-only frontmatter keys (`allowed-tools`, `disable-model-invocation`, `context`, `paths`, `hooks`, `agent`, `model`, `effort`). Log dropped keys as info-level losses.

**`command.js`**: Write to `~/.codex/prompts/[<pluginPrefix>__]<name>.md`. Flatten plugin namespace. Drop frontmatter fields not supported by Codex prompts.

**`claude-md.js`**: Append content to `~/.codex/AGENTS.md` (or `<project>/AGENTS.md`) inside `<!-- cc2codex:begin -->` / `<!-- cc2codex:end -->` markers. Copy referenced pointer files alongside so relative links still resolve. Truncate to 32 KiB with warning if oversized.

**`agent.js`**: Convert Claude subagent into a Codex skill under `~/.agents/skills/agent-<name>/`. Append `[features] multi_agent = true` to `config.toml`. Log `allowed-tools` as loss.

**`hook.js`**: Only `Stop` maps cleanly to `[notify]`. All other events become `Loss` entries with severity `warn` and a `manualSteps` list suggesting skill or prompt rewrites.

**`permission.js`**: Collapse fine-grained `allow`/`deny` rules to `sandbox_mode` + `approval_policy`. Heuristic: presence of filesystem deny rules → `workspace-write`; otherwise `read-only`. Record the original rules verbatim in the loss report so the user can verify.

**`settings.js`**: Apply a small mapping table. `skipDangerousModePermissionPrompt` → `approval_policy = "never"`. `model` → mapped via `mapClaudeModelToCodex()`. `language`, `voice`, telemetry settings → dropped silently.

**`plugin.js`** (core branch):

```js
if (item.upstreamCodexHint?.found) {
  switch (method) {
    case "codex-dir":
      return [
        { op: "clone", repo: source.url, to: `~/.codex/plugins/${name}`, ref: version },
        ...parseInstallInstructions(hint.instructions),
      ];
    case "install-md":
      return parseOrLoss(hint.instructions);
    case "agents-md":
      return [
        { op: "clone", repo: source.url, to: `~/.codex/plugins/${name}` },
        { op: "copy", from: `${clonePath}/AGENTS.md`, to: `~/.codex/plugins/${name}/AGENTS.md` },
      ];
  }
} else {
  // mechanical unpack — inner items already exist as separate IR items and will be
  // handled by the per-type converters. PluginItem itself emits no changes, only
  // an info-level note recording that the plugin was unpacked.
  return [];
}
```

### Converter execution order

`plugin` → `mcp` → `skill` → `command` → `agent` → `hook` → `permission` → `settings` → `claude-md`.

Order only matters for determinism; converters that target `config.toml` all use `deep-merge`, so they are independent.

## 9. Applier

### Execution pipeline

1. **Precheck** — paths, permissions, free space, lockfile.
2. **Snapshot** — copy every `touchedPath` into a timestamped backup.
3. **Apply** — execute Changes sequentially, collecting applied operations.
4. **Verify** — re-read written files and parse-check TOML/Markdown.
5. **Commit** — mark snapshot `status=applied` on success.
6. **Rollback** — on any failure, restore from snapshot and rethrow.

### Snapshot layout

```
~/.codex/.cc2codex-backup-<ISO>/
├── manifest.json           status, timestamps, touchedPaths, changeCount
├── before/                 original contents of every touched file
│   ├── config.toml
│   ├── AGENTS.md
│   └── ...
└── changes.json            the Change[] being applied (for rollback & audit)
```

Only `touchedPaths` are backed up; the tool never copies the entire `~/.codex`.

### Merge implementation

**TOML** (`@iarna/toml`): parse existing → parse new → deep-merge object graph. Arrays concatenate with dedup on full-element equality. Comments are preserved on a best-effort basis; if they cannot be preserved, emit a warning. If the existing file fails to parse, abort and roll back.

**Markdown**: managed sections use:
```
<!-- cc2codex:begin -->
## From Claude Code
...content...
<!-- cc2codex:end -->
```
Re-runs replace the content between markers without touching user edits outside them.

**Symlinks**: existing symlink with identical target → skip. Different target → error unless `--overwrite`.

**Clone**: `git clone --depth=1`. On failure, record loss; never fall back to `copy` of a partial download.

### Idempotency

- Markdown and TOML merges are marker/deep-merge based → re-running the same plan is a no-op.
- `copy` compares content hash → skip if identical.
- `clone` of an existing git directory runs `git pull --ff-only` or skips if the ref matches.

### Concurrency control

`~/.cc2codex/lock` holds the current PID. Other invocations refuse to run until the lock is cleared.

### Dry-run

`cc2codex plan` runs the Applier with `dry=true`:
- Snapshot is not created.
- Each Change prints "would write X" with a colored diff.
- Exit code `1` if changes are pending, `0` if nothing would change.

## 10. CLI UX

```
cc2codex <command> [options]

Commands:
  scan                     Read the Claude Code setup and produce IR
  plan                     Scan + convert + diff preview (dry-run)
  migrate                  plan + apply (default)
  rollback [snapshot-id]   Restore latest or chosen snapshot
  doctor                   Verify the current ~/.codex state
  report [snapshot-id]     Re-print the loss report
  snapshots                List available snapshots

Global options:
  --claude-home <path>    default ~/.claude
  --codex-home <path>     default ~/.codex
  --overwrite             replace existing keys
  --no-projects           skip project-scope migration
  --only <items>          restrict to specific item types (mcp,skill,...)
  --skip <items>          exclude item types
  --yes, -y               skip confirmation prompts
  --json                  structured output for scripting
  --verbose, -v           verbose logging
  --no-network            skip upstream inspection
```

### User flow reference

**scan** prints an inventory summary with counts and plugin self-install status.

**plan** prints the full Change list grouped by file, plus the pending secrets list and the loss summary.

**migrate** prints the plan, asks for confirmation unless `--yes`, creates a snapshot, applies changes with a progress log, runs verification, and prints a final summary with loss counts and next steps.

**rollback** lists snapshots and restores the chosen one atomically.

**doctor** runs a suite of checks: `config.toml` parses, all symlinks resolve, all skills and prompts are readable, no orphaned snapshots, optional `codex --version` smoke test.

### Error UX

Any apply failure triggers automatic rollback and prints:
- the failing Change index and path
- the underlying error
- a rollback confirmation
- the log file path for bug reports

## 11. Loss Reporting

Losses are classified into three tiers.

**Tier 1 — Silent**: voice, telemetry, cache, history files. Never appear in the report.

**Tier 2 — Informational**: CLAUDE.md truncation, plugin lacking upstream Codex hint, namespace flattening, dropped skill frontmatter fields. Listed in the report, no user action required.

**Tier 3 — Action required**: dropped hooks, permissions collapse, pending secrets, unknown files, subagent tool-list loss. Surfaced prominently at the top of the report.

### Report format

`~/.cc2codex/reports/<ISO>.md` — a Markdown document with sections for:
- Summary counts
- Action Required (with per-item detail and suggested manual steps)
- Informational
- Items Processed (table)
- Origin Trace pointer to `last-scan.json`

A report is always written, even on a fully clean migration.

### Telemetry

Off by default. Only when `--share-anonymous-stats` is passed, and only anonymized aggregates: plugin names + versions, conversion failure types, loss counts. Never file contents, paths, or secrets.

## 12. Open Issues to Resolve During Implementation

1. **Stale project paths**: warning only, separate report section.
2. **Existing `~/.agents/skills/` collisions**: skip + warning by default; `--overwrite` to replace.
3. **Plugins needing `npm install`**: detect only in v0.1; automate in v0.2.
4. **Upstream fetch failures**: warn + mechanical fallback; `--no-network` to skip entirely.
5. **Partial plugin installs** under `~/.claude/plugins/cache/`: skip + warning.
6. **Windows paths**: best-effort; v0.1 prioritizes macOS and Linux.
7. **Incremental re-runs**: supported via Applier idempotency — no special code needed.
8. **Reverse direction** (Codex → Claude Code): explicitly out of scope for v0.1.

## 13. Testing Strategy

Layered tests following the architecture:

- **L1 unit** — parsers, mergers, path resolution, frontmatter filters.
- **L2 scanner** — fixture Claude setups under `test/fixtures/` → IR snapshot assertions. Upstream probes mocked against `test/fixtures/upstream-repos/`.
- **L3 converter** — pure `Item → Change[]` transformations.
- **L4 applier** — temp-directory integration tests for snapshot, merge, rollback, lock, idempotency.
- **L5 e2e** — end-to-end migrations through fixture setups, including an anonymized clone of the author's real setup for regression coverage.

Additional techniques:
- Jest snapshot testing for large IRs and Change lists (with timestamps normalized).
- Property-based tests verifying secrets never appear in serialized IR.
- `cc2codex dump-fixture` command to let users contribute anonymized regression fixtures.

Coverage targets: scanner 90%, converters 90%, applier 85%, CLI 70%, overall 80%.

Manual QA checklist executed before every release covers real-world boot testing on macOS and Linux, offline mode, existing `~/.codex` merge, and rollback-to-original verification.

## 14. Release Criteria — v0.1.0

Must-have:
- [ ] `scan`, `plan`, `migrate`, `rollback`, `doctor`, `report`, `snapshots` commands
- [ ] Converters: `mcp`, `skill`, `command`, `claude-md`, `plugin`, `agent`, `hook`, `permission`, `settings`
- [ ] Snapshot + automatic rollback on apply failure
- [ ] TOML deep merge with array dedup
- [ ] Upstream inspection for GitHub + local-directory plugin sources
- [ ] Global + project-scope migration
- [ ] Full loss report
- [ ] Pending-secret extraction (keys only)
- [ ] E2E fixture based on the author's real setup (anonymized)

Nice-to-have (v0.2):
- Interactive prompt mode
- Hook-to-skill heuristic translations
- Permission mapping tuned per common rule patterns
- Update check (`cc2codex --version` vs npm)

v1.0 expansion:
- Gemini CLI and Cursor targets via a target plugin interface
- Two-way scanning

## 15. Representative Setup Used For Design

The design was validated against the author's live Claude Code setup as a representative case. Key characteristics that informed the design:

- 8 enabled plugins across 6 marketplaces (including one local-directory source).
- `superpowers` plugin already ships `.codex/INSTALL.md` — validates the self-install path.
- 29 projects in `~/.claude.json`, 6 with project-scope MCP servers.
- Global `CLAUDE.md` uses the pointer pattern referencing `user_profile.md`, `playwright-rule.md`, `tools-reference.md`.
- Custom scripts in `~/.claude/` (`transcribe.py`) — must be classified as `UnknownItem`.
- Plugin cache paths include version segments (`.../superpowers/5.0.7/`).
- One MCP server (`playwright`) declared at user scope; two more (`ai-news`, `reddit`) declared only in specific project scopes.

These characteristics are preserved in `test/fixtures/real-dion/` as the primary regression fixture.
