import { ItemTypes, stableId } from '../ir/schema.js';

const INTERESTING = new Set([
  'language',
  'model',
  'skipDangerousModePermissionPrompt',
  'voice',
  'voiceEnabled',
]);

export function parseSettings(settings, { scope, originFile, projectPath } = {}) {
  if (!settings || typeof settings !== 'object') return [];
  const items = [];
  for (const [key, value] of Object.entries(settings)) {
    if (!INTERESTING.has(key)) continue;
    const item = {
      id: stableId(['setting', scope, projectPath || 'user', key]),
      type: ItemTypes.SETTING,
      scope,
      origin: { file: originFile },
      key,
      value,
    };
    if (projectPath) item.projectPath = projectPath;
    items.push(item);
  }
  return items;
}
