import { parseClaudeMd } from '../../src/scanner/claude-md-parser.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('parseClaudeMd', () => {
  test('extracts referenced .md files that exist', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cmd-'));
    await fs.writeFile(path.join(tmp, 'user_profile.md'), '# profile');
    await fs.writeFile(path.join(tmp, 'playwright-rule.md'), 'rule');
    const content = [
      '# Rules',
      '- See [user profile](./user_profile.md)',
      '- playwright rules live in `playwright-rule.md`',
      '- missing file: [ghost](./ghost.md)',
    ].join('\n');
    const result = await parseClaudeMd(content, tmp);
    expect(result.content).toBe(content);
    expect(result.references.sort()).toEqual(
      [path.join(tmp, 'playwright-rule.md'), path.join(tmp, 'user_profile.md')].sort(),
    );
    await fs.remove(tmp);
  });

  test('ignores non-md references', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cmd-'));
    const content = 'see [image](./img.png)';
    const r = await parseClaudeMd(content, tmp);
    expect(r.references).toEqual([]);
    await fs.remove(tmp);
  });
});
