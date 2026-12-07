import assert from 'node:assert/strict';
import test from 'node:test';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { disposeModel, loadModel } from '../src/js/threejs/model-loading.js';

function disposable() {
  return {
    calls: 0,
    dispose() {
      this.calls += 1;
    },
  };
}

function makeModel(resources) {
  return {
    traverse(visit) {
      visit(resources);
    },
  };
}

function captureCleanupErrors(t) {
  const errors = [];
  t.mock.method(console, 'error', (...args) => errors.push(args));
  return errors;
}

test('disposeModel releases unique model resources once', () => {
  const geometry = disposable();
  const skeleton = disposable();
  const texture = Object.assign(disposable(), { isTexture: true });
  const material = Object.assign(disposable(), { map: texture });
  const model = {
    traverse(visit) {
      visit({ geometry, skeleton, material });
      visit({ geometry, material: [material, material] });
    },
  };

  disposeModel(model);
  disposeModel(model);

  assert.equal(geometry.calls, 1);
  assert.equal(skeleton.calls, 1);
  assert.equal(material.calls, 1);
  assert.equal(texture.calls, 1);
});

test('disposeModel preserves the load-time texture snapshot after model materials change', async t => {
  const texture = Object.assign(disposable(), { isTexture: true });
  const material = Object.assign(disposable(), { map: texture });
  const resources = { material };
  const model = makeModel(resources);
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({ scene: model, animations: [] }));

  assert.equal(await loadModel('changed.glb', 'glb'), model);
  delete resources.material;
  disposeModel(model);

  assert.equal(texture.calls, 1);
});

test('disposeModel reports the first traversal failure and continues cleanup', t => {
  const traversalError = new Error('broken model object');
  const invalidObject = Object.defineProperty({}, 'geometry', {
    get() {
      throw traversalError;
    },
  });
  const geometry = disposable();
  const material = disposable();
  const cleanupError = new Error('geometry cleanup failed');
  const invalidGeometry = { dispose() { throw cleanupError; } };
  const errors = captureCleanupErrors(t);
  const model = {
    traverse(visit) {
      visit(invalidObject);
      visit({ geometry: invalidGeometry, material });
      visit({ geometry });
    },
  };

  disposeModel(model, { context: 'viewer route teardown' });

  assert.equal(geometry.calls, 1);
  assert.equal(material.calls, 1);
  assert.equal(errors.length, 1);
  assert.match(errors[0][0], /traverse model resources.*viewer route teardown/);
  assert.strictEqual(errors[0][1], traversalError);
});

test('disposeModel logs a falsy cleanup failure and releases later resources', t => {
  const errors = captureCleanupErrors(t);
  const geometry = { dispose() { throw 0; } };
  const material = disposable();
  const model = {
    traverse(visit) {
      visit({ geometry });
      visit({ material });
    },
  };

  disposeModel(model, { context: 'inspector teardown' });

  assert.equal(material.calls, 1);
  assert.equal(errors.length, 1);
  assert.match(errors[0][0], /dispose geometry.*inspector teardown/);
  assert.strictEqual(errors[0][1], 0);
});

test('loadModel selects a loader by format and preserves the GLTF fallback', async t => {
  const loaded = [];
  const fbx = makeModel({});
  const obj = makeModel({});
  const gltf = makeModel({});
  const animations = [{ name: 'idle' }];

  t.mock.method(FBXLoader.prototype, 'loadAsync', async url => {
    loaded.push(['fbx', url]);
    return fbx;
  });
  t.mock.method(OBJLoader.prototype, 'loadAsync', async url => {
    loaded.push(['obj', url]);
    return obj;
  });
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async url => {
    loaded.push(['gltf', url]);
    return { scene: gltf, animations };
  });

  assert.equal(await loadModel('runner.fbx', 'fbx'), fbx);
  assert.equal(await loadModel('rock.obj', 'obj'), obj);
  assert.equal(await loadModel('flower.glb', 'glb'), gltf);
  assert.equal(await loadModel('legacy.model', 'unknown'), gltf);
  assert.equal(gltf.animations, animations);
  assert.deepEqual(loaded, [
    ['fbx', 'runner.fbx'],
    ['obj', 'rock.obj'],
    ['gltf', 'flower.glb'],
    ['gltf', 'legacy.model'],
  ]);

  disposeModel(fbx);
  disposeModel(obj);
  disposeModel(gltf);
});

test('an abort before the loader fetch prevents the model request', async t => {
  let fetchCalls = 0;
  t.mock.method(FBXLoader.prototype, 'loadAsync', async () => {
    fetchCalls += 1;
    return makeModel({});
  });

  const controller = new AbortController();
  const load = loadModel('cancel-before-fetch.fbx', 'fbx', { signal: controller.signal });
  controller.abort();

  await assert.rejects(load, { name: 'AbortError' });
  assert.equal(fetchCalls, 0);
});

test('aborting a load disposes a model that resolves late', async t => {
  let resolveLoad;
  let notifyFetchStarted;
  const fetchStarted = new Promise(resolve => {
    notifyFetchStarted = resolve;
  });
  const result = new Promise(resolve => {
    resolveLoad = resolve;
  });
  t.mock.method(GLTFLoader.prototype, 'loadAsync', () => {
    notifyFetchStarted();
    return result;
  });

  const errors = captureCleanupErrors(t);
  const geometry = {
    calls: 0,
    dispose() {
      this.calls += 1;
      throw new Error('late geometry cleanup failed');
    },
  };
  const material = disposable();
  const model = makeModel({ geometry, material });
  const controller = new AbortController();
  const load = loadModel('late.glb', 'glb', { signal: controller.signal });
  await fetchStarted;
  controller.abort();

  await assert.rejects(load, { name: 'AbortError' });
  resolveLoad({ scene: model, animations: [] });
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(geometry.calls, 1);
  assert.equal(material.calls, 1);
  assert.equal(errors.length, 1);
  assert.match(errors[0][0], /dispose geometry.*cancelled late model load/);
  assert.equal(errors[0][1].message, 'late geometry cleanup failed');
});
