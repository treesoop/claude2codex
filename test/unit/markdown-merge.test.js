import { mergeMarkdown } from '../../src/applier/markdown-merge.js';

describe('mergeMarkdown', () => {
  test('appends section with markers to empty doc', () => {
    const result = mergeMarkdown('', '## From CC\nhello');
    expect(result).toContain('<!-- claude2codex:begin -->');
    expect(result).toContain('## From CC\nhello');
    expect(result).toContain('<!-- claude2codex:end -->');
  });

  test('replaces existing section on re-run (idempotent)', () => {
    const first = mergeMarkdown('# My AGENTS\n\nexisting stuff', '## From CC\nv1');
    const second = mergeMarkdown(first, '## From CC\nv2');
    expect(second).toContain('v2');
    expect(second).not.toContain('v1');
    expect(second).toContain('# My AGENTS');
    expect(second).toContain('existing stuff');
    const markerCount = (second.match(/claude2codex:begin/g) || []).length;
    expect(markerCount).toBe(1);
  });

  test('preserves user content outside markers', () => {
    const doc =
      '# Custom\nmy rules\n\n<!-- claude2codex:begin -->\nold\n<!-- claude2codex:end -->\n\n# Footer\nfooter';
    const result = mergeMarkdown(doc, 'new content');
    expect(result).toContain('# Custom\nmy rules');
    expect(result).toContain('new content');
    expect(result).toContain('# Footer\nfooter');
    expect(result).not.toContain('old');
  });
});
