# Claude to Codex Migration Map

This is the baseline mapping table for a future migration tool.

| Claude source | Scope | Codex destination | Notes |
| --- | --- | --- | --- |
| `~/.claude/settings.json` | user | `~/.codex/config.toml` | Convert JSON settings into TOML keys. |
| `.claude/settings.json` | project | `.codex/config.toml` | Project overrides. |
| `.claude/settings.local.json` | local project | no direct shared target | Keep local-only; generate advisory output. |
| `CLAUDE.md` | project or user | `AGENTS.md` or `~/.codex/AGENTS.md` | Rewrite for Codex instruction order. |
| `CLAUDE.local.md` | local project | `AGENTS.override.md` candidate | Keep unshared when needed. |
| `.claude/rules/*.md` | project | `AGENTS.md` sections or `.codex/rules/*.rules` | Depends on whether content is instruction or command policy. |
| `~/.claude/agents/*` | user | `~/.codex/agents/*.toml` | Rewrite structure and metadata. |
| `.claude/agents/*` | project | `.codex/agents/*.toml` | Preserve repo scope. |
| `~/.claude.json` MCP | user | `~/.codex/config.toml` | Convert to `[mcp_servers.*]`. |
| `.mcp.json` | project | `.codex/config.toml` | Preserve project scope. |
| `.claude/skills/*` | project | `.agents/skills/*` | Usually portable with light edits. |
| `.claude-plugin/plugin.json` | plugin | `.codex-plugin/plugin.json` | Similar concept, different runtime expectations. |
| plugin `.mcp.json` | plugin | plugin `.mcp.json` or generated config instructions | Keep secrets external. |
| Claude hooks | user/project/plugin | Codex hooks or reports | Requires compatibility analysis, not blind copy. |
| Claude permissions | user/project | `config.toml` plus `.rules` | Semantics differ; transform carefully. |

## Unsupported or non-trivial cases

- Claude local-only settings do not have a perfect Codex equivalent.
- Claude permissions are not a clean 1:1 fit with Codex command rules.
- Claude hooks may rely on tool matchers that Codex does not mirror directly.
- Claude memory behavior is broader than Codex instruction files and must be
  curated.
