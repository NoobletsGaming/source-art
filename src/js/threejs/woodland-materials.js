// @ts-check

import * as THREE from 'three';
import manifest from './woodland-materials.json';
import inventory, { structuredAssets } from 'virtual:asset-inventory';
import { assetURL } from '../asset-url.js';
import { createRecipeTextureErrorHandler } from './woodland-texture-errors.js';
import {
  createModelRecipeIndex,
  getMaterialTextureChannels,
  getRecipeTextureFields,
  getTextureOwnersFromManifest,
  materialSlotIdentity,
  resolveTexturePath,
  resolveTexturePathFromURL,
} from './material-paths.js';

/** @typedef {import('./model-types').LoadedModel} LoadedModel */
/** @typedef {import('./model-types').WoodlandMaterialMap} WoodlandMaterialMap */
/** @typedef {import('./model-types').WoodlandMaterialSlot} WoodlandMaterialSlot */
/** @typedef {import('./model-types').WoodlandTextureOwner} WoodlandTextureOwner */
/** @typedef {import('./model-types').WoodlandMaterialMap['state']} WoodlandMaterialMapState */
/** @typedef {{ source_slot?: string, albedo?: string, normal?: string, roughness_map?: string, color?: string, roughness?: number, two_sided?: boolean, normal_strength?: number, [field: string]: unknown }} WoodlandMaterialRecipe */
/** @typedef {{ source?: string, materials?: Record<string, WoodlandMaterialRecipe> }} WoodlandModelRecipe */
/** @typedef {{ source?: string, path?: string, channel?: string, component?: string | number }} WoodlandTextureRecord */
/** @typedef {{ path?: string, verified: boolean, candidates: string[] }} WoodlandTextureResolution */
/** @typedef {{ field: string, channel: string, label: string, property?: string }} WoodlandTextureField */
/** @typedef {{ property: string, channel: string, label: string }} MaterialTextureChannel */
/** @typedef {{ channel: string, label: string, texture?: THREE.Texture, source?: WoodlandTextureResolution, component?: string | number }} WoodlandMapSource */

/** @type {WeakMap<THREE.Texture, WoodlandTextureResolution>} */
const textureSources = new WeakMap();
/** @type {Map<string, [string, WoodlandModelRecipe] | null>} */
const modelRecipeIndex = createModelRecipeIndex(manifest, structuredAssets, inventory);
/** @type {Map<string, WoodlandTextureRecord>} */
const textureRecords = new Map(Object.entries(manifest.textures));

/**
 * @param {string} path
 * @returns {[string, WoodlandModelRecipe] | null}
 */
function modelRecipeFor(path) {
  return modelRecipeIndex.get(path) || null;
}

/**
 * @param {THREE.Material} material
 * @param {WoodlandModelRecipe | undefined} model
 * @returns {{ key: string, recipe: WoodlandMaterialRecipe } | null}
 */
function recipeForMaterial(material, model) {
  const recipeName = material.userData?.woodlandRecipeKey;
  if (typeof recipeName === 'string' && recipeName && model?.materials?.[recipeName]) {
    return { key: recipeName, recipe: model.materials[recipeName] };
  }

  const recipes = Object.entries(model?.materials || {});
  const direct = recipes.find(([key]) => key === material.name);
  if (direct) return { key: direct[0], recipe: direct[1] };
  const sourceSlot = recipes.find(([, recipe]) => recipe.source_slot === material.name);
  if (sourceSlot) return { key: sourceSlot[0], recipe: sourceSlot[1] };
  return recipes.length === 1 ? { key: recipes[0][0], recipe: recipes[0][1] } : null;
}

/**
 * @param {string} name
 * @returns {WoodlandTextureResolution}
 */
function findTexture(name) {
  return resolveTexturePath(name, textureRecords.get(name), inventory);
}

/**
 * @param {THREE.Texture} texture
 * @returns {WoodlandTextureResolution}
 */
function textureSource(texture) {
  const known = textureSources.get(texture);
  if (known) return known;
  const image = texture?.image ?? texture?.source?.data;
  const url = image?.currentSrc || image?.src || image?.url || image?.data?.src;
  return resolveTexturePathFromURL(url, inventory);
}

/**
 * @param {WoodlandMaterialMap[]} maps
 * @param {WoodlandMapSource} sourceRecord
 */
