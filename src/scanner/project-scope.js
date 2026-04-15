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
