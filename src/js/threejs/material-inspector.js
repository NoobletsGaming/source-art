import * as THREE from 'three';
import { assetURL } from '../asset-url.js';
import { releaseBestEffort } from './cleanup-operations.js';
import { bindImagePointerPan } from './inspector-interaction-helpers.js';
import { getMaterialSlots, getTextureOwners } from './woodland-materials.js';

/** @typedef {import('./material-inspector-types.js').MaterialInspectorOptions} MaterialInspectorOptions */

const element = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};

function button(label, name, className = 'material-inspector__button') {
  const control = element('button', className, label);
  control.type = 'button';
  control.setAttribute('aria-label', name);
  return control;
}

function formatDimensions(image) {
  const width = image?.naturalWidth || image?.videoWidth || image?.width;
  const height = image?.naturalHeight || image?.videoHeight || image?.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return 'Loading dimensions…';
  return `${width.toLocaleString()} × ${height.toLocaleString()} px`;
}

function sourceImage(texture) {
  const value = texture?.image ?? texture?.source?.data;
  return Array.isArray(value) ? value[0] : value;
}

function componentIndex(component) {
  if (typeof component === 'number' && component >= 0 && component <= 3) return component;
  const name = typeof component === 'string'
    ? component.toLowerCase()
    : String(component?.channel || component?.component || '').toLowerCase();
  return ({ red: 0, r: 0, green: 1, g: 1, blue: 2, b: 2, alpha: 3, a: 3 })[name] ?? -1;
}

function canvasImageSource(image, component) {
  const width = image?.naturalWidth || image?.videoWidth || image?.width;
  const height = image?.naturalHeight || image?.videoHeight || image?.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: componentIndex(component) >= 0 });
    if (!context) return '';
    const data = image.data;
    if (ArrayBuffer.isView(data) && data.length >= width * height * 4) {
      const pixels = context.createImageData(width, height);
      for (let index = 0; index < pixels.data.length; index++) pixels.data[index] = data[index];
      context.putImageData(pixels, 0, 0);
    } else {
      context.drawImage(image, 0, 0, width, height);
    }
    const channel = componentIndex(component);
    if (channel >= 0) {
      const pixels = context.getImageData(0, 0, width, height);
      for (let index = 0; index < pixels.data.length; index += 4) {
        const value = pixels.data[index + channel];
        pixels.data[index] = value;
        pixels.data[index + 1] = value;
        pixels.data[index + 2] = value;
        pixels.data[index + 3] = 255;
      }
      context.putImageData(pixels, 0, 0);
    }
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

function componentName(component) {
  const index = componentIndex(component);
  return ['Red', 'Green', 'Blue', 'Alpha'][index] || '';
}

function imageSource(map) {
  if (map?.state === 'ambiguous' || map?.state === 'missing') return '';
  if (map?.path) return assetURL(map.path);
  const image = sourceImage(map?.texture);
  if (typeof image === 'string') return image;
  if (image?.currentSrc || image?.src) return image.currentSrc || image.src;
  return canvasImageSource(image, null);
}

function channelMaps(slot) {
  return Array.isArray(slot?.maps) ? slot.maps : [];
}

function mapStateMessage(map) {
  if (!map) return 'No texture channel is selected.';
  let message = '';
  if (map.state === 'ambiguous') message = 'More than one source file matches this channel.';
  else if (map.state === 'missing') message = 'The source file for this channel is missing.';
  else if (map.state === 'source-only') message = 'Source map found. It is not bound to the live material.';
  else if (map.state === 'unverified') message = 'This map could not be matched to a verified source file.';
  else if (!map.path && !map.texture) message = 'This map is embedded and could not be previewed.';
  const component = componentName(map.component);
  return component ? `${message}${message ? ' ' : ''}Showing its ${component.toLowerCase()} channel in grayscale.` : message;
}

function displayMapLabel(map) {
  const base = map?.label || map?.channel || 'Texture map';
  const component = componentName(map?.component);
  return component ? `${base} (${component})` : base;
}

function materialLabel(material) {
  if (!material) return 'Material unavailable';
  if (material.isMeshPhysicalMaterial) return 'Physical';
  if (material.isMeshStandardMaterial) return 'Standard';
  if (material.isMeshPhongMaterial) return 'Phong';
  if (material.isMeshLambertMaterial) return 'Lambert';
  if (material.isMeshBasicMaterial) return 'Basic';
  return material.type || 'Three.js material';
}

function makePreviewMaterial(material, textureClones) {
  if (!material?.clone) return null;
  const preview = material.clone();
  for (const [key, value] of Object.entries(preview)) {
    if (!value?.isTexture) continue;
    const texture = value.clone();
    preview[key] = texture;
    textureClones.add(texture);
  }
  preview.needsUpdate = true;
  return preview;
}

