import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import '../scss/wardrobe-demo.scss';

const BASE_URL = import.meta.env.BASE_URL;
const PRESETS = ['chibi', 'jade', 'shaun'];
const CATEGORY_SLOTS = {
  Hair: ['hair'],
  Clothes: ['top', 'bottoms', 'shoes'],
  Face: ['face'],
  Accessories: ['eyewear', 'scarf'],
};
const SLOT_LABELS = {
  face: 'Face',
  hair: 'Hair',
  top: 'Top',
  bottoms: 'Bottoms',
  shoes: 'Shoes',
  eyewear: 'Eyewear',
  scarf: 'Scarf',
};
const COLOR_LABELS = {
  skin: 'Skin',
  eyes: 'Eyes',
  hair: 'Hair',
  top: 'Top',
  'top.accent': 'Top details',
  bottoms: 'Bottoms',
  'bottoms.accent': 'Bottoms details',
  shoes: 'Shoes',
  'shoes.accent': 'Shoe details',
  eyewear: 'Eyewear',
  scarf: 'Scarf',
};
const PALETTE = [
  { name: 'Cocoa', color: '#855447' },
  { name: 'Caramel', color: '#b87958' },
  { name: 'Auburn', color: '#bd5d49' },
  { name: 'Honey', color: '#e8bd70' },
  { name: 'Lilac', color: '#b38ad0' },
  { name: 'Lagoon', color: '#76c9c4' },
];

const canvas = document.querySelector('#character-preview');
const stage = document.querySelector('#preview-stage');
const previewStatus = document.querySelector('#preview-status');
const categoryOptions = document.querySelector('#category-options');
const slotOptions = document.querySelector('#slot-options');
const colorChannel = document.querySelector('#color-channel');
const colorTint = document.querySelector('#color-tint');
const colorSwatches = document.querySelector('#color-swatches');
const draftData = document.querySelector('#draft-data');
const saveStatus = document.querySelector('#save-status');
const resetColorButton = document.querySelector('#reset-color');
const restoreBaseButton = document.querySelector('#restore-base');
const saveLookButton = document.querySelector('#save-look');
const renderPosesButton = document.querySelector('#render-poses');
const poseGrid = document.querySelector('#pose-grid');
const poseStatus = document.querySelector('#pose-status');
const poseDownload = document.querySelector('#download-poses');

let catalog;
let renderer;
let scene;
let camera;
let controls;
let modelRoot;
let targetSkeleton;
let activeCategory = 'Hair';
let bundles = new Map();
let currentLook = { base: 'chibi', styles: {}, colors: {} };
let resizeObserver;
let runnerAnimations;

const status = message => {
  previewStatus.textContent = message;
};

