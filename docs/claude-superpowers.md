# Claude Code Superpowers Worth Preserving

This document summarizes the Claude Code behaviors that make it feel strong in
daily engineering workflows, then reframes them in Codex-native structure.

## 1. Layered instructions

Claude Code is effective because personal guidance, project guidance, and
specialized local guidance can all coexist. In practice, people rely on:

- global settings and memory
- project instructions
- local overrides
- reusable rule files

Codex equivalent:

- `~/.codex/AGENTS.md`
- repository `AGENTS.md`
- nested `AGENTS.override.md`
- `.codex/config.toml` fallback filename support

## 2. Reusable skills and commands

Claude Code skills turn recurring workflows into reusable operating knowledge.
This is one of the easiest superpowers to carry over.

Codex equivalent:

- `$HOME/.agents/skills`
- `$REPO_ROOT/.agents/skills`

## 3. Configurable agents

Claude subagents let teams delegate exploration, implementation, and validation
work with different roles and tool access.

Codex equivalent:

- `~/.codex/agents/*.toml`
- `.codex/agents/*.toml`

## 4. MCP as an expansion layer

Claude Code becomes materially more useful once MCP servers are wired in for
filesystem, GitHub, internal APIs, docs, and infra access.

Codex equivalent:

- `[mcp_servers.<name>]` entries in `config.toml`

## 5. Practical automation

Claude hooks and permissions help encode safe defaults and reduce repetitive
manual work.

Codex equivalent:

- approval and sandbox settings in `config.toml`
- command prefix rules in `.codex/rules/*.rules`
- hooks where feature support exists

## 6. Shareable packaging

Claude plugins make it possible to package commands, skills, hooks, and agents
for reuse beyond a single repo.

Codex equivalent:

- `.codex-plugin/plugin.json`
- `.agents/plugins/marketplace.json`
- `~/.codex/plugins/*`

## Practical conclusion

The real migration target is not "copy Claude files." The real target is:

1. preserve instruction layering
2. preserve reusable workflows
3. preserve delegated task roles
4. preserve tool connectivity
5. preserve safe automation defaults

If those five survive, most of Claude Code's practical value survives.
