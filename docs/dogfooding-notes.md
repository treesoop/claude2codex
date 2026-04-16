# Dogfooding Notes — 2026-04-16

## Setup

Dion's real Claude Code setup: 8 plugins, 29 projects, 85+ skills.

## Dry-run Results (after fixes)

- **191 changes**, 11 losses (all info-level)
- **8/8 plugins** scanned successfully
- **1 plugin** (superpowers) detected with `.codex/INSTALL.md` → clone path
- **7 plugins** unpacked mechanically
- **Secrets**: playwright MCP env key detected

## Bugs Found & Fixed

### 1. YAML frontmatter parse crash (CRITICAL)
- **Symptom**: `cc2codex plan` crashes with `YAMLException` when scanning projects
- **Root cause**: Some project SKILL.md/command/agent .md files have content that `gray-matter` can't parse as YAML frontmatter
- **Fix**: Added try-catch in `skill-parser.js`, `command-parser.js`, `agent-parser.js` — emit warning on bad frontmatter, use empty data instead

### 2. Superpowers not detected as self-installable (IMPORTANT)
- **Symptom**: superpowers shows as "no upstream Codex hints" with `--no-network`
- **Root cause**: plugin-scanner only checks upstream source (github/directory), not the locally installed plugin copy
- **Fix**: Added fallback in `plugin-scanner.js` — if upstream hint not found, probe the installed `versionedDir` for `.codex/` hints

### 3. known_marketplaces.json not read (found in Plan 1)
- **Symptom**: 2 plugins from `claude-plugins-official` marketplace missing
- **Root cause**: scanner only checked `extraKnownMarketplaces` in settings.json, not the authoritative `known_marketplaces.json`
- **Fix**: Merged both sources in `user-scope.js` (already committed in Plan 1 fix)

## Known Cosmetic Issues (not fixed)

### 4. Duplicate MERGE ops in plan output
- config.toml gets 27 MERGE operations (each agent/setting emits its own)
- TOML deep-merge handles dedup correctly at apply time
- Plan preview is noisy but not wrong
- Could consolidate merges in a future optimization pass
