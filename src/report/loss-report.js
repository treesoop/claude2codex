import fs from 'fs-extra';
import path from 'node:path';
import { atomicWriteFile } from '../utils/atomic-write.js';

export function generateReport({ changes, losses, secrets, timestamp }) {
  const lines = [];
  lines.push('# Migration Report');
  lines.push(`**Timestamp**: ${timestamp}`);
  lines.push('');
  lines.push('## Summary');
  lines.push(`- ${changes.length} changes applied`);
  lines.push(
    `- ${losses.length} losses (${losses.filter((l) => l.severity === 'warn' || l.severity === 'error').length} action required)`,
  );
  lines.push(`- ${secrets.length} secrets pending`);
  lines.push('');

  const actionRequired = losses.filter((l) => l.severity === 'warn' || l.severity === 'error');
  if (actionRequired.length) {
    lines.push('## Action Required');
    lines.push('');
    for (const loss of actionRequired) {
      lines.push(`### ${loss.itemId}`);
      lines.push(loss.reason);
      if (loss.manualSteps?.length) {
        lines.push('');
        for (const step of loss.manualSteps) lines.push(`- ${step}`);
      }
      lines.push('');
    }
  }

  if (secrets.length) {
    lines.push('## Secrets to Re-enter');
    lines.push('');
    for (const s of secrets) lines.push(`  export ${s}="..."`);
    lines.push('');
  }

  const info = losses.filter((l) => l.severity === 'info');
  if (info.length) {
    lines.push('## Informational');
    lines.push('');
    for (const loss of info) lines.push(`- **${loss.itemId}**: ${loss.reason}`);
    lines.push('');
  }

  return lines.join('\n');
}

export async function writeReport(report, { reportsDir }) {
  await fs.ensureDir(reportsDir);
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath = path.join(reportsDir, `${ts}.md`);
  await atomicWriteFile(reportPath, report);
  return reportPath;
}