function activeTextureOwners(texturePath) {
  if (!texturePath) return [];
  try {
    return getTextureOwners(texturePath) || [];
  } catch {
    return [];
  }
}

function routeHref(callback, ...args) {
  if (typeof callback !== 'function') return '';
  try {
    return callback(...args) || '';
  } catch {
    return '';
  }
}

function addRange(section, label, initial, {
  min = 0,
  max = 1,
  step = 0.01,
  format = value => value.toFixed(2),
  onInput,
  signal,
}) {
  const wrapper = element('label', 'material-inspector__setting');
  const heading = element('span', 'material-inspector__setting-name', label);
  const range = document.createElement('input');
  range.type = 'range';
  range.min = String(min);
  range.max = String(max);
  range.step = String(step);
  range.value = String(initial);
  range.dataset.initialValue = String(initial);
  range.setAttribute('aria-label', label);
  const output = element('output', 'material-inspector__value', format(initial));
  range.addEventListener('input', () => {
    const value = Number(range.value);
    output.value = format(value);
    output.textContent = format(value);
    onInput(value);
  }, { signal });
  wrapper.append(heading, range, output);
  section.append(wrapper);
  return {
    range,
    output,
    reset(value) {
      const numeric = Number(value);
      range.value = String(numeric);
      output.value = format(numeric);
      output.textContent = format(numeric);
      onInput(numeric);
    },
  };
}

function addNumber(section, label, initial, { min = -64, max = 64, step = 0.1, onInput, signal }) {
  const wrapper = element('label', 'material-inspector__setting');
  const heading = element('span', 'material-inspector__setting-name', label);
  const number = document.createElement('input');
  number.type = 'number';
  number.min = String(min);
  number.max = String(max);
  number.step = String(step);
  number.value = String(Number(initial.toFixed(2)));
  number.setAttribute('aria-label', label);
  number.addEventListener('input', () => {
    const value = Number(number.value);
    if (Number.isFinite(value)) onInput(value);
  }, { signal });
  wrapper.append(heading, number);
  section.append(wrapper);
  return {
    input: number,
    reset(value) {
      const numeric = Number(value);
      number.value = String(Number(numeric.toFixed(2)));
      onInput(numeric);
    },
  };
}

function addSection(parent, title) {
  const section = element('section', 'material-inspector__section');
  section.append(element('h3', 'material-inspector__section-title', title));
  parent.append(section);
  return section;
}

function createSurface(parent, title, mode) {
  const surface = element('section', `material-inspector__preview material-inspector__preview--${mode}`);
  surface.setAttribute('aria-label', title);
  surface.append(element('h2', 'material-inspector__preview-title', title));
  const viewport = element('div', `material-inspector__surface material-inspector__surface--${mode}`);
  parent.append(surface);
  surface.append(viewport);
  return { surface, viewport };
}

function bindCleanupToSignal(cleanup, signal) {
  if (!signal) return cleanup;
  let cleaned = false;
  const dispose = () => {
    if (cleaned) return;
    cleaned = true;
    signal.removeEventListener('abort', dispose);
    cleanup();
  };
  if (signal.aborted) dispose();
  else signal.addEventListener('abort', dispose, { once: true });
  return dispose;
}

/**
 * Mounts the Phase 3 material workspace. `model` is owned by the route caller;
 * the returned cleanup releases only this workspace's renderer and preview clones.
 *
 * @param {HTMLElement} host
 * @param {MaterialInspectorOptions} options
 * @returns {() => void}
 */
