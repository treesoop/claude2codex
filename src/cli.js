import { Command } from 'commander';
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
  const counts = ir.items.reduce(
    (m, it) => ({ ...m, [it.type]: (m[it.type] || 0) + 1 }),
    {},
  );
  log.info(counts, 'scan summary');
  if (ir.warnings.length) log.warn({ warnings: ir.warnings.length }, 'warnings present');
}

export async function main(argv) {
  const program = buildCli();
  await program.parseAsync(argv);
}
