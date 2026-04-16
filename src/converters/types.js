export function createChange(op, fields) {
  return { op, ...fields };
}

export function createLoss({ itemId, reason, severity = 'warn', manualSteps }) {
  return { type: 'loss', itemId, reason, severity, manualSteps };
}
