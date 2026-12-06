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

test('disposeModel releases unique model resources once', () => {
  const geometry = disposable();
  const skeleton = disposable();
  const texture = Object.assign(disposable(), { isTexture: true });
  const material = Object.assign(disposable(), { map: texture });
  const model = makeModel({
    geometry,
    skeleton,
    material: [material, material],
  });

  disposeModel(model);
  disposeModel(model);

  assert.equal(geometry.calls, 1);
  assert.equal(skeleton.calls, 1);
  assert.equal(material.calls, 1);
  assert.equal(texture.calls, 1);
});

test('loadModel selects the FBX and OBJ loaders and attaches GLTF animations', async t => {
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
  assert.equal(gltf.animations, animations);
  assert.deepEqual(loaded, [
    ['fbx', 'runner.fbx'],
    ['obj', 'rock.obj'],
    ['gltf', 'flower.glb'],
  ]);

  disposeModel(fbx);
  disposeModel(obj);
  disposeModel(gltf);
});

test('aborting a load disposes a model that resolves late', async t => {
  let resolveLoad;
  const result = new Promise(resolve => {
    resolveLoad = resolve;
  });
  t.mock.method(GLTFLoader.prototype, 'loadAsync', () => result);

  const geometry = disposable();
  const material = disposable();
  const model = makeModel({ geometry, material });
  const controller = new AbortController();
  const load = loadModel('late.glb', 'glb', { signal: controller.signal });
  controller.abort();

  await assert.rejects(load, { name: 'AbortError' });
  resolveLoad({ scene: model, animations: [] });
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(geometry.calls, 1);
  assert.equal(material.calls, 1);
});
