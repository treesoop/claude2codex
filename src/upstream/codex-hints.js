export const HINT_RULES = [
  { method: 'install-md', file: '.codex/INSTALL.md' },
  { method: 'codex-dir', file: '.codex/' },
  { method: 'agents-md', file: 'AGENTS.md' },
  { method: 'codex-dir', file: 'docs/codex.md' },
];

const README_CODEX_SECTION = /^##+\s+Codex\b/im;

export function detectReadmeHint(readme) {
  return README_CODEX_SECTION.test(readme) ? { method: 'readme-section' } : null;
}
