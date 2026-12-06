import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { applyWoodlandMaterials } from './woodland-materials.js';

async function loadModel(url, type) {
  if (type === 'fbx') return new FBXLoader().loadAsync(url);
  if (type === 'obj') return new OBJLoader().loadAsync(url);
  const gltf = await new GLTFLoader().loadAsync(url);
  return Object.assign(gltf.scene, { animations: gltf.animations });
}

function disposeModel(model) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  model.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.skeleton) object.skeleton.dispose();
    for (const material of [object.material].flat().filter(Boolean)) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}

export function showModel(host, url, type, path) {
  host.classList.add('asset-preview--model');
  const viewport = document.createElement('div');
  viewport.className = 'asset-preview__viewport';
  const toolbar = document.createElement('div');
  toolbar.className = 'asset-preview__toolbar';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  status.textContent = 'Loading model…';
  toolbar.append(status);
  host.append(viewport, toolbar);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    status.textContent = 'WebGL is unavailable in this browser.';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.setAttribute('aria-label', 'Interactive model preview');
  viewport.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff2dd, 0x819781, 2.6));
  const key = new THREE.DirectionalLight(0xffe8bd, 2.4);
  key.position.set(4, 7, 5);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  let model;
  let mixer;
  let disposed = false;
  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  });
  resize.observe(viewport);
  let previousTime;
  renderer.setAnimationLoop(time => {
    if (previousTime !== undefined) mixer?.update(Math.min((time - previousTime) / 1000, 0.05));
    previousTime = time;
    controls.update();
    renderer.render(scene, camera);
  });

  const grid = new THREE.GridHelper(6, 16, 0x81958a, 0x405750);
  loadModel(url, type).then(loaded => {
    if (disposed) {
      disposeModel(loaded);
      return;
    }
    model = loaded;
    applyWoodlandMaterials(model, path);
    const bounds = new THREE.Box3().setFromObject(model, true);
    if (bounds.isEmpty()) {
      status.textContent = 'This file contains no renderable mesh.';
      return;
    }
    const center = bounds.getCenter(new THREE.Vector3());
    const radius = Math.max(bounds.getBoundingSphere(new THREE.Sphere()).radius, 0.001);
    const fit = () => {
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const viewAngle = Math.min(halfFov, Math.atan(Math.tan(halfFov) * camera.aspect));
      const distance = radius / Math.sin(viewAngle) * 1.12;
      controls.target.copy(center);
      camera.position.copy(center).addScaledVector(new THREE.Vector3(1, 0.58, 1.35).normalize(), distance);
      controls.update();
    };
    camera.near = Math.max(radius / 1000, 0.00001);
    camera.far = radius * 150;
    camera.updateProjectionMatrix();
    controls.maxDistance = radius * 25;
    controls.minDistance = radius * 0.05;
    grid.scale.setScalar(radius * 0.75);
    grid.position.set(center.x, bounds.min.y - radius * 0.015, center.z);
    scene.add(grid, model);
    fit();
    status.textContent = 'Drag to orbit · Scroll to zoom · Right-drag to pan';

    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = 'Fit view';
    reset.addEventListener('click', fit);
    toolbar.append(reset);
    if (model.animations?.length) {
      mixer = new THREE.AnimationMixer(model);
      const select = document.createElement('select');
      select.setAttribute('aria-label', 'Animation');
      select.add(new Option('Rest pose', ''));
      model.animations.forEach((clip, index) => select.add(new Option(clip.name || 'Clip ' + (index + 1), index)));
      select.addEventListener('change', () => {
        mixer.stopAllAction();
        if (select.value !== '') mixer.clipAction(model.animations[Number(select.value)]).play();
      });
      toolbar.append(select);
    }
  }).catch(error => {
    if (!disposed) status.textContent = 'Preview failed. ' + error.message;
  });

  return () => {
    disposed = true;
    resize.disconnect();
    renderer.setAnimationLoop(null);
    controls.dispose();
    if (model) {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(model);
      disposeModel(model);
    }
    grid.dispose();
    renderer.dispose();
  };
}


