import * as THREE from 'three';
import { assetURL } from '../asset-url.js';
import { modelTypes } from '../domain/asset-formats.js';
import { disposeModel, loadModel } from './model-loading.js';
import { applyWoodlandMaterials } from './woodland-materials.js';

const thumbnailSize = 112;
const thumbnailDirection = new THREE.Vector3(1, 0.58, 1.35).normalize();

let renderer;
let scene;
let camera;
let rendererUnavailable = false;
let activeStrips = 0;
let rendererReleaseGeneration = 0;
let renderQueue = Promise.resolve();

function ensureRenderer() {
  if (renderer) return true;
  if (rendererUnavailable) return false;

  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
  } catch {
    rendererUnavailable = true;
    return false;
  }

  renderer.setPixelRatio(1);
  renderer.setSize(thumbnailSize, thumbnailSize, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();
  const hemisphere = new THREE.HemisphereLight(0xfff2dd, 0x819781, 2.6);
  const key = new THREE.DirectionalLight(0xffe8bd, 2.4);
  key.position.set(4, 7, 5);
  scene.add(hemisphere, key);

  camera = new THREE.PerspectiveCamera(38, 1, 0.01, 1000);
  return true;
}

function releaseRendererWhenIdle() {
  const generation = ++rendererReleaseGeneration;
  renderQueue = renderQueue.then(() => {
    if (activeStrips || generation !== rendererReleaseGeneration || !renderer) return;
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
    renderer = undefined;
    scene = undefined;
    camera = undefined;
  });
}

function textureImages(model) {
  const images = new Set();
  model.traverse(object => {
    for (const material of [object.material].flat().filter(Boolean)) {
      for (const value of Object.values(material)) {
        if (!value?.isTexture) continue;
        const image = value.image ?? value.source?.data;
        for (const candidate of Array.isArray(image) ? image : [image]) {
          if (candidate?.complete === false && typeof candidate.addEventListener === 'function') {
            images.add(candidate);
          }
        }
      }
    }
  });
  return [...images];
}

function waitForTextures(model, signal) {
  const pending = new Set(textureImages(model));
  if (!pending.size || signal.aborted) return Promise.resolve();

  return new Promise(resolve => {
    let timer;
    const listeners = new Map();
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      for (const [image, onReady] of listeners) {
        image.removeEventListener('load', onReady);
        image.removeEventListener('error', onReady);
      }
      resolve();
    };
    const onReady = image => {
      pending.delete(image);
      if (!pending.size) finish();
    };

    signal.addEventListener('abort', finish, { once: true });
    timer = setTimeout(finish, 900);
    for (const image of pending) {
      const ready = () => onReady(image);
      listeners.set(image, ready);
      image.addEventListener('load', ready, { once: true });
      image.addEventListener('error', ready, { once: true });
      if (image.complete) ready();
    }
  });
}

function attachThumbnail(art, imageUrl, signal, isActive) {
  if (signal.aborted) return;
  const image = new Image();
  image.className = 'asset-strip__thumbnail';
  image.alt = '';
  image.setAttribute('aria-hidden', 'true');
  image.decoding = 'async';
  const cleanup = () => {
    image.removeEventListener('load', onLoad);
    image.removeEventListener('error', cleanup);
    signal.removeEventListener('abort', cleanup);
  };
  const onLoad = () => {
    cleanup();
    if (isActive() && art.isConnected) art.replaceChildren(image);
  };
  image.addEventListener('load', onLoad, { once: true });
  image.addEventListener('error', cleanup, { once: true });
  signal.addEventListener('abort', cleanup, { once: true });
  image.src = imageUrl;
}

async function renderThumbnail(art, path, type, signal, isActive) {
  if (!isActive() || !art.isConnected || signal.aborted || !ensureRenderer()) return;

  let model;
  try {
    model = await loadModel(assetURL(path), type, { signal });
    if (!isActive() || !art.isConnected || signal.aborted) return;

    applyWoodlandMaterials(model, path, { signal });
    await waitForTextures(model, signal);
    if (!isActive() || !art.isConnected || signal.aborted) return;

    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model, true);
    if (bounds.isEmpty()) return;

    const center = bounds.getCenter(new THREE.Vector3());
    const radius = Math.max(bounds.getBoundingSphere(new THREE.Sphere()).radius, 0.001);
    camera.near = Math.max(radius / 1000, 0.00001);
    camera.far = radius * 150;
    camera.updateProjectionMatrix();
    const distance = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.12;
    camera.position.copy(center).addScaledVector(thumbnailDirection, distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();

    scene.add(model);
    renderer.render(scene, camera);
    attachThumbnail(art, renderer.domElement.toDataURL('image/png'), signal, isActive);
  } catch {
    // Keep the format icon in place if loading or rendering fails.
  } finally {
    if (model) {
      scene?.remove(model);
      disposeModel(model);
    }
  }
}

function queueThumbnail(art, path, type, signal, isActive) {
  const render = () => renderThumbnail(art, path, type, signal, isActive);
  renderQueue = renderQueue.then(render, render).catch(() => {});
}

export function mountRelatedModelPreviews(strip) {
  const arts = [...strip.querySelectorAll('[data-model-preview-path]')];
  if (!arts.length || typeof IntersectionObserver !== 'function') return undefined;

  if (activeStrips === 0) rendererUnavailable = false;
  activeStrips += 1;
  rendererReleaseGeneration += 1;
  let active = true;
  const controller = new AbortController();
  const isActive = () => active && strip.isConnected;
  const queued = new WeakSet();
  const observer = new IntersectionObserver(observations => {
    for (const observation of observations) {
      if (!observation.isIntersecting || queued.has(observation.target)) continue;
      queued.add(observation.target);
      observer.unobserve(observation.target);
      const { modelPreviewPath: path, modelPreviewType: type } = observation.target.dataset;
      if (path && modelTypes.has(type)) queueThumbnail(observation.target, path, type, controller.signal, isActive);
    }
  }, { rootMargin: '100px 160px', threshold: 0.01 });
  arts.forEach(art => observer.observe(art));

  return () => {
    if (!active) return;
    active = false;
    observer.disconnect();
    controller.abort();
    activeStrips -= 1;
    releaseRendererWhenIdle();
  };
}
