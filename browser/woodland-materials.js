import * as THREE from 'three';
import manifest from './woodland-materials.json';
import inventory from 'virtual:asset-inventory';

const paths = new Map(inventory.map(file => [file.path, file]));
const textures = new Map();
for (const file of inventory) {
  const match = file.path.match(/\/([^/]+)\.(png|jpe?g|webp)$/i);
  if (match && !textures.has(match[1])) textures.set(match[1], file.path);
}
const urlFor = path => import.meta.env.BASE_URL + path.split('/').map(encodeURIComponent).join('/');

function recipeFor(path) {
  let entry = Object.values(manifest.models).find(model => model.source === path);
  if (!entry && path.endsWith('.glb')) {
    const recordPath = path.replace(/\.glb$/i, '.asset.json');
    const file = paths.get(recordPath);
    if (file) {
      const name = path.split('/').pop();
      entry = Object.entries(manifest.models).find(([key, model]) =>
        key.endsWith('/' + name) && model.source.split('/').slice(0, -1).join('/') === path.split('/').slice(0, -1).join('/')
      )?.[1];
    }
  }
  return entry;
}

export function applyWoodlandMaterials(model, path) { const modelPath = path.toLowerCase();
  const entry = recipeFor(path);
  if (!entry) return;
  const loader = new THREE.TextureLoader();
  const cache = new Map();
  function texture(name, color) {
    const path = textures.get(name);
    if (!path) return null;
    const key = name + ':' + color;
    if (!cache.has(key)) {
      const map = loader.load(urlFor(path));
      map.flipY = modelPath.endsWith('.fbx');
      if (color) map.colorSpace = THREE.SRGBColorSpace;
      cache.set(key, map);
    }
    return cache.get(key);
  }
  model.traverse(object => {
    if (!object.isMesh || !object.material) return;
    const replace = (original, index) => {
      const recipe = entry.materials[original.name] ||
        Object.values(entry.materials).find(item => item.source_slot === original.name) ||
        (Object.keys(entry.materials).length === 1 ? Object.values(entry.materials)[0] : null);
      if (!recipe) return original;
      const material = new THREE.MeshStandardMaterial({
        name: original.name,
        color: recipe.color || '#ffffff',
        roughness: recipe.roughness ?? 0.72,
        side: recipe.two_sided ? THREE.DoubleSide : THREE.FrontSide,
        vertexColors: Boolean(object.geometry.getAttribute('color')),
      });
      if (recipe.albedo) material.map = texture(recipe.albedo, true);
      if (recipe.normal) material.normalMap = texture(recipe.normal, false);
      if (recipe.roughness_map) material.roughnessMap = texture(recipe.roughness_map, false);
      if (material.normalMap && recipe.normal_strength !== undefined) material.normalScale.setScalar(recipe.normal_strength);
      original.dispose();
      return material;
    };
    object.material = Array.isArray(object.material) ? object.material.map(replace) : replace(object.material, 0);
  });
}

