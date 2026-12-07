const imageExtension = /\.(avif|gif|jpe?g|png|webp)$/i;
const glbExtension = /\.glb$/i;
const mapFields = [
  { field: 'albedo', channel: 'albedo', label: 'Albedo', property: 'map' },
  { field: 'detail', channel: 'detail', label: 'Detail' },
  { field: 'normal', channel: 'normal', label: 'Normal', property: 'normalMap' },
  { field: 'roughness_map', channel: 'roughness', label: 'Roughness', property: 'roughnessMap' },
  { field: 'metalness_map', channel: 'metalness', label: 'Metalness', property: 'metalnessMap' },
  { field: 'ao_map', channel: 'ambient-occlusion', label: 'Ambient occlusion', property: 'aoMap' },
  { field: 'emissive_map', channel: 'emissive', label: 'Emissive', property: 'emissiveMap' },
  { field: 'alpha_map', channel: 'alpha', label: 'Alpha', property: 'alphaMap' },
  { field: 'height_map', channel: 'height', label: 'Height', property: 'displacementMap' },
  { field: 'surface', channel: 'surface', label: 'Surface' },
];

const materialMaps = [
  { property: 'map', channel: 'albedo', label: 'Albedo' },
  { property: 'normalMap', channel: 'normal', label: 'Normal' },
  { property: 'roughnessMap', channel: 'roughness', label: 'Roughness' },
  { property: 'metalnessMap', channel: 'metalness', label: 'Metalness' },
  { property: 'aoMap', channel: 'ambient-occlusion', label: 'Ambient occlusion' },
  { property: 'emissiveMap', channel: 'emissive', label: 'Emissive' },
  { property: 'alphaMap', channel: 'alpha', label: 'Alpha' },
  { property: 'displacementMap', channel: 'height', label: 'Height' },
  { property: 'bumpMap', channel: 'bump', label: 'Bump' },
  { property: 'lightMap', channel: 'light', label: 'Light' },
  { property: 'envMap', channel: 'environment', label: 'Environment' },
  { property: 'specularMap', channel: 'specular', label: 'Specular' },
  { property: 'clearcoatMap', channel: 'clearcoat', label: 'Clearcoat' },
];

const basename = path => path.split('/').pop();
const stem = path => basename(path).replace(/\.[^.]+$/, '');
const parentPath = path => path.split('/').slice(0, -1).join('/');
const pathsFrom = inventory => inventory.map(file => typeof file === 'string' ? file : file.path);

export function resolveTexturePath(name, record, inventory) {
  const files = pathsFrom(inventory);
  const existing = new Set(files);
  const explicitPaths = [record?.source, record?.path, name]
    .filter(candidate => typeof candidate === 'string' && candidate.includes('/'));

  for (const candidate of [record?.source, record?.path, name]) {
    if (typeof candidate === 'string' && existing.has(candidate)) {
      return { path: candidate, verified: true, candidates: [] };
    }
  }

  if (explicitPaths.length) return { verified: false, candidates: [] };
  const target = typeof name === 'string' ? basename(name) : '';
  if (!target) return { verified: false, candidates: [] };
  const hasExtension = /\.[^.]+$/.test(target);
  const candidates = files.filter(path => {
    if (!imageExtension.test(path)) return false;
    return hasExtension ? basename(path) === target : stem(path) === target;
  });
  if (candidates.length === 1) return { path: candidates[0], verified: true, candidates: [] };
  return { verified: false, candidates };
}

