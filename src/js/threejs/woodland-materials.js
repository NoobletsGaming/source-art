import * as THREE from 'three';
import manifest from './woodland-materials.json';
import inventory, { structuredAssets } from 'virtual:asset-inventory';
import { assetURL } from '../asset-url.js';
import {
  fallbackSlotId,
  getMaterialTextureChannels,
  getRecipeTextureFields,
  getTextureOwnersFromManifest,
  recipeSlotId,
  resolveTexturePath,
  resolveTexturePathFromURL,
} from './material-paths.js';

const files = new Map(inventory.map(file => [file.path, file]));
const textureNames = new Map();
const textureSources = new WeakMap();
const imageExtensions = /\.(avif|gif|jpe?g|png|webp)$/i;

for (const file of inventory) {
  if (!imageExtensions.test(file.path)) continue;
  const name = file.path.split('/').pop().replace(/\.[^.]+$/, '');
  if (!textureNames.has(name)) textureNames.set(name, file.path);
}

function modelRecipeFor(path) {
  const matchingSource = Object.entries(manifest.models)
    .filter(([, model]) => model.source === path);
  if (matchingSource.length === 1) return matchingSource[0];
  if (matchingSource.length > 1 || !path.toLowerCase().endsWith('.glb')) return null;

  const variant = structuredAssets
    .map(asset => asset.modelVariants?.find(candidate => candidate.paths.includes(path)))
    .find(Boolean);
  const fbxPaths = variant?.paths.filter(candidate => candidate.toLowerCase().endsWith('.fbx')) || [];
  if (fbxPaths.length === 1) {
    const sourceMatches = Object.entries(manifest.models)
      .filter(([, model]) => fbxPaths.includes(model.source));
    if (sourceMatches.length === 1) return sourceMatches[0];
  }

  const recordPath = path.replace(/\.glb$/i, '.asset.json');
  if (!files.has(recordPath)) return null;
  const filename = path.split('/').pop();
  const folder = path.split('/').slice(0, -1).join('/');
  const matches = Object.entries(manifest.models).filter(([key, model]) =>
    key.split('/').pop() === filename && model.source.split('/').slice(0, -1).join('/') === folder
  );
  return matches.length === 1 ? matches[0] : null;
}

function recipeForMaterial(material, model) {
  const recipeName = material.userData?.woodlandRecipeKey;
  if (recipeName && model?.materials?.[recipeName]) {
    return { key: recipeName, recipe: model.materials[recipeName] };
  }

  const recipes = Object.entries(model?.materials || {});
  const direct = recipes.find(([key]) => key === material.name);
  if (direct) return { key: direct[0], recipe: direct[1] };
  const sourceSlot = recipes.find(([, recipe]) => recipe.source_slot === material.name);
  if (sourceSlot) return { key: sourceSlot[0], recipe: sourceSlot[1] };
  return recipes.length === 1 ? { key: recipes[0][0], recipe: recipes[0][1] } : null;
}

function findTexture(name) {
  const record = manifest.textures[name];
  const resolved = resolveTexturePath(name, record, inventory);
  if (resolved.verified) return resolved;

  // Keep legacy rendering for assets with ambiguous basenames. Their guessed
  // source stays unverified, so the inspector never links to it.
  const legacyPath = textureNames.get(name);
  return legacyPath
    ? { path: legacyPath, verified: false, candidates: resolved.candidates }
    : resolved;
}

function textureSource(texture) {
  const known = textureSources.get(texture);
  if (known) return known;
  const image = texture?.image ?? texture?.source?.data;
  const url = image?.currentSrc || image?.src || image?.url || image?.data?.src;
  return resolveTexturePathFromURL(url, inventory);
}

function addMapRecord(maps, { channel, label, texture, source, component }) {
  const hasTexture = Boolean(texture?.isTexture);
  const resolution = source || (hasTexture ? textureSource(texture) : { verified: false, candidates: [] });
  const verified = Boolean(resolution.verified && resolution.path);
  const candidates = resolution.candidates || [];
  const state = hasTexture
    ? verified ? 'bound' : candidates.length > 1 ? 'ambiguous' : 'unverified'
    : verified ? 'source-only' : candidates.length > 1 ? 'ambiguous' : 'missing';

  const map = {
    channel,
    label: state === 'source-only' && channel === 'height' ? `${label} (source only)` : label,
    state,
  };
  if (verified) map.path = resolution.path;
  if (hasTexture) map.texture = texture;
  if (candidates.length) map.candidates = candidates;
  if (component) map.component = component;
  maps.push(map);
}