const createElement = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function cleanLook(value) {
  const styles = {};
  const colors = {};
  const previousBase = catalog.presets[value.base] || catalog.presets.chibi;
  for (const [slot, style] of Object.entries({ ...previousBase, ...value.styles })) {
    if (catalog.styles[slot]?.includes(style)) styles[slot] = style;
  }
  for (const [channel, color] of Object.entries(value.colors || {})) {
    if (catalog.color_channels[channel] && /^#[\da-f]{6}$/i.test(color)) colors[channel] = color;
  }
  return {
    base: 'chibi',
    styles,
    colors,
  };
}

function loadSavedLook() {
  try {
    const saved = localStorage.getItem('strawberry-hollow-wardrobe-demo');
    if (saved) currentLook = cleanLook(JSON.parse(saved));
  } catch {
    currentLook = { base: 'chibi', styles: {}, colors: {} };
  }
}

function currentStyles() {
  return { ...catalog.presets[currentLook.base], ...currentLook.styles };
}

function presetName(id) {
  return catalog.presets[id]?.label || id.charAt(0).toUpperCase() + id.slice(1);
}

const STYLE_LABELS = {
  hair: { jade: 'Auburn Waves', shaun: 'Chestnut Curls' },
  face: { jade: 'Hazel Eyes', shaun: 'Brown Eyes' },
  top: { jade: 'Lilac Corset', shaun: 'Blue Camp Shirt' },
  bottoms: { jade: 'Lilac Skirt', shaun: 'Sage Shorts' },
  shoes: { jade: 'Rose Boots', shaun: 'Cream Sneakers' },
  eyewear: { jade: 'Round Glasses' },
};

function styleName(id, slot) {
  if (id === 'hidden') return 'Hidden';
  if (id === 'none') return 'None';
  if (STYLE_LABELS[slot]?.[id]) return STYLE_LABELS[slot][id];
  return presetName(id);
}

function updateDraftData() {
  draftData.textContent = JSON.stringify(currentLook, null, 2);
}

function renderCategoryOptions() {
  const buttons = [...categoryOptions.querySelectorAll('[data-category]')];
  for (const button of buttons) {
    const selected = button.dataset.category === activeCategory;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    button.onclick = () => {
      activeCategory = button.dataset.category;
      document.querySelector('#category-panel').setAttribute('aria-labelledby', button.id);
      renderCategoryOptions();
      renderSlotOptions();
    };
    button.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const index = buttons.indexOf(button);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].click();
      buttons[next].focus();
    };
  }
}

function renderSlotOptions() {
  slotOptions.replaceChildren();
  for (const slot of CATEGORY_SLOTS[activeCategory]) {
    const field = createElement('fieldset', 'wardrobe-demo__slot-field');
    const caption = createElement('legend', 'wardrobe-demo__slot-label', SLOT_LABELS[slot]);
    const grid = createElement('div', 'wardrobe-demo__style-grid');
    for (const style of catalog.styles[slot] || []) {
      const button = createElement('button', 'wardrobe-demo__style-card');
      button.type = 'button';
      button.dataset.slot = slot;
      button.dataset.style = style;
      button.setAttribute('aria-label', `${SLOT_LABELS[slot]}: ${styleName(style, slot)}`);
      button.setAttribute('aria-pressed', String(currentStyles()[slot] === style));
      const thumbnail = document.createElement('canvas');
      thumbnail.width = 160;
      thumbnail.height = 160;
      thumbnail.setAttribute('aria-hidden', 'true');
      button.append(thumbnail, createElement('span', '', styleName(style, slot)));
      button.addEventListener('click', () => {
        currentLook.styles[slot] = style;
        updateDraftData();
        refreshAppearance();
        renderSlotOptions();
        slotOptions.querySelector(`[data-slot="${slot}"][data-style="${style}"]`)?.focus();
      });
      grid.append(button);
    }
    field.append(caption, grid);
    slotOptions.append(field);
  }
  renderStylePreviews();
}

function renderStylePreviews() {
  if (!modelRoot || !renderer) return;
  const savedStyles = { ...currentLook.styles };
  for (const button of slotOptions.querySelectorAll('[data-slot]')) {
    currentLook.styles = { ...savedStyles, [button.dataset.slot]: button.dataset.style };
    refreshAppearance();
    const slot = button.dataset.slot;
    const previewCamera = slot === 'hair' || slot === 'face' ? headPreviewCamera(slot) : camera;
    renderer.render(scene, previewCamera);
    const image = button.querySelector('canvas');
    const context = image.getContext('2d');
    const side = Math.min(canvas.width, canvas.height);
    context.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, image.width, image.height);
  }
  currentLook.styles = savedStyles;
  refreshAppearance();
}

