import { newIR, validateIR } from './schema.js';

export function assembleIR({ source, parts }) {
  const ir = newIR(source);
  for (const part of parts) {
    if (part?.items) ir.items.push(...part.items);
    if (part?.warnings) ir.warnings.push(...part.warnings);
  }
  validateIR(ir);
  return ir;
}
