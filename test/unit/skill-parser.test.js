import { parseSkillsDir } from '../../src/scanner/skill-parser.js';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';

describe('parseSkillsDir', () => {
  test('loads SKILL.md frontmatter and lists extra files', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'sk-'));
    const dir = path.join(tmp, 'my-skill');
    await fs.ensureDir(dir);
    await fs.writeFile(
      path.join(dir, 'SKILL.md'),
      '---\nname: my-skill\ndescription: does things\nallowed-tools: [Bash]\n---\nbody',
    );
    await fs.writeFile(path.join(dir, 'helper.md'), 'extra');
    const items = await parseSkillsDir(tmp, { scope: 'user' });
    expect(items).toHaveLength(1);
    expect(items[0].name).toBe('my-skill');
    expect(items[0].description).toBe('does things');
    expect(items[0].droppedFrontmatterKeys).toContain('allowed-tools');
    expect(items[0].skillDir).toBe(dir);
    await fs.remove(tmp);
  });

  test('skips non-skill directories', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'sk-'));
    await fs.ensureDir(path.join(tmp, 'not-a-skill'));
    const items = await parseSkillsDir(tmp, { scope: 'user' });
    expect(items).toEqual([]);
    await fs.remove(tmp);
  });
});