function headPreviewCamera(slot) {
  const bounds = new THREE.Box3();
  const character = bundles.get('chibi').scene;
  for (const part of ['face', 'hair', 'eyewear']) {
    const group = character.getObjectByName(`wardrobe-${part}`);
    if (group) bounds.union(new THREE.Box3().setFromObject(group));
  }
  if (bounds.isEmpty()) return camera;
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const extent = Math.max(size.x, size.y);
  if (slot === 'hair') center.y -= extent * 0.14;
  const view = camera.clone();
  const effectiveFov = THREE.MathUtils.degToRad(view.fov) / 2;
  const cropFactor = Math.min(1, view.aspect);
  const padding = slot === 'hair' ? 1.45 : 1.15;
  const distance = extent * padding / (2 * Math.tan(effectiveFov) * cropFactor);
  view.position.set(center.x, center.y, bounds.max.z + distance);
  view.lookAt(center);
  view.updateMatrixWorld();
  return view;
}

function renderColorChannels() {
  colorChannel.replaceChildren();
  for (const channel of Object.keys(catalog.color_channels)) {
    const option = document.createElement('option');
    option.value = channel;
    option.textContent = COLOR_LABELS[channel] || channel;
    colorChannel.append(option);
  }
  colorChannel.value = 'hair';
  colorChannel.addEventListener('change', renderColorControls);
  colorTint.addEventListener('input', () => {
    currentLook.colors[colorChannel.value] = colorTint.value.toLowerCase();
    renderSwatches();
    updateDraftData();
    refreshAppearance();
    renderStylePreviews();
  });
  resetColorButton.addEventListener('click', () => {
    delete currentLook.colors[colorChannel.value];
    renderColorControls();
    updateDraftData();
    refreshAppearance();
    renderStylePreviews();
  });
  renderSwatches();
  renderColorControls();
}

function renderSwatches() {
  colorSwatches.replaceChildren();
  for (const item of PALETTE) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wardrobe-demo__swatch';
    button.style.setProperty('--swatch-color', item.color);
    button.setAttribute('aria-label', `${item.name} tint`);
    button.setAttribute('aria-pressed', String(currentLook.colors[colorChannel.value] === item.color));
    button.title = item.name;
    button.addEventListener('click', () => {
      currentLook.colors[colorChannel.value] = item.color;
      renderColorControls();
      updateDraftData();
      refreshAppearance();
      renderStylePreviews();
    });
    colorSwatches.append(button);
  }
}

function renderColorControls() {
  colorTint.value = currentLook.colors[colorChannel.value] || '#ffffff';
  renderSwatches();
}

function renderEditor() {
  renderCategoryOptions();
  renderSlotOptions();
  if (catalog) {
    if (!colorChannel.options.length) renderColorChannels();
    else renderColorControls();
  }
  updateDraftData();
}

function materialChannel(materialName, slot) {
  const name = materialName.toLowerCase();
  for (const channel of ['skin', 'eyes', `${slot}.accent`, slot]) {
    for (const pattern of catalog.color_channels[channel] || []) {
      const normalized = pattern.toLowerCase();
      if (normalized === `@${slot}` || name.includes(normalized)) return channel;
    }
  }
  return '';
}

function tintedMaterial(material, slot) {
  const copy = material.clone();
  const channel = materialChannel(material.name || '', slot);
  const color = currentLook.colors[channel];
  if (color) copy.color.set(color);
  return copy;
}

function releaseGroup(group) {
  group.traverse(object => {
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      material?.dispose();
    }
  });
}

function sourceParts(slot, style) {
  const bundle = bundles.get(style);
  if (!bundle) return [];
  const prefix = THREE.PropertyBinding.sanitizeNodeName(`${slot} | ${style}`).toLowerCase();
  const parts = new Set();
  bundle.scene.traverse(node => {
    if (!node.name.toLowerCase().startsWith(prefix)) return;
    if (node.isSkinnedMesh) parts.add(node);
    else {
      node.traverse(child => {
        if (child.isSkinnedMesh) parts.add(child);
      });
    }
  });
  return [...parts];
}