function mapsForMaterial(material, recipe) {
  const maps = [];
  const seenChannels = new Set();
  const actualChannels = getMaterialTextureChannels();

  for (const field of getRecipeTextureFields()) {
    const textureName = recipe?.[field.field];
    if (typeof textureName !== 'string') continue;
    const resolved = findTexture(textureName);
    const record = manifest.textures[textureName];
    const texture = field.property ? material[field.property] : undefined;
    addMapRecord(maps, {
      channel: field.channel,
      label: field.label,
      texture,
      source: texture ? textureSource(texture) : resolved,
      component: record?.channel || record?.component,
    });
    seenChannels.add(field.channel);
  }

  for (const field of actualChannels) {
    const texture = material[field.property];
    if (!texture?.isTexture || seenChannels.has(field.channel)) continue;
    addMapRecord(maps, {
      channel: field.channel,
      label: field.label,
      texture,
    });
    seenChannels.add(field.channel);
  }

  return maps;
}

export function applyWoodlandMaterials(model, path) {
  const modelRecipe = modelRecipeFor(path);
  if (!modelRecipe) return;
  const [, entry] = modelRecipe;
  const loader = new THREE.TextureLoader();
  const cache = new Map();

  function texture(name, color) {
    const resolved = findTexture(name);
    if (!resolved.path) return null;
    const key = `${resolved.path}:${color}`;
    if (!cache.has(key)) {
      const map = loader.load(assetURL(resolved.path));
      map.flipY = path.toLowerCase().endsWith('.fbx');
      if (color) map.colorSpace = THREE.SRGBColorSpace;
      textureSources.set(map, resolved);
      cache.set(key, map);
    }
    return cache.get(key);
  }

  model.traverse(object => {
    if (!object.isMesh || !object.material) return;
    const replace = original => {
      const match = recipeForMaterial(original, entry);
      if (!match) return original;
      const { key: recipeKey, recipe } = match;
      const vertexColors = Boolean(object.geometry.getAttribute('color'));
      const material = new THREE.MeshStandardMaterial({
        name: original.name,
        color: recipe.color || '#ffffff',
        roughness: recipe.roughness ?? 0.72,
        side: recipe.two_sided ? THREE.DoubleSide : THREE.FrontSide,
        vertexColors,
      });
      material.userData.woodlandRecipeKey = recipeKey;
      if (recipe.albedo) material.map = texture(recipe.albedo, true);
      if (recipe.normal) material.normalMap = texture(recipe.normal, false);
      if (recipe.roughness_map) material.roughnessMap = texture(recipe.roughness_map, false);
      if (material.normalMap && recipe.normal_strength !== undefined) {
        material.normalScale.setScalar(recipe.normal_strength);
      }
      original.dispose();
      return material;
    };
    object.material = Array.isArray(object.material) ? object.material.map(replace) : replace(object.material);
  });
}

export function getMaterialSlots(model, path) {
  const modelEntry = modelRecipeFor(path)?.[1];
  const slots = [];
  const seenMaterials = new Set();

  const visit = (object, childIndices) => {
    if (object.isMesh && object.material) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material, slotIndex) => {
        if (!material || seenMaterials.has(material)) return;
        seenMaterials.add(material);
        const match = recipeForMaterial(material, modelEntry);
        const recipeKey = material.userData?.woodlandRecipeKey || match?.key;
        const recipe = recipeKey ? modelEntry?.materials?.[recipeKey] : match?.recipe;
        const id = recipeKey
          ? recipeSlotId(recipeKey)
          : fallbackSlotId(path, childIndices, slotIndex);

        const slot = {
          id,
          name: material.name?.trim() || recipe?.source_slot || recipeKey || `Material ${slots.length + 1}`,
          material,
          maps: mapsForMaterial(material, recipe),
        };
        slots.push(slot);
      });
    }
    object.children.forEach((child, index) => visit(child, [...childIndices, index]));
  };

  visit(model, []);
  return slots;
}

export function getTextureOwners(path) {
  return getTextureOwnersFromManifest(path, manifest, inventory);
}