export function resolveTexturePathFromURL(url, inventory) {
  if (typeof url !== 'string' || !url) return { verified: false, candidates: [] };
  const files = pathsFrom(inventory);
  const existing = new Set(files);
  const direct = url.split(/[?#]/, 1)[0].replace(/^\.\//, '');
  if (existing.has(direct)) return { path: direct, verified: true, candidates: [] };

  const match = url.match(/(?:^|\/)resources\/([^?#]+)/);
  if (!match) return { verified: false, candidates: [] };
  let path;
  try {
    path = match[1].split('/').map(segment => decodeURIComponent(segment)).join('/');
  } catch {
    return { verified: false, candidates: [] };
  }
  return existing.has(path)
    ? { path, verified: true, candidates: [] }
    : { verified: false, candidates: [] };
}

export function recipeSlotId(recipeKey) {
  return recipeKey;
}

export function fallbackSlotId(modelPath, childIndices, slotIndex) {
  const childPath = childIndices.length ? childIndices.join('.') : 'root';
  return `slot:${modelPath}:${childPath}:${slotIndex}`;
}

/**
 * @param {string} modelPath
 * @param {number[]} childIndices
 * @param {number} slotIndex
 * @param {string | undefined} recipeKey
 * @param {boolean} isFirstRecipeInstance
 * @returns {{ id: string, recipeKey?: string }}
 */
export function materialSlotIdentity(modelPath, childIndices, slotIndex, recipeKey, isFirstRecipeInstance) {
  return {
    id: recipeKey && isFirstRecipeInstance
      ? recipeSlotId(recipeKey)
      : fallbackSlotId(modelPath, childIndices, slotIndex),
    ...(recipeKey ? { recipeKey } : {}),
  };
}

export function getRecipeTextureFields() {
  return mapFields;
}

export function getMaterialTextureChannels() {
  return materialMaps;
}

function modelInventoryPaths(modelKey, model, structuredAssets, inventoryPaths, files) {
  const sourcePath = model?.source;
  if (typeof sourcePath !== 'string') return [];

  const sourceAssets = (Array.isArray(structuredAssets) ? structuredAssets : [])
    .filter(asset => Array.isArray(asset.models) && asset.models.includes(sourcePath));
  const variants = (Array.isArray(structuredAssets) ? structuredAssets : [])
    .flatMap(asset => Array.isArray(asset.modelVariants) ? asset.modelVariants : [])
    .filter(variant => Array.isArray(variant.paths) && variant.paths.includes(sourcePath));
  const variantPaths = new Map();
  for (const variant of variants) {
    const paths = [...new Set(variant.paths.filter(path =>
      typeof path === 'string' && files.has(path) && glbExtension.test(path)
    ))];
    const key = [...paths].sort().join('\u0000');
    if (!variantPaths.has(key)) variantPaths.set(key, paths);
  }

  if (variantPaths.size === 1) {
    const paths = [...variantPaths.values()][0];
    return [
      ...(files.has(sourcePath) ? [sourcePath] : []),
      ...paths.filter(path => path !== sourcePath),
    ];
  }

  const result = files.has(sourcePath) ? [sourcePath] : [];
  if (variantPaths.size > 1 || sourceAssets.some(asset => Array.isArray(asset.modelVariants))) return result;
  if (typeof modelKey !== 'string' || !glbExtension.test(modelKey)) return result;

  const modelName = basename(modelKey);
  const sourceFolder = parentPath(sourcePath);
  const candidates = new Set(inventoryPaths.filter(path =>
    glbExtension.test(path) && basename(path) === modelName && parentPath(path) === sourceFolder &&
    files.has(path.replace(/\.glb$/i, '.asset.json'))
  ));
  if (candidates.size === 1) {
    const [candidate] = candidates;
    if (!result.includes(candidate)) result.push(candidate);
  }
  return result;
}

export function createModelRecipeIndex(manifest, structuredAssets, inventory) {
  const inventoryPaths = pathsFrom(inventory);
  const files = new Set(inventoryPaths);
  const entries = Object.entries(manifest.models || {});
  const directSources = new Map();
  for (const entry of entries) {
    const sourcePath = entry[1]?.source;
    if (typeof sourcePath !== 'string' || !files.has(sourcePath)) continue;
    if (!directSources.has(sourcePath)) directSources.set(sourcePath, []);
    directSources.get(sourcePath).push(entry);
  }

  const index = new Map([...directSources].map(([path, matches]) => [
    path,
    matches.length === 1 ? matches[0] : null,
  ]));
  const aliases = new Map();
  for (const entry of entries) {
    const [modelKey, model] = entry;
    const modelPaths = modelInventoryPaths(modelKey, model, structuredAssets, inventoryPaths, files);
    for (const path of modelPaths) {
      if (path === model.source || !glbExtension.test(path) || directSources.has(path)) continue;
      if (!aliases.has(path)) aliases.set(path, []);
      aliases.get(path).push(entry);
    }
  }
  for (const [path, matches] of aliases) {
    index.set(path, matches.length === 1 ? matches[0] : null);
  }
  return index;
}

export function getTextureOwnersFromManifest(
  texturePath,
  manifest,
  inventory,
  structuredAssets = [],
  modelRecipeIndex = createModelRecipeIndex(manifest, structuredAssets, inventory),
) {
  const files = new Set(pathsFrom(inventory));
  if (!files.has(texturePath)) return [];

  const owners = [];
  const seen = new Set();
  for (const [path, modelEntry] of modelRecipeIndex) {
    if (!modelEntry) continue;
    const model = modelEntry[1];
    for (const [recipeKey, recipe] of Object.entries(model.materials || {})) {
      for (const map of mapFields) {
        const textureName = recipe[map.field];
        if (typeof textureName !== 'string') continue;
        const resolution = resolveTexturePath(textureName, manifest.textures?.[textureName], inventory);
        if (!resolution.verified || resolution.path !== texturePath) continue;

        const ownerKey = `${path}\u0000${recipeKey}\u0000${map.channel}`;
        if (seen.has(ownerKey)) continue;
        seen.add(ownerKey);
        const file = inventory.find(item => (typeof item === 'string' ? item : item.path) === path);
        const modelName = basename(path);
        const slotName = recipe.source_slot || recipeKey;
        const modelLabel = file?.name && file.name !== modelName
          ? `${file.name} · ${modelName}`
          : modelName;
        owners.push({
          path,
          slot: recipeSlotId(recipeKey),
          name: `${modelLabel} · ${slotName}`,
          channel: map.channel,
        });
      }
    }
  }
  return owners;
}

export function materialMapMetadata() {
  return { recipeFields: mapFields, materialChannels: materialMaps };
}