function addSlot(slot, style) {
  if (style === 'hidden' || style === 'none') return;
  const sourceBundle = bundles.get(style);
  const parts = sourceParts(slot, style);
  if (!parts.length) throw new Error(`No ${styleName(style, slot)} ${SLOT_LABELS[slot].toLowerCase()} mesh was found.`);
  sourceBundle.scene.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(sourceBundle.scene.matrixWorld).invert();
  const group = new THREE.Group();
  group.name = `wardrobe-${slot}`;
  for (const source of parts) {
    const part = source.clone(false);
    part.visible = true;
    part.material = Array.isArray(source.material)
      ? source.material.map(material => tintedMaterial(material, slot))
      : tintedMaterial(source.material, slot);
    part.skeleton = targetSkeleton;
    part.bind(targetSkeleton, source.bindMatrix.clone());
    source.updateWorldMatrix(true, false);
    part.matrix.copy(rootInverse).multiply(source.matrixWorld);
    part.matrixAutoUpdate = false;
    part.matrixWorldNeedsUpdate = true;
    part.frustumCulled = false;
    part.castShadow = true;
    part.receiveShadow = true;
    group.add(part);
  }
  bundles.get('chibi').scene.add(group);
}

function refreshAppearance() {
  if (!modelRoot || !targetSkeleton) return;
  try {
    for (const slot of Object.keys(catalog.styles)) {
      const chibiScene = bundles.get('chibi').scene;
      const oldGroup = chibiScene.getObjectByName(`wardrobe-${slot}`);
      if (oldGroup) {
        chibiScene.remove(oldGroup);
        releaseGroup(oldGroup);
      }
      addSlot(slot, currentStyles()[slot]);
    }
    modelRoot.updateMatrixWorld(true);
    status('Showing your Chibi. Drag to rotate this static preview.');
    updateDraftData();
  } catch (error) {
    status(`Preview could not update: ${error.message}`);
  }
}

function matricesMatch(first, second) {
  return first.elements.every((value, index) => Math.abs(value - second.elements[index]) < 0.0001);
}

function validateBundleRig(bundle, label) {
  let sourceSkeleton;
  bundle.scene.traverse(node => {
    if (!sourceSkeleton && node.isSkinnedMesh) sourceSkeleton = node.skeleton;
  });
  if (!sourceSkeleton || sourceSkeleton.bones.length !== targetSkeleton.bones.length) {
    throw new Error(`${label} does not use Chibi’s shared wardrobe rig.`);
  }
  for (let index = 0; index < targetSkeleton.bones.length; index += 1) {
    if (sourceSkeleton.bones[index].name !== targetSkeleton.bones[index].name
      || !matricesMatch(sourceSkeleton.boneInverses[index], targetSkeleton.boneInverses[index])) {
      throw new Error(`${label} has a different wardrobe rig at bone ${index + 1}.`);
    }
  }
}

function initializeRenderer() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#e7e7c8');
  camera = new THREE.PerspectiveCamera(31, 1, 0.01, 100);
  scene.add(new THREE.HemisphereLight('#fff8eb', '#77816b', 2.3));

  const key = new THREE.DirectionalLight('#fff1d9', 3.2);
  key.position.set(-3.8, 6.2, 5.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(key);

  const fill = new THREE.DirectionalLight('#dce7ff', 1.2);
  fill.position.set(4.5, 3.2, -3.5);
  scene.add(fill);

  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minPolarAngle = 0.48;
  controls.maxPolarAngle = Math.PI - 0.5;

  resizeObserver = new ResizeObserver(() => {
    const width = Math.max(stage.clientWidth, 1);
    const height = Math.max(stage.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });
  resizeObserver.observe(stage);
  const renderFrame = () => {
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(renderFrame);
  };
  renderFrame();
}

function frameModel() {
  const chibi = bundles.get('chibi');
  chibi.scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(chibi.scene);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const height = Math.max(size.y, 1.1);
  camera.position.set(center.x, center.y + height * 0.1, center.z + height * 2.7);
  camera.lookAt(center);
  controls.target.copy(center);
  controls.minDistance = height * 1.45;
  controls.maxDistance = height * 4.2;
  controls.update();

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(height * 0.62, 64),
    new THREE.ShadowMaterial({ color: '#4b594d', opacity: 0.2 }),
  );
  floor.name = 'preview-floor';
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(center.x, bounds.min.y + 0.002, center.z);
  floor.receiveShadow = true;
  scene.add(floor);
}

