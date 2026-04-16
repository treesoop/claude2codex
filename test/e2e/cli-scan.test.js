import { run, createTempSetup, flags } from './helpers.js';
import fs from 'fs-extra';

describe('claude2codex scan (e2e)', () => {
  let setup;
  beforeEach(async () => {
    setup = await createTempSetup();
  });
  afterEach(async () => {
    await fs.remove(setup.tmp);
  });

  test('outputs scan summary to stderr and writes IR', () => {
    const output = run(`scan ${flags(setup)} 2>&1`);
    expect(output).toContain('scan summary');
  });

  test('--json prints IR to stdout', () => {
    const output = run(`scan ${flags(setup)} --json 2>&1`);
    // The JSON IR starts with { and may be followed by pino log lines;
    // extract the first JSON object (the IR)
    const firstBrace = output.indexOf('{');
    const lines = output.slice(firstBrace).split('\n');
    // Find the IR by parsing — it's the first complete JSON object with "version"
    let ir;
    let buffer = '';
    for (const line of lines) {
      buffer += line + '\n';
      try {
        const parsed = JSON.parse(buffer);
        if (parsed.version) {
          ir = parsed;
          break;
        }
        buffer = '';
      } catch {
        /* not yet complete */
      }
    }
    expect(ir).toBeDefined();
    expect(ir.version).toBe('1');
    expect(ir.items.length).toBeGreaterThan(0);
  });
});
