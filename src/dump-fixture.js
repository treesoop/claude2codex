import fs from 'fs-extra';
import path from 'node:path';
import { scan } from './scanner/index.js';

export async function dumpFixture({ claudeHome, claudeJsonPath, outputDir, network = false }) {
  const ir = await scan({ claudeHome, claudeJsonPath, network, includeProjects: false });

  // Anonymize: replace absolute paths with relative, scrub env keys to generic names
  let anonymized = JSON.parse(JSON.stringify(ir));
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
    if (item.path) item.path = anonPath(item.path);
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

  // Final sweep: replace any remaining absolute paths in the serialized JSON
  let json = JSON.stringify(anonymized, null, 2);
  json = json.replace(/\/Users\/[^\s"\\]*/g, '/anon/...');
  json = json.replace(/\/home\/[^\s"\\]*/g, '/anon/...');
  anonymized = JSON.parse(json);

  await fs.ensureDir(outputDir);
  await fs.writeFile(
    path.join(outputDir, 'anonymized-ir.json'),
    JSON.stringify(anonymized, null, 2),
  );

  return { itemCount: anonymized.items.length, outputDir };
}