export function showMaterialInspector(host, options) {
  if (!host || options.signal?.aborted) return () => {};

  const {
    model,
    signal: lifecycleSignal,
    path,
    slot: requestedSlot = '',
    materialHref,
    modelHref,
    textureHref,
    mode,
    texturePath,
    textureOwners,
    fallbackStatus,
    sourceHref,
  } = options;
  const textureMode = mode === 'texture';
  const slots = model && path ? getMaterialSlots(model, path) : [];
  const currentSlot = slots.find(entry => entry.id === requestedSlot) || slots[0];
  const maps = channelMaps(currentSlot);
  const standaloneMap = textureMode && texturePath
    ? { channel: 'texture', label: 'Texture', path: texturePath, state: 'ready' }
    : null;
  let selectedMapIndex = maps.findIndex(map => map.path === texturePath && texturePath);
  if (!(textureMode && texturePath)) {
    if (selectedMapIndex < 0) selectedMapIndex = maps.findIndex(map => map.channel === 'albedo' || map.channel === 'base-color');
    if (selectedMapIndex < 0) selectedMapIndex = maps.findIndex(map => Boolean(map.path || map.texture));
    if (selectedMapIndex < 0 && maps.length) selectedMapIndex = 0;
  }
  let selectedMap = selectedMapIndex >= 0 ? maps[selectedMapIndex] : standaloneMap;
  const listenerController = new AbortController();
  const { signal } = listenerController;

  const root = element('section', 'material-inspector');
  root.setAttribute('aria-label', 'Material and texture inspector');
  const layout = element('div', 'material-inspector__layout');
  const stage = element('div', 'material-inspector__stage');
  const previews = element('div', 'material-inspector__previews');
  const channelNav = element('nav', 'material-inspector__channels');
  channelNav.setAttribute('aria-label', 'Material channels');
  const rail = element('aside', 'material-inspector__rail');
  rail.setAttribute('aria-label', 'Material and texture settings');
  rail.append(element('h2', 'material-inspector__rail-title', 'Material and Texture'));
  const status = element('p', 'material-inspector__status');
  status.setAttribute('role', 'status');
  const materialSurface = createSurface(previews, textureMode && !model ? 'Flat texture' : 'Material preview', 'sphere');
  const mapSurface = createSurface(previews, selectedMap?.label || 'Texture map', 'map');
  const image = element('img', 'material-inspector__map-image');
  image.alt = selectedMap ? `${selectedMap.label || selectedMap.channel} texture map` : 'No texture map selected';
  image.draggable = false;
  const mapMessage = element('span', 'material-inspector__map-message');
  mapMessage.setAttribute('role', 'status');
  mapSurface.viewport.append(image, mapMessage);
  const mapToolbar = element('div', 'material-inspector__map-toolbar');
  const mapFit = button('Fit', 'Fit map');
  const mapOneToOne = button('1:1', 'Show map at one-to-one scale');
  const mapZoomOut = button('−', 'Zoom out');
  const mapZoomIn = button('+', 'Zoom in');
  mapToolbar.append(mapFit, mapOneToOne, mapZoomOut, mapZoomIn);
  const mapPan = element('div', 'material-inspector__map-pan');
  const panControls = [
    ['←', 'Pan left', -36, 0],
    ['↑', 'Pan up', 0, -36],
    ['↓', 'Pan down', 0, 36],
    ['→', 'Pan right', 36, 0],
  ];
  for (const [label, name, dx, dy] of panControls) {
    const control = button(label, name, 'material-inspector__pan-button');
    control.addEventListener('click', () => moveMap(dx, dy), { signal });
    mapPan.append(control);
  }
  mapToolbar.append(mapPan);
  const mapReadout = element('p', 'material-inspector__map-readout');
  mapSurface.viewport.append(mapToolbar, mapReadout);

  const ownedTextures = new Set();
  let previewMaterial;
  let renderer;
  let sphereGeometry;
  let resizeObserver;
  let mapResize;
  let scene;
  let camera;
  let keyLight;
  let fillLight;
  let imageWidth = 0;
  let imageHeight = 0;
  let mapScale = 1;
  let mapOffsetX = 0;
  let mapOffsetY = 0;
  let disposed = false;
  let pointerPanCleanup;
  let sourceMapTexture = selectedMap?.texture;
  const channelButtons = new Map();
  const owners = textureMode && Array.isArray(textureOwners)
    ? [...textureOwners]
    : activeTextureOwners(textureMode ? texturePath : selectedMap?.path);

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    const releases = [
      { operation: 'remove map pan listeners', release: () => pointerPanCleanup?.() },
      { operation: 'abort inspector listeners', release: () => listenerController.abort() },
      { operation: 'disconnect map observer', release: () => mapResize?.disconnect() },
      { operation: 'disconnect preview observer', release: () => resizeObserver?.disconnect() },
      { operation: 'stop renderer animation', release: () => renderer?.setAnimationLoop(null) },
      { operation: 'dispose preview geometry', release: () => sphereGeometry?.dispose() },
      { operation: 'dispose preview material', release: () => previewMaterial?.dispose() },
      ...[...ownedTextures].map(texture => ({
        operation: 'dispose preview texture',
        release: () => texture.dispose(),
      })),
      { operation: 'dispose renderer', release: () => renderer?.dispose() },
      { operation: 'release renderer context', release: () => renderer?.forceContextLoss() },
      { operation: 'clear inspector scene', release: () => scene?.clear() },
      { operation: 'clear map image load handler', release: () => { image.onload = null; } },
      { operation: 'clear map image error handler', release: () => { image.onerror = null; } },
      { operation: 'remove map image source', release: () => image.removeAttribute('src') },
      { operation: 'remove inspector root', release: () => root.remove() },
    ];
    releaseBestEffort('material inspector', releases);
  };

  function updateMapTransform() {
    if (!imageWidth || !imageHeight) return;
    image.style.width = `${imageWidth}px`;
    image.style.height = `${imageHeight}px`;
    image.style.transform = `translate(calc(-50% + ${mapOffsetX}px), calc(-50% + ${mapOffsetY}px)) scale(${mapScale})`;
    mapReadout.textContent = `${formatDimensions(image)} · ${Math.round(mapScale * 100)}%`;
  }

  function fitMap(oneToOne = false) {
    if (!imageWidth || !imageHeight) return;
    mapOffsetX = 0;
    mapOffsetY = 0;
    if (oneToOne) mapScale = 1;
    else {
      const width = mapSurface.viewport.clientWidth || 1;
      const height = mapSurface.viewport.clientHeight || 1;
      mapScale = Math.min(width / imageWidth, height / imageHeight, 1);
    }
    updateMapTransform();
  }

  function moveMap(x, y) {
    mapOffsetX = THREE.MathUtils.clamp(mapOffsetX + x, -imageWidth, imageWidth);
    mapOffsetY = THREE.MathUtils.clamp(mapOffsetY + y, -imageHeight, imageHeight);
    updateMapTransform();
  }

  function setMap(map) {
    selectedMap = map || null;
    sourceMapTexture = selectedMap?.texture;
    const selectedAtLoad = selectedMap;
    imageWidth = 0;
    imageHeight = 0;
    mapOffsetX = 0;
    mapOffsetY = 0;
    mapScale = 1;
    image.onload = null;
    image.onerror = null;
    image.removeAttribute('src');
    image.hidden = true;
    image.alt = selectedMap ? `${displayMapLabel(selectedMap)} texture map` : 'No texture map selected';
    const message = mapStateMessage(selectedMap);
    mapMessage.textContent = message;
    mapMessage.hidden = !message;
    mapSurface.surface.querySelector('.material-inspector__preview-title').textContent = displayMapLabel(selectedMap);
    if (!selectedMap) {
      mapReadout.textContent = 'No map source available';
      updateChannelStates();
      renderMapSourceLink();
      return;
    }
    const src = imageSource(selectedMap);
    if (!src) {
      mapMessage.textContent = message || 'This embedded map is not available as a browser image.';
      mapMessage.hidden = false;
      mapReadout.textContent = mapMessage.textContent;
      updateChannelStates();
      renderMapSourceLink();
      return;
    }
    image.hidden = false;
    const finishImageLoad = () => {
      if (disposed || selectedMap !== selectedAtLoad || selectedMap?.texture !== sourceMapTexture) return;
      imageWidth = image.naturalWidth;
      imageHeight = image.naturalHeight;
      fitMap(false);
    };
    const loadImage = () => {
      if (disposed || selectedMap !== selectedAtLoad || selectedMap?.texture !== sourceMapTexture) return;
      if (componentIndex(selectedMap?.component) >= 0) {
        const channelSource = canvasImageSource(image, selectedMap.component);
        if (channelSource) {
          image.onload = finishImageLoad;
          image.src = channelSource;
          return;
        }
        mapMessage.textContent = 'The packed channel could not be isolated; showing the source image.';
        mapMessage.hidden = false;
      }
      finishImageLoad();
    };
    image.onload = loadImage;
    image.onerror = () => {
      if (disposed || selectedMap !== selectedAtLoad) return;
      image.hidden = true;
      mapMessage.textContent = 'The texture preview could not be loaded.';
      mapMessage.hidden = false;
      mapReadout.textContent = mapMessage.textContent;
    };
    image.src = src;
    if (image.complete && image.naturalWidth) loadImage();
    updateChannelStates();
    renderMapSourceLink();
  }

  function renderChannels() {
    channelNav.replaceChildren();
    channelButtons.clear();
    const channels = maps.length ? maps : (standaloneMap ? [standaloneMap] : []);
    if (!channels.length) {
      channelNav.hidden = true;
      return;
    }
    channelNav.hidden = false;
    channels.forEach((map, index) => {
      const item = element('button', 'material-inspector__channel');
      item.type = 'button';
      item.setAttribute('aria-label', `Show ${displayMapLabel(map)} channel`);
      item.setAttribute('aria-pressed', String(map === selectedMap));
      const thumbnail = element('span', 'material-inspector__thumbnail');
      thumbnail.setAttribute('aria-hidden', 'true');
      const thumbSource = imageSource(map);
      if (thumbSource) {
        const thumb = element('img', 'material-inspector__thumbnail-image');
        thumb.src = thumbSource;
        thumb.alt = '';
        thumbnail.append(thumb);
      } else {
        thumbnail.textContent = map.state === 'missing' ? 'Missing' : 'Map';
      }
      item.append(thumbnail, element('span', 'material-inspector__channel-label', displayMapLabel(map) || `Channel ${index + 1}`));
      item.addEventListener('click', () => {
        selectedMapIndex = maps.indexOf(map);
        setMap(map);
      }, { signal });
      channelButtons.set(map, item);
      channelNav.append(item);
    });
  }

  function updateChannelStates() {
    for (const [map, control] of channelButtons) {
      control.setAttribute('aria-pressed', String(map === selectedMap));
    }
  }

  let mapSourceLink;
  function renderMapSourceLink() {
    if (!mapSourceLink) return;
    mapSourceLink.replaceChildren();
    if (selectedMap?.path) {
      const isCurrentTexture = textureMode && selectedMap.path === texturePath;
      const mapHref = routeHref(textureHref, selectedMap.path, currentSlot?.id || '', path);
      if (!isCurrentTexture && mapHref) {
        const inspect = element('a', 'material-inspector__text-link', 'Inspect texture');
        inspect.href = mapHref;
        mapSourceLink.append(inspect);
      }
      const download = element('a', 'material-inspector__text-link', textureMode && !model ? 'Download source image' : 'Download source map');
      download.href = sourceHref && textureMode && !model ? sourceHref : assetURL(selectedMap.path);
      download.download = selectedMap.path.split('/').at(-1);
      mapSourceLink.append(download);
    } else if (selectedMap && currentSlot && model) {
      const href = routeHref(modelHref, currentSlot.id, path);
      if (href) {
        const openModel = element('a', 'material-inspector__text-link', 'Open owning model');
        openModel.href = href;
        mapSourceLink.append(openModel);
      }
    }
    if (selectedMap?.candidates?.length) {
      for (const candidate of selectedMap.candidates) {
        const href = routeHref(textureHref, candidate, currentSlot?.id || '', path);
        if (!href) continue;
        const choice = element('a', 'material-inspector__text-link', `Choose source: ${candidate}`);
        choice.href = href;
        mapSourceLink.append(choice);
      }
    }
  }

  function renderOwners() {
    if (!owners.length) return;
    const section = addSection(rail, 'Texture owners');
    const label = element('label', 'material-inspector__setting');
    const name = element('span', 'material-inspector__setting-name', 'Used by');
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Used by');
    for (const owner of owners) {
      const option = new Option(`${owner.name || owner.path} · ${owner.channel || 'Material'}`, `${owner.path}::${owner.slot}`);
      select.add(option);
    }
    const activeOwner = owners.find(owner => owner.slot === requestedSlot && owner.path === path);
    if (activeOwner) select.value = `${activeOwner.path}::${activeOwner.slot}`;
    select.addEventListener('change', () => {
      const [ownerPath, ownerSlot] = select.value.split('::');
      const href = routeHref(materialHref, ownerSlot, ownerPath);
      if (href) window.location.assign(href);
    }, { signal });
    label.append(name, select);
    section.append(label);
    for (const owner of owners) {
      const href = routeHref(materialHref, owner.slot, owner.path);
      if (!href) continue;
      const link = element('a', 'material-inspector__owner-link', `${owner.name || owner.path} · ${owner.channel || owner.slot}`);
      link.href = href;
      section.append(link);
    }
  }

  function initSphere() {
    if (!model || !currentSlot?.material) {
      materialSurface.viewport.append(element('p', 'material-inspector__sphere-fallback', 'Select a material owner to preview the lit surface.'));
      return;
    }
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      materialSurface.viewport.append(element('p', 'material-inspector__sphere-fallback', 'WebGL is unavailable. The flat map and source details remain available.'));
      status.textContent = '3D preview unavailable; texture inspection is still available.';
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(1, 1, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.domElement.className = 'material-inspector__sphere-canvas';
    renderer.domElement.setAttribute('aria-label', `Lit material preview for ${currentSlot.name || currentSlot.id}`);
    renderer.domElement.setAttribute('role', 'img');
    materialSurface.viewport.append(renderer.domElement);
    scene = new THREE.Scene();
    const previewBackground = getComputedStyle(host)
      .getPropertyValue('--color-preview-stage').trim() || '#24232b';
    scene.background = new THREE.Color(previewBackground);
    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 30);
    camera.position.set(0, 0, 3.4);
    fillLight = new THREE.HemisphereLight(0xfff1d9, 0x576351, 1.5);
    keyLight = new THREE.DirectionalLight(0xffe7c4, 2.7);
    keyLight.position.set(3, 4, 5);
    const frontLight = new THREE.DirectionalLight(0xffffff, 0.55);
    frontLight.position.set(-4, 1, 4);
    scene.add(fillLight, keyLight, frontLight);
    sphereGeometry = new THREE.SphereGeometry(1, 64, 48);
    previewMaterial = makePreviewMaterial(currentSlot.material, ownedTextures);
    if (!previewMaterial) {
      materialSurface.viewport.append(element('p', 'material-inspector__sphere-fallback', 'This material cannot be cloned for an isolated preview.'));
      return;
    }
    let usesApproximateAttributes = false;
    if (previewMaterial.vertexColors) {
      const vertexCount = sphereGeometry.getAttribute('position').count;
      sphereGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertexCount * 3).fill(1), 3));
      usesApproximateAttributes = true;
    }
    const baseUv = sphereGeometry.getAttribute('uv');
    for (const value of Object.values(previewMaterial)) {
      if (!value?.isTexture || !Number.isInteger(value.channel) || value.channel <= 0) continue;
      if (value.channel > 3) {
        value.channel = 0;
        usesApproximateAttributes = true;
        continue;
      }
      const attribute = `uv${value.channel}`;
      if (!sphereGeometry.getAttribute(attribute) && baseUv) {
        sphereGeometry.setAttribute(attribute, baseUv.clone());
        usesApproximateAttributes = true;
      }
    }
    const sphere = new THREE.Mesh(sphereGeometry, previewMaterial);
    scene.add(sphere);
    if (usesApproximateAttributes || previewMaterial.isShaderMaterial || previewMaterial.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) {
      const approximation = element(
        'p',
        'material-inspector__approximation',
        'Approximation: the sphere uses generated UVs and neutral vertex colors where the source model has custom attributes.',
      );
      materialSurface.surface.append(approximation);
    }
    resizeObserver = new ResizeObserver(() => {
      if (disposed || !renderer) return;
      const width = materialSurface.viewport.clientWidth;
      const height = materialSurface.viewport.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    });
    resizeObserver.observe(materialSurface.viewport);
    const resizeWidth = materialSurface.viewport.clientWidth;
    const resizeHeight = materialSurface.viewport.clientHeight;
    if (resizeWidth && resizeHeight) {
      camera.aspect = resizeWidth / resizeHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(resizeWidth, resizeHeight, false);
    }
    renderer.setAnimationLoop(() => {
      if (disposed) return;
      renderer.render(scene, camera);
    });
  }

  function addSurfaceControls() {
    if (textureMode && !currentSlot) return;
    const surface = addSection(rail, 'Surface settings');
    surface.replaceChildren(element('h3', 'material-inspector__section-title', 'Surface settings'));
    surface.append(element('p', 'material-inspector__material-name', currentSlot?.name || currentSlot?.id || 'Standalone texture'));
    if (!currentSlot?.material) {
      if (!textureMode) surface.append(element('p', 'material-inspector__empty', 'No live material is available for this view.'));
      return;
    }
    surface.append(element('p', 'material-inspector__material-type', materialLabel(currentSlot.material)));
    const color = currentSlot.material.color?.isColor ? `#${currentSlot.material.color.getHexString()}` : '';
    if (color) {
      const fact = element('p', 'material-inspector__fact', `Base color factor ${color.toUpperCase()}`);
      const swatch = element('span', 'material-inspector__swatch');
      swatch.style.backgroundColor = color;
      swatch.setAttribute('aria-hidden', 'true');
      fact.prepend(swatch);
      surface.append(fact);
    }
    if (typeof currentSlot.material.opacity === 'number' && currentSlot.material.opacity < 1) {
      surface.append(element('p', 'material-inspector__fact', `Opacity ${currentSlot.material.opacity.toFixed(2)}`));
    }
    if (currentSlot.material.transparent) surface.append(element('p', 'material-inspector__fact', 'Transparency enabled'));
    if (typeof currentSlot.material.alphaTest === 'number' && currentSlot.material.alphaTest > 0) {
      surface.append(element('p', 'material-inspector__fact', `Alpha cutout ${currentSlot.material.alphaTest.toFixed(2)}`));
    }
    const material = previewMaterial;
    if (!material) return;
    const resetters = [];
    if (typeof material.roughness === 'number') {
      const initial = material.roughness;
      resetters.push(addRange(surface, 'Roughness', initial, {
        signal,
        onInput: value => { material.roughness = value; material.needsUpdate = true; },
      }));
    }
    if (typeof material.metalness === 'number') {
      const initial = material.metalness;
      resetters.push(addRange(surface, 'Metalness', initial, {
        signal,
        onInput: value => { material.metalness = value; material.needsUpdate = true; },
      }));
    }
    if (material.normalMap && material.normalScale?.isVector2) {
      const startX = material.normalScale.x;
      const startY = material.normalScale.y;
      resetters.push(addRange(surface, 'Normal strength', 1, {
        min: 0,
        max: 2,
        step: 0.05,
        format: value => `${value.toFixed(2)}×`,
        signal,
        onInput: value => material.normalScale.set(startX * value, startY * value),
      }));
    }
    const heightProperty = material.bumpMap ? 'bumpScale' : material.displacementMap ? 'displacementScale' : '';
    if (heightProperty && typeof material[heightProperty] === 'number') {
      const initial = material[heightProperty];
      resetters.push(addRange(surface, 'Height strength', initial, {
        min: Math.min(-4, initial),
        max: Math.max(4, initial),
        step: 0.05,
        signal,
        onInput: value => { material[heightProperty] = value; material.needsUpdate = true; },
      }));
    }
    return () => resetters.forEach(control => control.reset(control.range.dataset.initialValue));
  }

  function addTilingControls() {
    if (textureMode && !currentSlot) return;
    const tiling = addSection(rail, 'Tiling');
    if (!previewMaterial) {
      tiling.append(element('p', 'material-inspector__empty', 'Tiling controls require a live material preview.'));
      return;
    }
    const textureEntries = Object.entries(previewMaterial).filter(([, value]) => value?.isTexture);
    if (!textureEntries.length) {
      tiling.append(element('p', 'material-inspector__empty', 'This material has no bound textures to tile.'));
      return;
    }
    const original = new Map(textureEntries.map(([key, texture]) => [key, {
      repeatX: texture.repeat.x,
      repeatY: texture.repeat.y,
      wrapS: texture.wrapS,
      wrapT: texture.wrapT,
    }]));
    const repeatState = textureEntries.map(([, texture]) =>
      texture.wrapS === THREE.RepeatWrapping && texture.wrapT === THREE.RepeatWrapping,
    );
    const repeatLabel = element('label', 'material-inspector__setting material-inspector__setting--check');
    const repeatText = element('span', 'material-inspector__setting-name', 'Repeat textures');
    const repeat = document.createElement('input');
    repeat.type = 'checkbox';
    repeat.checked = repeatState.every(Boolean);
    repeat.indeterminate = !repeatState.every(value => value === repeatState[0]);
    if (repeat.indeterminate) repeat.setAttribute('aria-checked', 'mixed');
    repeat.setAttribute('aria-label', 'Repeat textures');
    repeat.addEventListener('change', () => {
      repeat.indeterminate = false;
      repeat.setAttribute('aria-checked', String(repeat.checked));
      const wrap = repeat.checked ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      for (const [, texture] of textureEntries) {
        texture.wrapS = wrap;
        texture.wrapT = wrap;
        texture.needsUpdate = true;
      }
    }, { signal });
    repeatLabel.append(repeatText, repeat);
    tiling.append(repeatLabel);
    const multiplierX = addNumber(tiling, 'Tile X multiplier', 1, {
      min: 0.05,
      max: 16,
      step: 0.1,
      signal,
      onInput: value => textureEntries.forEach(([key, texture]) => {
        texture.repeat.x = original.get(key).repeatX * value;
        texture.needsUpdate = true;
      }),
    });
    const multiplierY = addNumber(tiling, 'Tile Y multiplier', 1, {
      min: 0.05,
      max: 16,
      step: 0.1,
      signal,
      onInput: value => textureEntries.forEach(([key, texture]) => {
        texture.repeat.y = original.get(key).repeatY * value;
        texture.needsUpdate = true;
      }),
    });
    return { textureEntries, original, repeat, multiplierX, multiplierY };
  }

  function addLightControls() {
    if (textureMode && !currentSlot) return;
    const section = addSection(rail, 'Preview light');
    if (!renderer || !keyLight) {
      section.append(element('p', 'material-inspector__empty', 'Preview lighting is unavailable without WebGL.'));
      return;
    }
    const initial = { intensity: keyLight.intensity, x: keyLight.position.x, y: keyLight.position.y, z: keyLight.position.z };
    const lightFactor = addRange(section, 'Preview light intensity', 1, {
      min: 0,
      max: 2,
      step: 0.05,
      format: value => `${value.toFixed(2)}×`,
      signal,
      onInput: value => { keyLight.intensity = initial.intensity * value; },
    });
    const lightX = addRange(section, 'Light direction X', initial.x / 5, {
      min: -1,
      max: 1,
      step: 0.05,
      signal,
      onInput: value => keyLight.position.set(value * 5, keyLight.position.y, keyLight.position.z),
    });
    const lightY = addRange(section, 'Light direction Y', initial.y / 5, {
      min: -1,
      max: 1,
      step: 0.05,
      signal,
      onInput: value => keyLight.position.set(keyLight.position.x, value * 5, keyLight.position.z),
    });
    return { initial, lightFactor, lightX, lightY };
  }

  const initialMap = selectedMap;
  try {
    host.replaceChildren(root);
    previews.append(materialSurface.surface, mapSurface.surface);
    stage.append(previews, channelNav);
    layout.append(stage, rail);
    root.append(layout);
    status.textContent = textureMode && !model ? 'Standalone texture preview' : '';
    rail.append(status);

    if (textureMode && !model) {
      root.classList.add('material-inspector--texture-only');
      materialSurface.surface.hidden = true;
    }
    initSphere();
    if (fallbackStatus) status.textContent = fallbackStatus;
    renderChannels();
    setMap(selectedMap);

    const slotsSection = slots.length > 1 ? addSection(rail, 'Material slot') : null;
    if (slotsSection) {
      const selectLabel = element('label', 'material-inspector__setting');
      const selectText = element('span', 'material-inspector__setting-name', 'Material slot');
      const select = document.createElement('select');
      select.setAttribute('aria-label', 'Material slot');
      for (const entry of slots) select.add(new Option(entry.name || entry.id, entry.id));
      select.value = currentSlot.id;
      select.addEventListener('change', () => {
        const href = routeHref(materialHref, select.value, path);
        if (href) window.location.assign(href);
      }, { signal });
      selectLabel.append(selectText, select);
      slotsSection.append(selectLabel);
    }
    const resetSurfaceControls = addSurfaceControls();
    const tilingState = addTilingControls();
    const lightState = addLightControls();
    renderOwners();
    const mapSourceSection = addSection(rail, 'Source');
    mapSourceLink = element('div', 'material-inspector__source-links');
    mapSourceSection.append(mapSourceLink);
    renderMapSourceLink();

    if (textureMode && currentSlot) {
      const href = routeHref(modelHref, currentSlot.id, path);
      if (href) {
        const back = element('a', 'material-inspector__text-link material-inspector__back-link', 'Back to model');
        back.href = href;
        rail.append(back);
      }
    }

    const reset = button('Reset preview', 'Reset preview', 'material-inspector__reset');
    reset.addEventListener('click', () => {
      resetSurfaceControls?.();
      if (tilingState) {
        for (const [key, texture] of tilingState.textureEntries) {
          const start = tilingState.original.get(key);
          texture.repeat.set(start.repeatX, start.repeatY);
          texture.wrapS = start.wrapS;
          texture.wrapT = start.wrapT;
          texture.needsUpdate = true;
        }
        const repeatValues = tilingState.textureEntries.map(([, texture]) =>
          texture.wrapS === THREE.RepeatWrapping && texture.wrapT === THREE.RepeatWrapping,
        );
        tilingState.repeat.checked = repeatValues.every(Boolean);
        tilingState.repeat.indeterminate = repeatValues.some(value => value !== repeatValues[0]);
        tilingState.repeat.setAttribute('aria-checked', tilingState.repeat.indeterminate ? 'mixed' : String(tilingState.repeat.checked));
        tilingState.multiplierX.reset(1);
        tilingState.multiplierY.reset(1);
      }
      if (lightState) {
        keyLight.position.set(lightState.initial.x, lightState.initial.y, lightState.initial.z);
        keyLight.intensity = lightState.initial.intensity;
        lightState.lightFactor.reset(1);
        lightState.lightX.reset(lightState.initial.x / 5);
        lightState.lightY.reset(lightState.initial.y / 5);
      }
      setMap(initialMap);
      fitMap(false);
    }, { signal });
    rail.append(reset);

    mapFit.addEventListener('click', () => fitMap(false), { signal });
    mapOneToOne.addEventListener('click', () => fitMap(true), { signal });
    mapZoomOut.addEventListener('click', () => { mapScale = Math.max(0.1, mapScale / 1.25); updateMapTransform(); }, { signal });
    mapZoomIn.addEventListener('click', () => { mapScale = Math.min(16, mapScale * 1.25); updateMapTransform(); }, { signal });
    let originalX = mapOffsetX;
    let originalY = mapOffsetY;
    pointerPanCleanup = bindImagePointerPan(image, {
      signal,
      canPan: () => Boolean(imageWidth && imageHeight),
      onStart: () => {
        originalX = mapOffsetX;
        originalY = mapOffsetY;
      },
      onMove: (deltaX, deltaY) => {
        mapOffsetX = THREE.MathUtils.clamp(originalX + deltaX, -imageWidth, imageWidth);
        mapOffsetY = THREE.MathUtils.clamp(originalY + deltaY, -imageHeight, imageHeight);
        updateMapTransform();
      },
    });
    mapResize = new ResizeObserver(() => fitMap(false));
    mapResize.observe(mapSurface.viewport);
  } catch (error) {
    cleanup();
    throw error;
  }
  return bindCleanupToSignal(cleanup, lifecycleSignal);
}
