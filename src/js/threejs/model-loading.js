const modelResourceSnapshots = new WeakMap();
const disposedModels = new WeakSet();

/** @typedef {import('./model-types').LoadedModel} LoadedModel */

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

/**
 * @param {string} url
 * @param {string} type
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<LoadedModel>}
 */
export async function loadModel(url, type, { signal } = {}) {
  if (signal?.aborted) throw abortError();

  let Loader;
  if (type === 'fbx') ({ FBXLoader: Loader } = await import('three/addons/loaders/FBXLoader.js'));
  else if (type === 'obj') ({ OBJLoader: Loader } = await import('three/addons/loaders/OBJLoader.js'));
  else {
    // Keep the existing GLTF fallback for unknown format values.
    ({ GLTFLoader: Loader } = await import('three/addons/loaders/GLTFLoader.js'));
  }
  if (signal?.aborted) throw abortError();

  let load = new Loader().loadAsync(url);
  if (type !== 'fbx' && type !== 'obj') {
    load = load.then(gltf =>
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

/**
 * @param {LoadedModel} model
 * @param {{ context?: string }} [options]
 */
export function disposeModel(model, { context = 'model' } = {}) {
  if (!model || typeof model.traverse !== 'function' || disposedModels.has(model)) return;
  disposedModels.add(model);
  const reportFailure = createFailureReporter(context);
  const ownedTextures = modelResourceSnapshots.get(model);
  modelResourceSnapshots.delete(model);
  const bitmaps = new Set();
  const current = collectModelResources(model, reportFailure);
  const textures = new Set([...(ownedTextures || []), ...current.textures]);
  for (const geometry of current.geometries) safeRelease(geometry, 'dispose', 'dispose geometry', reportFailure);
  for (const skeleton of current.skeletons) safeRelease(skeleton, 'dispose', 'dispose skeleton', reportFailure);
  for (const material of current.materials) safeRelease(material, 'dispose', 'dispose material', reportFailure);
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
