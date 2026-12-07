import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { releaseBestEffort } from './cleanup-operations.js';
import { textureLinksForSlot } from './inspector-interaction-helpers.js';
import { disposeModel, loadModel } from './model-loading.js';
import { applyWoodlandMaterials, getMaterialSlots } from './woodland-materials.js';
import {
  createWireframeControl,
  inspectModel,
  materialColor,
  textureDimensions,
} from './model-facts.js';

const element = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};

function button(label, className, ariaLabel = label) {
  const control = element('button', className, label);
  control.type = 'button';
  control.setAttribute('aria-label', ariaLabel);
  return control;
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

function addFact(list, label, value) {
  if (value === null || value === undefined) return;
  const term = element('dt', '', label);
  const description = element('dd', '', value);
  list.append(term, description);
  return description;
}

function formatCount(value) {
  return value.toLocaleString();
}

function materialNames(materials) {
  const totals = new Map();
  return materials.map((material, index) => {
    const baseName = material.name?.trim() || `Material ${index + 1}`;
    const count = (totals.get(baseName) ?? 0) + 1;
    totals.set(baseName, count);
    return { material, name: count > 1 ? `${baseName} (${count})` : baseName };
  });
}

function colorValue(color) {
  return color ? color.toUpperCase() : null;
}

function addMaterialFacts(list, material) {
  addFact(list, 'Base color factor', colorValue(materialColor(material)));
  if (typeof material.roughness === 'number') addFact(list, 'Roughness', material.roughness.toFixed(2));
  if (typeof material.metalness === 'number') addFact(list, 'Metalness', material.metalness.toFixed(2));
  if (material.transparent) addFact(list, 'Transparent', 'Yes');
  if (typeof material.opacity === 'number' && material.opacity < 1) {
    addFact(list, 'Opacity', material.opacity.toFixed(2));
  }
  if (typeof material.alphaTest === 'number' && material.alphaTest > 0) {
    addFact(list, 'Alpha cutout', material.alphaTest.toFixed(2));
  }
  if (material.map) {
    const dimensions = textureDimensions(material.map);
    const size = dimensions ? `${formatCount(dimensions.width)} × ${formatCount(dimensions.height)}` : '—';
    const sizeNode = addFact(list, 'Color map size', size);
    return sizeNode;
  }
  return null;
}

function createSection(title) {
  const section = element('section', 'model-inspector__section');
  section.append(element('h2', 'model-inspector__section-title', title));
  return section;
}

function createInspector(
  inspector,
  facts,
  materialSlots,
  fileType,
  grid,
  lights,
  mixerState,
  actions,
  listenerSignal,
  selectedSlotId,
  materialHref,
  textureHref,
  onSelectSlot,
  ownedSections,
) {
  ownedSections.length = 0;
  if (!inspector) return { syncMaterialDimensions: () => {} };

  const slotsByMaterial = new Map(materialSlots.map(slot => [slot.material, slot]));
  const materials = materialNames(facts.materials).map(entry => ({
    ...entry,
    slot: slotsByMaterial.get(entry.material),
  }));
  let pendingMaterialSize;

  const materialsSection = createSection('Materials');
  const materialList = element('ul', 'model-inspector__material-list');
  const materialDetails = element('div', 'model-inspector__material-details');
  materialsSection.append(materialList, materialDetails);
  ownedSections.push(materialsSection);

  const selectedButtons = new Map();
  let selectedMaterial;
  let invalidSlot = false;
  const renderSelectedMaterial = () => {
    pendingMaterialSize = undefined;
    materialDetails.replaceChildren();
    if (invalidSlot) {
      materialDetails.append(element('p', 'model-inspector__empty', 'That material slot is unavailable.'));
      return;
    }
    if (!selectedMaterial) {
      materialDetails.append(element('p', 'model-inspector__empty', 'No material slots found.'));
      return;
    }
    const selected = materials.find(entry => entry.material === selectedMaterial);
    materialDetails.append(element('h3', 'model-inspector__material-name', selected.name));
    const inspectHref = selected.slot && typeof materialHref === 'function'
      ? materialHref(selected.slot.id)
      : undefined;
    if (typeof inspectHref === 'string' && inspectHref) {
      const inspectLink = element('a', 'model-inspector__material-link', 'Inspect material');
      inspectLink.href = inspectHref;
      materialDetails.append(inspectLink);
    }
    const factList = element('dl', 'model-inspector__facts');
    const sizeNode = addMaterialFacts(factList, selectedMaterial);
    const textureLinks = textureLinksForSlot(selected.slot, textureHref).map(({ label, href }) => {
      const link = element('a', 'model-inspector__texture-link', label);
      link.href = href;
      return link;
    });
    if (textureLinks.length) {
      const term = element('dt', '', 'Texture maps');
      const description = element('dd');
      const textureList = element('ul', 'model-inspector__texture-list');
      textureLinks.forEach(link => {
        const item = element('li');
        item.append(link);
        textureList.append(item);
      });
      description.append(textureList);
      factList.append(term, description);
    }
    materialDetails.append(factList);
    if (sizeNode && !textureDimensions(selectedMaterial.map)) {
      pendingMaterialSize = { material: selectedMaterial, node: sizeNode };
    }
  };

  for (const entry of materials) {
    const item = element('li', 'model-inspector__material-item');
    const select = button(entry.name, 'model-inspector__material-button', `Select ${entry.name}`);
    const swatch = element('span', 'model-inspector__swatch');
    const color = materialColor(entry.material);
    swatch.setAttribute('aria-hidden', 'true');
    if (color) swatch.style.backgroundColor = color;
    select.prepend(swatch);
    select.setAttribute('aria-pressed', 'false');
    select.addEventListener('click', () => {
      selectedMaterial = entry.material;
      invalidSlot = false;
      for (const [material, control] of selectedButtons) {
        control.setAttribute('aria-pressed', String(material === selectedMaterial));
      }
      renderSelectedMaterial();
      if (entry.slot && typeof onSelectSlot === 'function') onSelectSlot(entry.slot.id);
    }, { signal: listenerSignal });
    selectedButtons.set(entry.material, select);
    item.append(select);
    materialList.append(item);
  }
  const restoredMaterial = selectedSlotId
    ? materials.find(entry => entry.slot?.id === selectedSlotId)
    : materials[0];
  selectedMaterial = restoredMaterial?.material;
  invalidSlot = Boolean(selectedSlotId && !restoredMaterial);
  if (selectedMaterial) selectedButtons.get(selectedMaterial).setAttribute('aria-pressed', 'true');
  renderSelectedMaterial();

  const meshSection = createSection('Mesh details');
  const meshFacts = element('dl', 'model-inspector__facts');
  addFact(meshFacts, 'Mesh nodes', formatCount(facts.meshes));
  addFact(meshFacts, 'Vertices in unique geometries', formatCount(facts.vertices));
  addFact(meshFacts, 'Triangles across mesh instances', formatCount(facts.triangles));
  addFact(meshFacts, 'Unique materials', formatCount(facts.materials.length));
  addFact(meshFacts, 'File type', fileType.toUpperCase());
  meshSection.append(meshFacts);
  ownedSections.push(meshSection);

  const previewSection = createSection('Preview controls');
  const gridLabel = element('label', 'model-inspector__control');
  const gridInput = document.createElement('input');
  gridInput.type = 'checkbox';
  gridInput.checked = grid.visible;
  gridInput.setAttribute('aria-label', 'Show floor grid');
  gridLabel.append(gridInput, element('span', '', 'Show floor grid'));
  gridInput.addEventListener('change', () => { grid.visible = gridInput.checked; }, { signal: listenerSignal });
  previewSection.append(gridLabel);

  const lightingLabel = element('label', 'model-inspector__control');
  const lightingText = element('span', '', 'Lighting');
  const lightingValue = element('output', 'model-inspector__value', '1.00×');
  const lightingInput = document.createElement('input');
  lightingInput.type = 'range';
  lightingInput.min = '0.5';
  lightingInput.max = '1.5';
  lightingInput.step = '0.05';
  lightingInput.value = '1';
  lightingInput.setAttribute('aria-label', 'Preview lighting intensity');
  const setLighting = value => {
    const factor = THREE.MathUtils.clamp(value, 0.5, 1.5);
    lights.hemisphere.intensity = lights.originalHemisphere * factor;
    lights.key.intensity = lights.originalKey * factor;
    lightingInput.value = String(factor);
    lightingValue.textContent = `${factor.toFixed(2)}×`;
  };
  lightingInput.addEventListener('input', () => setLighting(Number(lightingInput.value)), { signal: listenerSignal });
  lightingLabel.append(lightingText, lightingValue, lightingInput);
  previewSection.append(lightingLabel);
  const resetLighting = button('Reset lighting', 'model-inspector__button');
  resetLighting.addEventListener('click', () => setLighting(1), { signal: listenerSignal });
  previewSection.append(resetLighting);

  if (mixerState.clips.length) {
    const animationLabel = element('label', 'model-inspector__control');
    const animationSelect = document.createElement('select');
    animationSelect.setAttribute('aria-label', 'Animation');
    animationSelect.add(new Option('Rest pose', ''));
    mixerState.clips.forEach((clip, index) => {
      animationSelect.add(new Option(clip.name || `Clip ${index + 1}`, String(index)));
    });
    animationSelect.addEventListener('change', () => {
      mixerState.mixer.stopAllAction();
      if (animationSelect.value !== '') {
        mixerState.mixer.clipAction(mixerState.clips[Number(animationSelect.value)]).play();
      }
    }, { signal: listenerSignal });
    animationLabel.append(element('span', '', 'Animation'), animationSelect);
    previewSection.append(animationLabel);
  }

  const keyboard = element('details', 'model-inspector__keyboard-controls');
  keyboard.append(element('summary', '', 'Keyboard orbit and pan'));
  const keyboardGroups = element('div', 'model-inspector__keyboard-groups');
  const orbitGroup = element('fieldset', 'model-inspector__keyboard-group');
  orbitGroup.append(element('legend', '', 'Orbit view'));
  const orbitRow = element('div', 'model-inspector__keyboard-row');
  const orbitButtons = [
    ['←', 'Orbit left', () => actions.orbit(-1, 0)],
    ['→', 'Orbit right', () => actions.orbit(1, 0)],
    ['↑', 'Orbit up', () => actions.orbit(0, -1)],
    ['↓', 'Orbit down', () => actions.orbit(0, 1)],
  ];
  for (const [label, name, action] of orbitButtons) {
    const control = button(label, 'model-inspector__button', name);
    control.disabled = !actions.available;
    control.addEventListener('click', action, { signal: listenerSignal });
    orbitRow.append(control);
  }
  orbitGroup.append(orbitRow);

  const panGroup = element('fieldset', 'model-inspector__keyboard-group');
  panGroup.append(element('legend', '', 'Pan view'));
  const panRow = element('div', 'model-inspector__keyboard-row');
  const panButtons = [
    ['←', 'Pan left', () => actions.pan(1, 0)],
    ['→', 'Pan right', () => actions.pan(-1, 0)],
    ['↑', 'Pan up', () => actions.pan(0, 1)],
    ['↓', 'Pan down', () => actions.pan(0, -1)],
  ];
  for (const [label, name, action] of panButtons) {
    const control = button(label, 'model-inspector__button', name);
    control.disabled = !actions.available;
    control.addEventListener('click', action, { signal: listenerSignal });
    panRow.append(control);
  }
  panGroup.append(panRow);
  keyboardGroups.append(orbitGroup, panGroup);
  keyboard.append(keyboardGroups);
  previewSection.append(keyboard);
  ownedSections.push(previewSection);

  inspector.append(...ownedSections);
  return {
    syncMaterialDimensions() {
      if (!pendingMaterialSize) return;
      if (pendingMaterialSize.material !== selectedMaterial || !pendingMaterialSize.node.isConnected) {
        pendingMaterialSize = undefined;
        return;
      }
      const dimensions = textureDimensions(pendingMaterialSize.material.map);
      if (!dimensions) return;
      pendingMaterialSize.node.textContent = `${formatCount(dimensions.width)} × ${formatCount(dimensions.height)}`;
      pendingMaterialSize = undefined;
    },
  };
}

/** @typedef {import('./viewer-types').ModelViewerOptions} ModelViewerOptions */

/**
 * Mounts the model viewer and returns its cleanup handle immediately.
 * Synchronous setup errors propagate to the caller before a handle is
 * returned. Failures during the asynchronous model load or stage setup are
 * reported in the stage status while the returned handle remains usable.
 * WebGL unavailability is rendered in the stage and still returns a handle.
 *
 * @param {HTMLElement} host
 * @param {ModelViewerOptions} options
 * @returns {() => void}
 */
export function showModel(host, options) {
  const {
    url,
    type,
    path,
    inspector,
    slot,
    materialHref,
    textureHref,
    onSelectSlot,
    onSettled,
    signal,
  } = options;
  if (!host || signal?.aborted) return () => {};
  let viewport;
  let toolbar;
  let gestureHelp;
  let renderer;
  let scene;
  let camera;
  let controls;
  let grid;
  let resize;
  let model;
  let mixer;
  let wireframeControl;
  let listenerController;
  let loadController;
  let status;
  let failureStatus;
  let disposed = false;
  let previousTime;
  let syncMaterialDimensions = () => {};
  const inspectorSections = [];
  let settled = false;
  const reportSettled = outcome => {
    if (settled) return;
    settled = true;
    try {
      onSettled?.(outcome);
    } catch {
      // A route callback must not break viewer setup or cleanup.
    }
  };
  const cleanup = () => {
    if (disposed) {
      releaseBestEffort('model viewer', [
        { operation: 'remove failure status', release: () => failureStatus?.remove() },
      ]);
      return;
    }
    disposed = true;
    syncMaterialDimensions = () => {};
    const ownedModel = model;
    model = undefined;
    const releases = [
      { operation: 'abort model load', release: () => loadController?.abort() },
      { operation: 'disconnect viewport observer', release: () => resize?.disconnect() },
      { operation: 'stop renderer animation', release: () => renderer?.setAnimationLoop(null) },
      { operation: 'dispose orbit controls', release: () => controls?.dispose() },
      { operation: 'abort viewer listeners', release: () => listenerController?.abort() },
      { operation: 'stop model animations', release: () => mixer?.stopAllAction() },
    ];
    if (ownedModel) {
      releases.push(
        { operation: 'uncache model animations', release: () => mixer?.uncacheRoot(ownedModel) },
        { operation: 'reset wireframe controls', release: () => wireframeControl?.set(false) },
        { operation: 'remove model from scene', release: () => scene?.remove(ownedModel) },
        { operation: 'dispose model resources', release: () => disposeModel(ownedModel) },
      );
    }
    releases.push(
      { operation: 'dispose viewer grid', release: () => grid?.dispose() },
      { operation: 'dispose renderer', release: () => renderer?.dispose() },
      { operation: 'release renderer context', release: () => renderer?.forceContextLoss() },
      ...inspectorSections.map(section => ({ operation: 'remove inspector section', release: () => section.remove() })),
      { operation: 'remove viewer viewport', release: () => viewport?.remove() },
      { operation: 'remove viewer toolbar', release: () => toolbar?.remove() },
      { operation: 'remove gesture help', release: () => gestureHelp?.remove() },
    );
    releaseBestEffort('model viewer', releases);
  };

  try {
    viewport = element('div', 'model-inspector__viewport');
    toolbar = element('div', 'model-inspector__stage-toolbar');
    const modeGroup = element('div', 'model-inspector__stage-group');
    const viewGroup = element('div', 'model-inspector__stage-group');
    const shaded = button('Shaded', 'model-inspector__button');
    const wireframe = button('Wireframe', 'model-inspector__button');
    shaded.setAttribute('aria-pressed', 'true');
    wireframe.setAttribute('aria-pressed', 'false');
    shaded.disabled = true;
    wireframe.disabled = true;
    status = element('span', 'model-inspector__stage-status', '');
    status.setAttribute('role', 'status');
    modeGroup.append(shaded, wireframe, status);

    const fit = button('Fit view', 'model-inspector__button');
    const zoomOut = button('−', 'model-inspector__button', 'Zoom out');
    const zoomIn = button('+', 'model-inspector__button', 'Zoom in');
    fit.disabled = true;
    zoomOut.disabled = true;
    zoomIn.disabled = true;
    viewGroup.append(fit, zoomOut, zoomIn);
    toolbar.append(modeGroup, viewGroup);

    gestureHelp = element('p', 'model-inspector__gesture-help', 'Drag to orbit · Scroll or pinch to zoom · Right-drag or two-finger drag to pan.');
    host.append(toolbar, viewport, gestureHelp);

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (error) {
      const message = 'WebGL is unavailable in this browser.';
      status.textContent = message;
      gestureHelp.hidden = true;
      reportSettled({ status: 'failure', kind: 'webgl-unavailable', error, message });
      return bindCleanupToSignal(cleanup, signal);
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.className = 'model-inspector__canvas';
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D model preview. Use the stage controls or the orbit and pan controls in the details rail.');
    renderer.domElement.tabIndex = 0;
    viewport.append(renderer.domElement);

    scene = new THREE.Scene();
    const hemisphere = new THREE.HemisphereLight(0xfff2dd, 0x819781, 2.6);
    const key = new THREE.DirectionalLight(0xffe8bd, 2.4);
    key.position.set(4, 7, 5);
    scene.add(hemisphere, key);

    camera = new THREE.PerspectiveCamera(38, 1, 0.01, 1000);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    grid = new THREE.GridHelper(6, 16, 0x81958a, 0x405750);
    scene.add(grid);

    let fitView = () => {};
    let zoom = () => {};
    let orbit = () => {};
    let pan = () => {};
    listenerController = new AbortController();
    loadController = new AbortController();
    const listen = (target, event, callback) => {
      target.addEventListener(event, callback, { signal: listenerController.signal });
    };

    listen(shaded, 'click', () => {
      if (!wireframeControl) return;
      wireframeControl.set(false);
      shaded.setAttribute('aria-pressed', 'true');
      wireframe.setAttribute('aria-pressed', 'false');
    });
    listen(wireframe, 'click', () => {
      if (!wireframeControl?.supported) return;
      wireframeControl.set(true);
      shaded.setAttribute('aria-pressed', 'false');
      wireframe.setAttribute('aria-pressed', 'true');
    });
    listen(fit, 'click', () => fitView());
    listen(zoomOut, 'click', () => zoom(1.25));
    listen(zoomIn, 'click', () => zoom(0.8));

    const resizeViewport = () => {
      const { clientWidth: width, clientHeight: height } = viewport;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    resize = new ResizeObserver(resizeViewport);
    resize.observe(viewport);
    resizeViewport();

    renderer.setAnimationLoop(time => {
      if (previousTime !== undefined) mixer?.update(Math.max(0, Math.min((time - previousTime) / 1000, 0.05)));
      previousTime = time;
      controls.update();
      syncMaterialDimensions();
      renderer.render(scene, camera);
    });

    let modelLoaded = false;
    loadModel(url, type, { signal: loadController.signal }).then(loaded => {
      if (disposed) {
        disposeModel(loaded);
        return;
      }
      modelLoaded = true;
      model = loaded;
      applyWoodlandMaterials(model, path, { signal: loadController.signal });
      const facts = inspectModel(model);
      const materialSlots = getMaterialSlots(model, path);
      wireframeControl = createWireframeControl(facts.materials);
      wireframeControl.set(false);

      const bounds = new THREE.Box3().setFromObject(model, true);
      const hasBounds = !bounds.isEmpty();
      let center = new THREE.Vector3();
      let radius = 0.001;
      if (hasBounds) {
        center = bounds.getCenter(new THREE.Vector3());
        radius = Math.max(bounds.getBoundingSphere(new THREE.Sphere()).radius, 0.001);
        camera.near = Math.max(radius / 1000, 0.00001);
        camera.far = radius * 150;
        camera.updateProjectionMatrix();
        controls.maxDistance = radius * 25;
        controls.minDistance = radius * 0.05;
        grid.scale.setScalar(radius * 0.75);
        grid.position.set(center.x, bounds.min.y - radius * 0.015, center.z);
        scene.add(model);

        fitView = () => {
          const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
          const viewAngle = Math.min(halfFov, Math.atan(Math.tan(halfFov) * camera.aspect));
          const distance = radius / Math.sin(viewAngle) * 1.12;
          controls.target.copy(center);
          camera.position.copy(center).addScaledVector(new THREE.Vector3(1, 0.58, 1.35).normalize(), distance);
          controls.update();
        };

        zoom = factor => {
          const offset = camera.position.clone().sub(controls.target);
          const distance = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
          if (!offset.lengthSq()) offset.set(0, 0, 1);
          camera.position.copy(controls.target).add(offset.normalize().multiplyScalar(distance));
          controls.update();
        };

        orbit = (horizontal, vertical) => {
          const offset = camera.position.clone().sub(controls.target);
          const spherical = new THREE.Spherical().setFromVector3(offset);
          spherical.theta += horizontal * THREE.MathUtils.degToRad(15);
          const polarLimit = 0.01;
          spherical.phi = THREE.MathUtils.clamp(
            spherical.phi + vertical * THREE.MathUtils.degToRad(12),
            Math.max(controls.minPolarAngle, polarLimit),
            Math.min(controls.maxPolarAngle, Math.PI - polarLimit),
          );
          camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
          camera.lookAt(controls.target);
          controls.update();
        };

        pan = (horizontal, vertical) => {
          camera.updateMatrixWorld();
          const distance = camera.position.distanceTo(controls.target);
          const amount = distance * 0.08;
          const translation = new THREE.Vector3()
            .addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), horizontal * amount)
            .addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), vertical * amount);
          camera.position.add(translation);
          controls.target.add(translation);
          controls.update();
        };

        fitView();
        fit.disabled = false;
        zoomOut.disabled = false;
        zoomIn.disabled = false;
      }

      shaded.disabled = facts.meshes === 0 || facts.materials.length === 0;
      wireframe.disabled = !wireframeControl.supported || facts.meshes === 0;
      if (facts.meshes === 0 || !hasBounds) {
        status.textContent = 'This file contains no renderable mesh.';
      } else status.textContent = '';

      const hasAnimations = Array.isArray(model.animations) && model.animations.length > 0;
      if (hasAnimations) mixer = new THREE.AnimationMixer(model);
      const inspectorState = createInspector(
        inspector,
        facts,
        materialSlots,
        type,
        grid,
        { hemisphere, key, originalHemisphere: hemisphere.intensity, originalKey: key.intensity },
        { mixer, clips: hasAnimations ? model.animations : [] },
        {
          available: facts.meshes > 0 && hasBounds,
          orbit: (...args) => orbit(...args),
          pan: (...args) => pan(...args),
        },
        listenerController.signal,
        slot,
        materialHref,
        textureHref,
        onSelectSlot,
        inspectorSections,
      );
      syncMaterialDimensions = inspectorState.syncMaterialDimensions;
      reportSettled({ status: 'ready' });
    }).catch(error => {
      if (!disposed && error?.name !== 'AbortError') {
        const message = `Preview failed. ${error instanceof Error ? error.message : String(error)}`;
        if (!modelLoaded) {
          status.textContent = message;
        } else {
          cleanup();
          releaseBestEffort('model viewer failure reporting', [{
            operation: 'append failure status',
            release: () => {
              failureStatus = element('p', 'model-inspector__gesture-help', message);
              failureStatus.setAttribute('role', 'status');
              host.append(failureStatus);
            },
          }]);
        }
        reportSettled({
          status: 'failure',
          kind: modelLoaded ? 'stage-setup' : 'model-load',
          error,
          message,
        });
      }
    });

    return bindCleanupToSignal(cleanup, signal);
  } catch (error) {
    cleanup();
    throw error;
  }
}
