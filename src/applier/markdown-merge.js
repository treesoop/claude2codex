const BEGIN = '<!-- claude2codex:begin -->';
const END = '<!-- claude2codex:end -->';
const MARKER_RE = new RegExp(`${escapeRe(BEGIN)}[\\s\\S]*?${escapeRe(END)}`, 'g');

export function mergeMarkdown(existingStr, incomingContent) {
  const section = `${BEGIN}\n${incomingContent}\n${END}`;
  if (MARKER_RE.test(existingStr)) {
    MARKER_RE.lastIndex = 0;
    return existingStr.replace(MARKER_RE, section);
  }
  const sep = existingStr.trim() ? '\n\n' : '';
  return existingStr.trimEnd() + sep + section + '\n';
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
