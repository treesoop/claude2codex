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
