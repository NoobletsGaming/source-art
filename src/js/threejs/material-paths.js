const imageExtension = /\.(avif|gif|jpe?g|png|webp)$/i;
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

export function getRecipeTextureFields() {
  return mapFields;
}

export function getMaterialTextureChannels() {
  return materialMaps;
}

function modelInventoryPaths(modelKey, model, inventory) {
  const files = new Set(pathsFrom(inventory));
  const result = [];
  if (typeof model.source === 'string' && files.has(model.source)) result.push(model.source);

  if (!modelKey.toLowerCase().endsWith('.glb') || typeof model.source !== 'string') return result;
  const modelName = basename(modelKey);
  const sourceFolder = parentPath(model.source);
  const candidates = pathsFrom(inventory).filter(path =>
    path.toLowerCase().endsWith('.glb') && basename(path) === modelName && parentPath(path) === sourceFolder &&
    files.has(path.replace(/\.glb$/i, '.asset.json'))
  );
  if (candidates.length === 1 && !result.includes(candidates[0])) result.push(candidates[0]);
  return result;
}

export function getTextureOwnersFromManifest(texturePath, manifest, inventory) {
  const files = new Set(pathsFrom(inventory));
  if (!files.has(texturePath)) return [];

  const owners = [];
  const seen = new Set();
  for (const [modelKey, model] of Object.entries(manifest.models || {})) {
    const modelPaths = modelInventoryPaths(modelKey, model, inventory);
    if (!modelPaths.length) continue;
    for (const [recipeKey, recipe] of Object.entries(model.materials || {})) {
      for (const map of mapFields) {
        const textureName = recipe[map.field];
        if (typeof textureName !== 'string') continue;
        const resolution = resolveTexturePath(textureName, manifest.textures?.[textureName], inventory);
        if (!resolution.verified || resolution.path !== texturePath) continue;

        for (const path of modelPaths) {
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
  }
  return owners;
}

export function materialMapMetadata() {
  return { recipeFields: mapFields, materialChannels: materialMaps };
}
