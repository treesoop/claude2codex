export function formatPlan(changes, losses) {
  const lines = [];
  const byPath = {};
  for (const ch of changes) {
    const key = ch.path || ch.to || ch.from || '(unknown)';
    if (!byPath[key]) byPath[key] = [];
    byPath[key].push(ch);
  }
  for (const [p, chs] of Object.entries(byPath)) {
    const ops = chs.map((c) => c.op.toUpperCase()).join(', ');
    lines.push(`${p.padEnd(60)} ${ops}`);
    for (const ch of chs) {
      if (ch.format === 'toml' && ch.content) {
        const preview = ch.content
          .split('\n')
          .slice(0, 3)
          .map((l) => `  + ${l}`)
          .join('\n');
        lines.push(preview);
      }
    }
  }
  if (losses.length) {
    lines.push('');
    lines.push(`Losses (${losses.length})`);
    for (const l of losses) {
      const icon = l.severity === 'info' ? 'i' : '!';
      lines.push(`  ${icon} ${l.itemId}: ${l.reason}`);
    }
  }
  return lines.join('\n');
}

export function extractSecrets(ir) {
  const secrets = new Set();
  for (const item of ir.items) {
    if (item.type === 'mcp' && item.envKeys) {
      for (const k of item.envKeys) secrets.add(k);
    }
  }
  return [...secrets].sort();
}