function poseCamera() {
  const bounds = new THREE.Box3();
  const character = bundles.get('chibi').scene;
  for (const slot of Object.keys(catalog.styles)) {
    const group = character.getObjectByName(`wardrobe-${slot}`);
    if (group) bounds.union(new THREE.Box3().setFromObject(group));
  }
  if (bounds.isEmpty()) throw new Error('Could not frame the current look.');
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const extent = Math.max(size.x, size.y, size.z * 0.8);
  const view = camera.clone();
  const cropFactor = Math.min(1, view.aspect);
  const distance = extent * 1.25 / (2 * Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * cropFactor);
  view.position.set(center.x, center.y + extent * 0.04, bounds.max.z + distance);
  view.lookAt(center);
  view.updateMatrixWorld();
  return view;
}

async function renderPoseReview() {
  if (!modelRoot || !targetSkeleton) return;
  renderPosesButton.disabled = true;
  poseStatus.textContent = 'Loading Runner animations…';
  try {
    if (!runnerAnimations) {
      const runner = await new GLTFLoader().loadAsync(`${BASE_URL}wardrobe-demo/models/runner-animations.glb`);
      validateBundleRig(runner, 'Runner animations');
      runnerAnimations = runner.animations;
    }
    const poses = [
      { label: 'Idle', clip: 'Anim_Chibi_Idle', fraction: 0 },
      { label: 'Sprint', clip: 'Anim_Chibi_Sprint', fraction: 0.25 },
      { label: 'Ledge hang', clip: 'Anim_Chibi_LedgeHang', fraction: 0.5 },
      { label: 'Jump', clip: 'Anim_Chibi_JumpStart', fraction: 0.5 },
      { label: 'Swim', clip: 'Anim_Chibi_Swim', fraction: 0.35 },
      { label: 'Zipline glide', clip: 'Anim_Chibi_ZipGlide', fraction: 0.5 },
    ];
    const clips = poses.map(pose => {
      const clip = runnerAnimations.find(candidate => candidate.name === pose.clip);
      if (!clip) throw new Error(`Missing ${pose.label} animation.`);
      return clip;
    });
    const mixer = new THREE.AnimationMixer(bundles.get('chibi').scene);
    const previousRotation = modelRoot.rotation.y;
    const results = [];
    try {
      modelRoot.rotation.y = 0;
      for (const [index, pose] of poses.entries()) {
        mixer.stopAllAction();
        const action = mixer.clipAction(clips[index]);
        action.reset().play();
        mixer.setTime(clips[index].duration * pose.fraction);
        modelRoot.updateMatrixWorld(true);
        renderer.render(scene, poseCamera());
        const image = document.createElement('canvas');
        image.width = 480;
        image.height = 480;
        const side = Math.min(canvas.width, canvas.height);
        image.getContext('2d').drawImage(canvas, (canvas.width - side) / 2,
          (canvas.height - side) / 2, side, side, 0, 0, image.width, image.height);
        results.push({ label: pose.label, image });
      }
    } finally {
      mixer.stopAllAction();
      mixer.uncacheRoot(bundles.get('chibi').scene);
      modelRoot.rotation.y = previousRotation;
      modelRoot.updateMatrixWorld(true);
    }
    const sheet = document.createElement('canvas');
    sheet.width = 1440;
    sheet.height = 1060;
    const context = sheet.getContext('2d');
    context.fillStyle = '#f5ede5';
    context.fillRect(0, 0, sheet.width, sheet.height);
    context.fillStyle = '#252525';
    context.font = 'bold 24px sans-serif';
    context.textAlign = 'center';
    poseGrid.replaceChildren();
    results.forEach(({ label, image }, index) => {
      const figure = document.createElement('figure');
      image.setAttribute('aria-label', `${label} pose of the current look`);
      image.setAttribute('role', 'img');
      figure.append(image, createElement('figcaption', '', label));
      poseGrid.append(figure);
      const x = (index % 3) * 480;
      const y = Math.floor(index / 3) * 530;
      context.drawImage(image, x, y);
      context.fillText(label, x + 240, y + 512);
    });
    poseDownload.href = sheet.toDataURL('image/png');
    poseDownload.hidden = false;
    poseStatus.textContent = 'Showing the current look in six Runner poses.';
  } catch (error) {
    poseStatus.textContent = `Could not render poses: ${error.message}`;
  } finally {
    renderPosesButton.disabled = false;
  }
}

