import { readFile } from 'node:fs/promises';

const path = new URL('../assets/asset-registry.json', import.meta.url);
const registry = JSON.parse(await readFile(path, 'utf8'));
const errors = [];
const allowed = new Set(['PLACEHOLDER', 'CANDIDATE', 'LICENSE_VERIFIED', 'IMPORTED', 'REJECTED']);
const ids = new Set();
const requiredMetadata = Array.isArray(registry.policy?.requiredMetadata)
  ? registry.policy.requiredMetadata
  : ['id', 'kind', 'status', 'source', 'license', 'performanceBudget'];

if (!Array.isArray(registry.policy?.requiredMetadata)) {
  errors.push('policy.requiredMetadata must be an array');
}

if (!Array.isArray(registry.assets)) {
  errors.push('assets must be an array');
} else {
  for (const [index, asset] of registry.assets.entries()) {
    if (!asset || typeof asset !== 'object' || Array.isArray(asset)) {
      errors.push(\`assets[\${index}] must be an object\`);
      continue;
    }

    const assetLabel = typeof asset.id === 'string' && asset.id ? asset.id : \`assets[\${index}]\`;
    for (const field of requiredMetadata) {
      if (typeof field !== 'string' || !field) {
        errors.push('policy.requiredMetadata must contain non-empty strings');
        continue;
      }
      if (!Object.hasOwn(asset, field)) errors.push(\`\${assetLabel}: missing required field \${field}\`);
    }

    if (!asset.id || typeof asset.id !== 'string') errors.push('asset is missing a string id');
    else if (ids.has(asset.id)) errors.push(\`duplicate asset id: \${asset.id}\`);
    else ids.add(asset.id);
    if (!allowed.has(asset.status)) errors.push(\`\${assetLabel}: invalid status \${asset.status}\`);
    if (typeof asset.kind !== 'string' || !asset.kind.trim()) errors.push(\`\${assetLabel}: missing kind\`);
    if (!asset.performanceBudget || typeof asset.performanceBudget !== 'object' || Array.isArray(asset.performanceBudget)) {
      errors.push(\`\${assetLabel}: missing or invalid performanceBudget\`);
    }
    if (asset.status === 'IMPORTED' && (typeof asset.file !== 'string' || !asset.file.trim())) {
      errors.push(\`\${assetLabel}: imported asset has no file path\`);
    }
    if (asset.status === 'LICENSE_VERIFIED' && (!asset.source || !asset.license)) {
      errors.push(\`\${assetLabel}: license-verified asset needs source and license\`);
    }
  }
}

if (errors.length) {
  console.error('Asset registry validation failed:\\n- ' + errors.join('\\n- '));
  process.exitCode = 1;
} else {
  console.log(\`Asset registry OK: \${ids.size} stable IDs.\`);
}
