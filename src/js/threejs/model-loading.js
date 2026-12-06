import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

const modelResourceSnapshots = new WeakMap();
const disposedModels = new WeakSet();

function abortError() {
  const error = new Error('The model load was cancelled.');
  error.name = 'AbortError';
  return error;
}

function loadWithSignal(load, signal) {
  if (!signal) return load;
  if (signal.aborted) {
    load.then(model => releaseModel(model, 'cancelled late model load'), () => {});
    return Promise.reject(abortError());
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const removeAbortListener = () => signal.removeEventListener('abort', onAbort);
    const onAbort = () => {
      if (settled) return;
      settled = true;
      removeAbortListener();
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });

    load.then(model => {
      if (settled || signal.aborted) {
        releaseModel(model, 'cancelled late model load');
        if (!settled) onAbort();
        return;
      }
      settled = true;
      removeAbortListener();
      resolve(model);
    }, error => {
      if (settled) return;
      settled = true;
      removeAbortListener();
      reject(signal.aborted ? abortError() : error);
    });
  });
}

export async function loadModel(url, type, { signal } = {}) {
  if (signal?.aborted) throw abortError();
  let load;
  if (type === 'fbx') load = new FBXLoader().loadAsync(url);
  else if (type === 'obj') load = new OBJLoader().loadAsync(url);
  else {
    load = new GLTFLoader().loadAsync(url).then(gltf =>
      Object.assign(gltf.scene, { animations: gltf.animations }),
    );
  }
  load = load.then(model => {
    modelResourceSnapshots.set(model, collectModelResources(model).textures);
    return model;
  });
  return loadWithSignal(load, signal);
}

function addModelTextures(value, textures, seen = new Set()) {
  if (!value || typeof value !== 'object') return;
  if (value.isTexture) {
    textures.add(value);
    return;
  }
  if (seen.has(value)) return;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return;
  seen.add(value);
  for (const child of Object.values(value)) addModelTextures(child, textures, seen);
}

function addMaterialTextures(material, textures) {
  for (const value of Object.values(material)) {
    if (value?.isTexture) textures.add(value);
  }
  if (material.isShaderMaterial || material.isRawShaderMaterial) {
    addModelTextures(material.uniforms, textures);
  }
}

function bitmapSources(texture, bitmaps) {
  const source = texture?.source?.data ?? texture?.image;
  for (const image of Array.isArray(source) ? source : [source]) {
    if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) bitmaps.add(image);
  }
}

function collectModelResources(model, onFailure) {
  const resources = {
    geometries: new Set(),
    materials: new Set(),
    textures: new Set(),
    skeletons: new Set(),
  };
  try {
    model.traverse(object => {
      try {
        if (object.geometry) resources.geometries.add(object.geometry);
        if (object.skeleton) resources.skeletons.add(object.skeleton);
        for (const material of [object.material].flat().filter(Boolean)) {
          resources.materials.add(material);
          addMaterialTextures(material, resources.textures);
        }
      } catch (error) {
        onFailure?.('traverse model resources', error);
      }
    });
  } catch (error) {
    onFailure?.('traverse model resources', error);
  }
  return resources;
}

function createFailureReporter(context) {
  let hasReported = false;
  return (operation, error) => {
    if (hasReported) return;
    hasReported = true;
    try {
      console.error(`Model cleanup failed during ${operation} (${context}).`, error);
    } catch {
      // Logging must not interrupt best-effort cleanup.
    }
  };
}

export function disposeModel(model, { context = 'model' } = {}) {
  if (!model || typeof model.traverse !== 'function' || disposedModels.has(model)) return;
  disposedModels.add(model);
  const reportFailure = createFailureReporter(context);
  const ownedTextures = modelResourceSnapshots.get(model);
  modelResourceSnapshots.delete(model);
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set(ownedTextures || []);
  const skeletons = new Set();
  const bitmaps = new Set();
  const current = collectModelResources(model, reportFailure);
  current.geometries.forEach(resource => geometries.add(resource));
  current.materials.forEach(resource => materials.add(resource));
  current.textures.forEach(resource => textures.add(resource));
  current.skeletons.forEach(resource => skeletons.add(resource));
  for (const geometry of geometries) safeRelease(geometry, 'dispose', 'dispose geometry', reportFailure);
  for (const skeleton of skeletons) safeRelease(skeleton, 'dispose', 'dispose skeleton', reportFailure);
  for (const material of materials) safeRelease(material, 'dispose', 'dispose material', reportFailure);
  for (const texture of textures) {
    try {
      bitmapSources(texture, bitmaps);
    } catch (error) {
      reportFailure('collect texture image bitmaps', error);
    }
    safeRelease(texture, 'dispose', 'dispose texture', reportFailure);
  }
  for (const bitmap of bitmaps) safeRelease(bitmap, 'close', 'close image bitmap', reportFailure);
}

function safeRelease(resource, method, operation, reportFailure) {
  try {
    resource?.[method]?.();
  } catch (error) {
    reportFailure(operation, error);
  }
}

function releaseModel(model, context) {
  try {
    disposeModel(model, { context });
  } catch {
    // Late results must not create an unhandled rejection after cancellation.
  }
}
