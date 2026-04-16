import { HINT_RULES, detectReadmeHint } from './codex-hints.js';

const RAW = (owner, repo, ref, p) =>
  `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${p}`;
const TREE = (owner, repo, ref) =>
  `https://api.github.com/repos/${owner}/${repo}/git/trees/${ref}?recursive=1`;

async function fetchJson(url, { token } = {}) {
  const headers = { 'user-agent': 'claude2codex' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.json();
}

async function fetchText(url, { token } = {}) {
  const headers = { 'user-agent': 'claude2codex' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.text();
}

export async function probeGithub({ owner, repo, ref = 'HEAD' }, { cache, token } = {}) {
  const cacheKey = `github:${owner}/${repo}@${ref}`;
  if (cache) {
    const hit = await cache.get(cacheKey);
    if (hit) return hit;
  }

  const tree = await fetchJson(TREE(owner, repo, ref), { token });
  if (!tree?.tree) {
    const miss = { found: false };
    if (cache) await cache.set(cacheKey, miss);
    return miss;
  }
  const paths = new Set(tree.tree.map((n) => n.path));

  let result = { found: false };
  for (const rule of HINT_RULES) {
    const hit = rule.file.endsWith('/')
      ? [...paths].some((p) => p.startsWith(rule.file))
      : paths.has(rule.file);
    if (!hit) continue;
    let instructions;
    if (!rule.file.endsWith('/')) {
      instructions = (await fetchText(RAW(owner, repo, ref, rule.file), { token })) ?? undefined;
    }
    result = { found: true, method: rule.method, path: rule.file, instructions };
    break;
  }

  if (!result.found && paths.has('README.md')) {
    const readme = await fetchText(RAW(owner, repo, ref, 'README.md'), { token });
    if (readme) {
      const det = detectReadmeHint(readme);
      if (det) result = { found: true, ...det, path: 'README.md', instructions: readme };
    }
  }

  if (cache) await cache.set(cacheKey, result);
  return result;
}