function addMapRecord(maps, { channel, label, texture, source, component }) {
  const hasTexture = Boolean(texture?.isTexture);
  const resolution = source || (texture?.isTexture ? textureSource(texture) : { verified: false, candidates: [] });
  const verified = Boolean(resolution.verified && resolution.path);
  const candidates = resolution.candidates || [];
  /** @type {WoodlandMaterialMapState} */
  const state = hasTexture
    ? verified ? 'bound' : candidates.length > 1 ? 'ambiguous' : 'unverified'
    : verified ? 'source-only' : candidates.length > 1 ? 'ambiguous' : 'missing';

  /** @type {WoodlandMaterialMap} */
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

/**
 * @param {THREE.Material} material
 * @param {string | undefined} property
 * @returns {THREE.Texture | undefined}
 */
function materialTexture(material, property) {
  if (!property) return undefined;
  const texture = Reflect.get(material, property);
  return isTexture(texture) ? texture : undefined;
}

/** @param {unknown} value @returns {value is THREE.Texture} */
function isTexture(value) {
  return Boolean(value && typeof value === 'object' && 'isTexture' in value && value.isTexture === true);
}

/**
 * @param {THREE.Material} material
 * @param {WoodlandMaterialRecipe | null | undefined} recipe
 * @returns {WoodlandMaterialMap[]}
 */
function mapsForMaterial(material, recipe) {
  /** @type {WoodlandMaterialMap[]} */
  const maps = [];
  const seenChannels = new Set();
  /** @type {WoodlandTextureField[]} */
  const recipeFields = getRecipeTextureFields();
  /** @type {MaterialTextureChannel[]} */
  const actualChannels = getMaterialTextureChannels();

  for (const field of recipeFields) {
    const textureName = recipe?.[field.field];
    if (typeof textureName !== 'string') continue;
    const resolved = findTexture(textureName);
    const record = textureRecords.get(textureName);
    const texture = materialTexture(material, field.property);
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
    const texture = materialTexture(material, field.property);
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

/** @param {THREE.Object3D} object @returns {object is THREE.Mesh} */
function isMeshObject(object) {
  return 'isMesh' in object
    && object.isMesh === true
    && 'geometry' in object
    && 'material' in object;
}

/**
 * @param {LoadedModel} model
 * @param {string} path
 * @param {{ signal?: AbortSignal }} [options]
 */
export function applyWoodlandMaterials(model, path, { signal } = {}) {
  const modelRecipe = modelRecipeFor(path);
  if (!modelRecipe) return;
  const [, entry] = modelRecipe;
  const loader = new THREE.TextureLoader();
  /** @type {Map<string, THREE.Texture>} */
  const cache = new Map();

  /** @param {string} name @param {boolean} color @returns {THREE.Texture | null} */
  function texture(name, color) {
    const resolved = findTexture(name);
    if (!resolved.path) return null;
    const key = `${resolved.path}:${color}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const onError = createRecipeTextureErrorHandler(resolved.path, path, signal);
    const map = loader.load(assetURL(resolved.path), undefined, undefined, onError);
    map.flipY = path.toLowerCase().endsWith('.fbx');
    if (color) map.colorSpace = THREE.SRGBColorSpace;
    textureSources.set(map, resolved);
    cache.set(key, map);
    return map;
  }

  model.traverse(object => {
    if (!isMeshObject(object) || !object.material) return;
    /** @param {THREE.Material} original @returns {THREE.Material} */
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

/**
 * @param {LoadedModel} model
 * @param {string} path
 * @returns {WoodlandMaterialSlot[]}
 */
export function getMaterialSlots(model, path) {
  const modelEntry = modelRecipeFor(path)?.[1];
  /** @type {WoodlandMaterialSlot[]} */
  const slots = [];
  /** @type {Set<THREE.Material>} */
  const seenMaterials = new Set();
  /** @type {Set<string>} */
  const seenRecipeKeys = new Set();

  /** @param {THREE.Object3D} object @param {number[]} childIndices */
  const visit = (object, childIndices) => {
    if (isMeshObject(object) && object.material) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material, slotIndex) => {
        if (!material || seenMaterials.has(material)) return;
        seenMaterials.add(material);
        const match = recipeForMaterial(material, modelEntry);
        const userRecipeKey = material.userData?.woodlandRecipeKey;
        const recipeKey = typeof userRecipeKey === 'string' && userRecipeKey ? userRecipeKey : match?.key;
        const isFirstRecipeInstance = recipeKey ? !seenRecipeKeys.has(recipeKey) : false;
        if (recipeKey) seenRecipeKeys.add(recipeKey);
        const recipe = recipeKey ? modelEntry?.materials?.[recipeKey] : match?.recipe;
        const identity = materialSlotIdentity(path, childIndices, slotIndex, recipeKey, isFirstRecipeInstance);

        const slot = {
          ...identity,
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

/**
 * @param {string} path
 * @returns {WoodlandTextureOwner[]}
 */
export function getTextureOwners(path) {
  return getTextureOwnersFromManifest(path, manifest, inventory, structuredAssets, modelRecipeIndex);
}
