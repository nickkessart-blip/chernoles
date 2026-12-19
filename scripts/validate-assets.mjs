import { readFile } from 'node:fs/promises';

const path = new URL('../assets/asset-registry.json', import.meta.url);
const registry = JSON.parse(await readFile(path, 'utf8'));
const errors = [];
const allowed = new Set(['PLACEHOLDER', 'CANDIDATE', 'LICENSE_VERIFIED', 'IMPORTED', 'REJECTED']);
const ids = new Set();

if (!Array.isArray(registry.assets)) errors.push('assets must be an array');
for (const asset of registry.assets ?? []) {
  if (!asset.id || typeof asset.id !== 'string') errors.push('asset is missing a string id');
  else if (ids.has(asset.id)) errors.push(`duplicate asset id: ${asset.id}`);
  else ids.add(asset.id);
  if (!allowed.has(asset.status)) errors.push(`${asset.id}: invalid status ${asset.status}`);
  if (!asset.kind) errors.push(`${asset.id}: missing kind`);
  if (!asset.performanceBudget) errors.push(`${asset.id}: missing performanceBudget`);
  if (asset.status === 'IMPORTED' && !asset.file) errors.push(`${asset.id}: imported asset has no file path`);
  if (asset.status === 'LICENSE_VERIFIED' && (!asset.source || !asset.license)) {
    errors.push(`${asset.id}: license-verified asset needs source and license`);
  }
}

if (errors.length) {
  console.error('Asset registry validation failed:\n- ' + errors.join('\n- '));
  process.exitCode = 1;
} else {
  console.log(`Asset registry OK: ${ids.size} stable IDs.`);
}