async function loadModels() {
  const loader = new GLTFLoader();
  const models = await Promise.all(PRESETS.map(async preset => {
    const url = `${BASE_URL}wardrobe-demo/models/${preset}.glb`;
    const gltf = await loader.loadAsync(url);
    return [preset, gltf];
  }));
  bundles = new Map(models);
  const chibi = bundles.get('chibi');
  chibi.scene.updateMatrixWorld(true);
  chibi.scene.traverse(node => {
    if (node.isSkinnedMesh) {
      if (!targetSkeleton) targetSkeleton = node.skeleton;
      node.visible = false;
    } else if (node.isMesh) {
      node.visible = false;
    }
  });
  if (!targetSkeleton) throw new Error('The Chibi bundle has no skinned wardrobe meshes.');
  for (const preset of PRESETS) validateBundleRig(bundles.get(preset), presetName(preset));
  modelRoot = new THREE.Group();
  modelRoot.name = 'wardrobe-preview';
  modelRoot.add(chibi.scene);
  scene.add(modelRoot);
  frameModel();
  refreshAppearance();
  renderStylePreviews();
}

function bindInteractions() {
  renderPosesButton.addEventListener('click', renderPoseReview);
  document.querySelector('#wardrobe-form').addEventListener('click', event => {
    if (event.target.closest('.wardrobe-demo__style-card, .wardrobe-demo__swatch, #reset-color, #restore-base') && poseGrid.childElementCount) {
      poseStatus.textContent = 'The look changed. Render poses again to update the comparison.';
    }
  });
  colorTint.addEventListener('input', () => {
    if (poseGrid.childElementCount) poseStatus.textContent = 'The look changed. Render poses again to update the comparison.';
  });
  for (const button of document.querySelectorAll('[data-turn]')) {
    button.addEventListener('click', () => {
      if (modelRoot) modelRoot.rotation.y += THREE.MathUtils.degToRad(Number(button.dataset.turn));
    });
  }
  restoreBaseButton.addEventListener('click', () => {
    currentLook.styles = {};
    currentLook.colors = {};
    saveStatus.textContent = 'Restored Chibi’s starting look.';
    renderEditor();
    refreshAppearance();
  });
  saveLookButton.addEventListener('click', () => {
    try {
      localStorage.setItem('strawberry-hollow-wardrobe-demo', JSON.stringify(currentLook));
      saveStatus.textContent = 'Draft saved in this browser. The game’s saved characters were not changed.';
      updateDraftData();
    } catch {
      saveStatus.textContent = 'This browser could not save the demo draft.';
    }
  });
  document.querySelector('#wardrobe-form').addEventListener('submit', event => event.preventDefault());
}

async function main() {
  bindInteractions();
  const response = await fetch(`${BASE_URL}wardrobe-demo/catalog.json`);
  if (!response.ok) throw new Error('The game wardrobe catalog could not be loaded.');
  catalog = await response.json();
  loadSavedLook();
  initializeRenderer();
  renderEditor();
  await loadModels();
}

main().catch(error => {
  status(`Wardrobe preview unavailable: ${error.message}`);
  console.error(error);
});

window.addEventListener('pagehide', () => {
  resizeObserver?.disconnect();
  controls?.dispose();
  renderer?.dispose();
});
