import { Command } from 'commander';
import path from 'node:path';
import fs from 'fs-extra';
import { createInterface } from 'node:readline';
import { createLogger } from './utils/logger.js';
import { scan } from './scanner/index.js';
import { convertAll } from './converters/index.js';
import { applyWithSnapshot } from './applier/apply.js';
import { verifyChanges } from './applier/verify.js';
import { rollbackFromSnapshot, listSnapshots } from './applier/snapshot.js';
import { generateReport, writeReport } from './report/loss-report.js';
import { formatPlan, extractSecrets } from './report/diff.js';
import { runDoctorChecks } from './doctor/checks.js';
import { expandHome } from './utils/path-resolver.js';
import { atomicWriteFile } from './utils/atomic-write.js';
import { dumpFixture } from './dump-fixture.js';

async function confirm(message) {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((resolve) => {
    rl.question(`${message} [y/N]: `, (answer) => {
      rl.close();
      resolve(answer.toLowerCase().startsWith('y'));
    });
  });
}

export function buildCli() {
  const program = new Command();
  program
    .name('claude2codex')
    .description('Universal migration tool from Claude Code to Codex CLI')
    .version('0.1.0-alpha.0')
    .option('-v, --verbose', 'enable verbose logging', false)
    .option('--codex-home <path>', 'codex config home', expandHome('~/.codex'))
    .option('--overwrite', 'overwrite existing files', false)
    .option('-y, --yes', 'skip confirmation prompts', false)
    .option('--json', 'output as JSON where supported', false)
    .option('--only <types>', 'only process these item types (comma-separated)')
    .option('--skip <types>', 'skip these item types (comma-separated)');

  /* ── scan ─────────────────────────────────────────── */
  program
    .command('scan')
    .description('scan the Claude Code setup and emit IR JSON')
    .option('--claude-home <path>', 'path to ~/.claude', expandHome('~/.claude'))
    .option('--claude-json <path>', 'path to ~/.claude.json', expandHome('~/.claude.json'))
    .option('--no-projects', 'skip project-scope scanning')
    .option('--no-network', 'skip upstream plugin inspection')
    .action(async (opts) => {
      const globals = program.opts();
      const log = createLogger({ verbose: globals.verbose });
      const ir = await scan({
        claudeHome: opts.claudeHome,
        claudeJsonPath: opts.claudeJson,
        includeProjects: opts.projects !== false,
        network: opts.network !== false,
      });

      const outPath = path.join(expandHome('~/.claude2codex'), 'last-scan.json');
      await atomicWriteFile(outPath, JSON.stringify(ir, null, 2));

      if (globals.json) {
        process.stdout.write(JSON.stringify(ir, null, 2) + '\n');
      } else {
        printSummary(ir, log);
      }
      log.info({ outPath }, 'wrote IR');
    });

  /* ── plan ─────────────────────────────────────────── */
  program
    .command('plan')
    .description('preview what migration will do (dry-run)')
    .option('--claude-home <path>', 'path to ~/.claude', expandHome('~/.claude'))
    .option('--claude-json <path>', 'path to ~/.claude.json', expandHome('~/.claude.json'))
    .option('--no-projects', 'skip project-scope scanning')
    .option('--no-network', 'skip upstream plugin inspection')
    .action(async (opts) => {
      const globals = program.opts();
      createLogger({ verbose: globals.verbose });
      const ir = await scan({
        claudeHome: opts.claudeHome,
        claudeJsonPath: opts.claudeJson,
        includeProjects: opts.projects !== false,
        network: opts.network !== false,
      });

      const convOpts = buildConvertOpts(globals);
      const { changes, losses } = convertAll(ir, { codexHome: globals.codexHome, ...convOpts });

      if (globals.json) {
        process.stdout.write(JSON.stringify({ changes, losses }, null, 2) + '\n');
      } else {
        const plan = formatPlan(changes, losses);
        if (plan) process.stdout.write(plan + '\n');

        const secrets = extractSecrets(ir);
        if (secrets.length) {
          process.stdout.write('\nSecrets to re-enter:\n');
          for (const s of secrets) process.stdout.write(`  export ${s}="..."\n`);
        }

        process.stdout.write(`\n${changes.length} change(s), ${losses.length} loss(es)\n`);
      }

      process.exitCode = changes.length > 0 ? 1 : 0;
    });

  /* ── migrate ──────────────────────────────────────── */
  program
    .command('migrate')
    .description('run full migration with snapshot backup')
    .option('--claude-home <path>', 'path to ~/.claude', expandHome('~/.claude'))
    .option('--claude-json <path>', 'path to ~/.claude.json', expandHome('~/.claude.json'))
    .option('--no-projects', 'skip project-scope scanning')
    .option('--no-network', 'skip upstream plugin inspection')
    .action(async (opts) => {
      const globals = program.opts();
      const log = createLogger({ verbose: globals.verbose });
      const ir = await scan({
        claudeHome: opts.claudeHome,
        claudeJsonPath: opts.claudeJson,
        includeProjects: opts.projects !== false,
        network: opts.network !== false,
      });

      const convOpts = buildConvertOpts(globals);
      const { changes, losses } = convertAll(ir, { codexHome: globals.codexHome, ...convOpts });

      const plan = formatPlan(changes, losses);
      if (plan) process.stderr.write(plan + '\n');
      process.stderr.write(`\n${changes.length} change(s), ${losses.length} loss(es)\n`);

      if (changes.length === 0) {
        log.info('nothing to migrate');
        return;
      }

      if (!globals.yes) {
        const ok = await confirm(`Apply ${changes.length} changes?`);
        if (!ok) {
          log.info('aborted');
          return;
        }
      }

      const snapshot = await applyWithSnapshot(changes, {
        codexHome: globals.codexHome,
        overwrite: globals.overwrite,
      });
      log.info({ snapshot: snapshot.dir }, 'snapshot created');

      const errors = await verifyChanges(changes);
      if (errors.length) {
        log.warn({ errors }, 'verification found issues');
      } else {
        log.info('all changes verified');
      }

      const secrets = extractSecrets(ir);
      const report = generateReport({
        changes: changes,
        losses,
        secrets,
        timestamp: new Date().toISOString(),
      });

      const reportsDir = path.join(expandHome('~/.claude2codex'), 'reports');
      const reportPath = await writeReport(report, { reportsDir });
      log.info({ reportPath }, 'report written');

      if (globals.json) {
        process.stdout.write(
          JSON.stringify({ snapshot: snapshot.dir, reportPath, errors }, null, 2) + '\n',
        );
      } else {
        process.stdout.write(report + '\n');
      }
    });

  /* ── rollback ─────────────────────────────────────── */
  program
    .command('rollback [snapshot-id]')
    .description('rollback from a snapshot')
    .action(async (snapshotId) => {
      const globals = program.opts();
      const log = createLogger({ verbose: globals.verbose });
      const snapshots = await listSnapshots(globals.codexHome);

      if (snapshots.length === 0) {
        log.error('no snapshots found');
        process.exitCode = 1;
        return;
      }

      let target;
      if (snapshotId) {
        target = snapshots.find((s) => s.dir.includes(snapshotId));
        if (!target) {
          log.error({ snapshotId }, 'snapshot not found');
          process.exitCode = 1;
          return;
        }
      } else {
        target = snapshots[0];
      }

      if (!globals.yes) {
        const ok = await confirm(`Rollback from ${path.basename(target.dir)}?`);
        if (!ok) {
          log.info('aborted');
          return;
        }
      }

      await rollbackFromSnapshot(target.dir, globals.codexHome);
      log.info({ dir: target.dir }, 'rollback complete');
    });

  /* ── doctor ───────────────────────────────────────── */
  program
    .command('doctor')
    .description('run health checks on codex setup')
    .action(async () => {
      const globals = program.opts();
      const results = await runDoctorChecks({ codexHome: globals.codexHome });

      if (globals.json) {
        process.stdout.write(JSON.stringify(results, null, 2) + '\n');
      } else {
        for (const r of results) {
          const icon = r.ok ? '\u2713' : '\u2717';
          const msg = r.error ? ` (${r.error})` : '';
          process.stdout.write(`  ${icon} ${r.check}${msg}\n`);
        }
      }

      const failed = results.filter((r) => !r.ok);
      process.exitCode = failed.length > 0 ? 1 : 0;
    });

  /* ── report ───────────────────────────────────────── */
  program
    .command('report')
    .description('show latest migration report')
    .action(async () => {
      const globals = program.opts();

      if (globals.json) {
        const scanPath = path.join(expandHome('~/.claude2codex'), 'last-scan.json');
        if (await fs.pathExists(scanPath)) {
          const content = await fs.readFile(scanPath, 'utf8');
          process.stdout.write(content + '\n');
        } else {
          process.stderr.write('no scan data found\n');
          process.exitCode = 1;
        }
        return;
      }

      const reportsDir = path.join(expandHome('~/.claude2codex'), 'reports');
      if (!(await fs.pathExists(reportsDir))) {
        process.stderr.write('no reports found\n');
        process.exitCode = 1;
        return;
      }

      const files = (await fs.readdir(reportsDir))
        .filter((f) => f.endsWith('.md'))
        .sort()
        .reverse();

      if (files.length === 0) {
        process.stderr.write('no reports found\n');
        process.exitCode = 1;
        return;
      }

      const latest = path.join(reportsDir, files[0]);
      const content = await fs.readFile(latest, 'utf8');
      process.stdout.write(content + '\n');
    });

  /* ── snapshots ────────────────────────────────────── */
  program
    .command('snapshots')
    .description('list migration snapshots')
    .action(async () => {
      const globals = program.opts();
      const snapshots = await listSnapshots(globals.codexHome);

      if (globals.json) {
        process.stdout.write(JSON.stringify(snapshots, null, 2) + '\n');
      } else {
        if (snapshots.length === 0) {
          process.stdout.write('no snapshots\n');
          return;
        }
        process.stdout.write(
          `${'DIR'.padEnd(50)} ${'CREATED'.padEnd(26)} ${'STATUS'.padEnd(12)} CHANGES\n`,
        );
        for (const s of snapshots) {
          const dir = path.basename(s.dir);
          process.stdout.write(
            `${dir.padEnd(50)} ${(s.createdAt || '').padEnd(26)} ${(s.status || '').padEnd(12)} ${s.changeCount ?? ''}\n`,
          );
        }
      }
    });

  /* ── dump-fixture ────────────────────────────────── */
  program
    .command('dump-fixture')
    .description('export anonymized scan fixture for regression testing')
    .option('--claude-home <path>', 'path to ~/.claude', expandHome('~/.claude'))
    .option('--claude-json <path>', 'path to ~/.claude.json', expandHome('~/.claude.json'))
    .option('--output <dir>', 'output directory', './claude2codex-fixture')
    .action(async (opts) => {
      const globalOpts = program.opts();
      const log = createLogger({ verbose: globalOpts.verbose });
      const { itemCount, outputDir } = await dumpFixture({
        claudeHome: opts.claudeHome,
        claudeJsonPath: opts.claudeJson,
        outputDir: opts.output,
        network: false,
      });
      log.info({ itemCount, outputDir }, 'fixture exported');
    });

  return program;
}

function printSummary(ir, log) {
  const counts = ir.items.reduce((m, it) => ({ ...m, [it.type]: (m[it.type] || 0) + 1 }), {});
  log.info(counts, 'scan summary');
  if (ir.warnings.length) log.warn({ warnings: ir.warnings.length }, 'warnings present');
}

function buildConvertOpts(globals) {
  const opts = {};
  if (globals.only) opts.only = globals.only.split(',').map((t) => t.trim());
  if (globals.skip) opts.skip = globals.skip.split(',').map((t) => t.trim());
  return opts;
}

export async function main(argv) {
  const program = buildCli();
  await program.parseAsync(argv);
}
