import TOML from '@iarna/toml';

export function mergeToml(existingStr, incomingStr, strategy) {
  const existing = existingStr.trim() ? TOML.parse(existingStr) : {};
  const incoming = TOML.parse(incomingStr);
  let merged;
  if (strategy === 'overwrite-keys') {
    merged = deepMerge(existing, incoming, true);
  } else {
    merged = deepMerge(existing, incoming, false);
  }
  return TOML.stringify(merged);
}

function deepMerge(base, overlay, overwrite) {
  const result = { ...base };
  for (const [key, val] of Object.entries(overlay)) {
    if (key in result) {
      if (isPlainObj(result[key]) && isPlainObj(val)) {
        result[key] = deepMerge(result[key], val, overwrite);
      } else if (overwrite) {
        result[key] = val;
      }
    } else {
      result[key] = val;
    }
  }
  return result;
}

function isPlainObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);
}
