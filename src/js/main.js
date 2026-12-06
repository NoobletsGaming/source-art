import inventory, { folderMetadata, structuredAssets } from 'virtual:asset-inventory';
import { createElement as createReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createAssetDownload } from './asset-download.js';
import { replaceAssetRouteParam, serializeAssetRouteHash } from './asset-route';
import { assetURL } from './asset-url.js';
import { Box, createIcon } from './icons.js';
import { mountTheme } from './theme.js';
import {
  audioTypes,
  createAssetIndex,
  imageTypes,
  modelTypes,
  textureTypes,
  videoTypes,
} from './domain/asset-index';
import { AssetBrowserApp } from './components/AssetBrowserApp';
import '../scss/style.scss';

const element = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};
const assetIndex = createAssetIndex(inventory, folderMetadata, structuredAssets);
const { folders, files, assetsByFile, assetsByFamily } = assetIndex;
const href = path => serializeAssetRouteHash({ path });
const scopedHref = (path, values = {}) => serializeAssetRouteHash({ path, values });

function link(name, path, className, current) {
  const anchor = element('a', className, name);
  anchor.href = href(path);
  if (path === current) anchor.setAttribute('aria-current', 'location');
  return anchor;
}

function initializeStripPreviews(strip, lifecycle) {
  if (!strip) return;
  import('./threejs/model-thumbnails.js').then(({ mountRelatedModelPreviews }) => {
    if (!lifecycle.isActive() || !strip.isConnected) return;
    const cleanup = mountRelatedModelPreviews(strip);
    if (cleanup) lifecycle.registerCleanup(cleanup);
  }).catch(() => {
    // Keep the format icon in place if the optional preview module is unavailable.
  });
}

function replaceRouteSlot(slotId) {
  const hash = replaceAssetRouteParam(location.hash, 'slot', slotId);
  history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
}

const modelFormatPriority = ['glb', 'gltf', 'fbx', 'obj'];

function preferredModelPath(paths) {
  return paths
    .filter(path => modelTypes.has(files.get(path)?.type))
    .sort((first, second) => modelFormatPriority.indexOf(files.get(first).type)
      - modelFormatPriority.indexOf(files.get(second).type))[0];
}

function assetModelEntries(asset) {
  const variants = asset.modelVariants || asset.models.map(path => ({ name: asset.name, paths: [path] }));
  return variants.map(variant => ({
    asset,
    paths: variant.paths,
    path: preferredModelPath(variant.paths),
    name: variant.name === asset.name ? asset.name : variant.name.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()),
  })).filter(variant => variant.path);
}

function inspectorStrip(file, asset, { currentPath = file.path } = {}) {
  const parent = folders.get(file.path.split('/').slice(0, -1).join('/'));
  const isModelRoute = modelTypes.has(files.get(currentPath)?.type);
  let entries = [];

  if (asset) {
    const modelFolder = asset.folder === parent?.path;
    const ownModels = assetModelEntries(asset);
    if (modelFolder || isModelRoute || ownModels.length > 1) {
      entries.push(...ownModels.filter(model => !model.paths.includes(currentPath)));
    }
    if (asset.family) {
      for (const relatedAsset of assetsByFamily.get(asset.family) || []) {
        if (relatedAsset !== asset) entries.push(...assetModelEntries(relatedAsset));
      }
    }
  } else {
    const siblings = parent?.files.filter(candidate => modelTypes.has(candidate.type)) || [];
    if (siblings.length < 2) return;
    entries = siblings.map(member => ({ asset: undefined, path: member.path, name: member.name }));
  }

  if (!entries.length) return;
  const label = asset?.folder === parent?.path ? 'Models' : 'Related models';
  const strip = element('nav', 'asset-strip');
  strip.setAttribute('aria-label', label);
  strip.append(element('h2', 'asset-strip__title', label));
  const groups = element('div', 'asset-strip__groups');
  const group = element('div', 'asset-strip__group');
  const list = element('ul', 'asset-strip__files');
  for (const model of entries) {
    const member = files.get(model.path);
    if (!member) continue;
    const item = element('li');
    const card = link('', model.path, 'asset-strip__link', currentPath);
    if (model.asset && assetsByFile.get(model.path) !== model.asset) {
      card.href += '?asset=' + encodeURIComponent(model.asset.id);
    }
    if (model.name !== member.filename) card.title = member.filename;
    const art = element('span', 'asset-strip__art');
    art.dataset.modelPreviewPath = model.path;
    art.dataset.modelPreviewType = member.type;
    art.append(createIcon(Box));
    const text = element('span', 'asset-strip__text');
    text.append(
      element('strong', 'asset-strip__name', model.name),
      element('span', 'asset-strip__format', member.type.toUpperCase()),
    );
    card.append(art, text);
    item.append(card);
    list.append(item);
  }
  if (!list.childElementCount) return;
  group.append(list);
  groups.append(group);
  strip.append(groups);
  return strip;
}

function showFile(file, asset, route, host, lifecycle) {
  const url = assetURL(file.path);
  const isModel = modelTypes.has(file.type);
  const hasHeadingDownload = isModel || file.type === 'blend';
  const source = hasHeadingDownload ? null : createAssetDownload(url, file.filename, 'Download source', 'asset-source-link');
  const layout = isModel || asset ? element('div', 'model-inspector') : null;
  let railDetails;
  let stage;
  if (layout) {
    stage = element('div', 'model-inspector__stage');
    const rail = element('aside', 'model-inspector__rail');
    rail.setAttribute('aria-label', 'Asset inspector');
    railDetails = element('div', 'model-inspector__details');
    rail.append(railDetails);
    if (source) rail.append(source);
    layout.append(stage);
    const strip = inspectorStrip(file, asset);
    if (strip) layout.append(strip);
    layout.append(rail);
    host.append(layout);
    initializeStripPreviews(strip, lifecycle);
  }
  if (isModel) {
    const loading = element('p', 'model-inspector__gesture-help', 'Loading preview…');
    loading.setAttribute('role', 'status');
    stage.append(loading);
    import('./threejs/viewer.js').then(({ showModel }) => {
      if (!lifecycle.isActive() || !stage.isConnected) return;
      loading.remove();
      const materialAsset = asset?.models.includes(file.path) ? asset : undefined;
      const materialHref = slotId => lifecycle.isActive() ? scopedHref(file.path, {
        asset: materialAsset?.id,
        view: 'material',
        slot: slotId,
      }) : location.hash;
      let selectedSlot = route.slot;
      const textureHref = path => lifecycle.isActive() ? scopedHref(path, {
        asset: materialAsset?.textures.includes(path) ? materialAsset.id : undefined,
        view: 'texture',
        owner: file.path,
        slot: selectedSlot,
      }) : location.hash;
      const cleanup = showModel(stage, url, file.type, file.path, {
        inspector: railDetails,
        slot: route.slot,
        materialHref,
        textureHref,
        signal: lifecycle.signal,
        onSelectSlot: slotId => {
          if (!lifecycle.isActive()) return;
          selectedSlot = slotId;
          replaceRouteSlot(slotId);
        },
      });
      lifecycle.registerCleanup(cleanup);
    }).catch(error => {
      if (!lifecycle.isActive() || !stage.isConnected) return;
      loading.textContent = 'Preview failed. ' + error.message;
      stage.append(loading);
    });
    return;
  }

  const preview = element('div', 'asset-preview');
  (stage || host).append(preview);
  let facts;
  if (railDetails) {
    const section = element('section', 'model-inspector__section');
    facts = element('dl', 'model-inspector__facts');
    facts.append(element('dt', '', 'Format'), element('dd', '', file.type.toUpperCase()));
    section.append(element('h2', 'model-inspector__section-title', 'File details'), facts);
    railDetails.append(section);
  }
  if (imageTypes.has(file.type)) {
    const image = element('img');
    image.alt = file.name;
    if (facts) image.addEventListener('load', () => {
      if (!lifecycle.isActive()) return;
      facts.append(element('dt', '', 'Dimensions'), element('dd', '', `${image.naturalWidth} × ${image.naturalHeight}`));
    }, { once: true });
    image.src = url;
    preview.append(image);
  } else if (audioTypes.has(file.type) || videoTypes.has(file.type)) {
    const media = element(audioTypes.has(file.type) ? 'audio' : 'video');
    media.controls = true;
    media.src = url;
    preview.append(media);
  } else {
    preview.classList.add('asset-preview--message');
    preview.textContent = file.type === 'blend'
      ? 'Open this master in Blender. To preview it here, open a GLB, glTF, FBX, or OBJ export.'
      : 'Open the source file to inspect it.';
  }
  if (!layout && source) {
    const associatedAsset = assetsByFile.get(file.path);
    if (textureTypes.has(file.type)) {
      const actions = element('div', 'asset-preview__actions');
      const inspect = element('a', 'asset-source-link', 'Inspect texture');
      inspect.href = scopedHref(file.path, {
        asset: associatedAsset?.textures.includes(file.path) ? associatedAsset.id : undefined,
        view: 'texture',
      });
      actions.append(inspect, source);
      host.append(actions);
    } else {
      host.append(source);
    }
  }
}

function showMaterialInspectorView(file, asset, route, host, lifecycle, onHeadingDownloadOwnerChange) {
  const mode = route.view;
  const inspectorHost = element('div', 'material-inspector-host');
  host.replaceChildren(inspectorHost);
  const loading = element('p', 'model-inspector__gesture-help', 'Loading material inspector…');
  loading.setAttribute('role', 'status');
  inspectorHost.append(loading);
  let selectedOwnerPath = mode === 'material' ? file.path : undefined;
  let selectedSlot = route.slot;
  const assetForModel = ownerModelPath => asset?.models.includes(ownerModelPath)
    ? asset
    : assetsByFile.get(ownerModelPath);
  const materialHref = (slotId, ownerModelPath) => {
    if (!lifecycle.isActive()) return location.hash;
    const targetPath = ownerModelPath || selectedOwnerPath || route.owner || file.path;
    const ownerAsset = assetForModel(targetPath);
    return scopedHref(targetPath, {
      asset: ownerAsset?.models.includes(targetPath) ? ownerAsset.id : undefined,
      view: 'material',
      slot: slotId,
    });
  };
  const modelHref = (slotId, ownerModelPath) => {
    if (!lifecycle.isActive()) return location.hash;
    const targetPath = ownerModelPath || selectedOwnerPath || route.owner || file.path;
    const ownerAsset = assetForModel(targetPath);
    return scopedHref(targetPath, {
      asset: ownerAsset?.models.includes(targetPath) ? ownerAsset.id : undefined,
      slot: slotId,
    });
  };
  const textureHref = path => lifecycle.isActive() ? scopedHref(path, {
    asset: asset?.textures.includes(path) ? asset.id : assetsByFile.get(path)?.textures.includes(path)
      ? assetsByFile.get(path).id
      : undefined,
    view: 'texture',
    owner: selectedOwnerPath || route.owner,
    slot: selectedSlot,
  }) : location.hash;
  void (async () => {
    let model;
    let disposeModel;
    let ownerLoadError;
    let inspectorCleanup;
    let modelStrip;
    const releaseModel = () => {
      const ownedModel = model;
      model = undefined;
      if (ownedModel) disposeModel?.(ownedModel);
    };
    const releaseInspector = () => {
      const cleanup = inspectorCleanup;
      inspectorCleanup = undefined;
      cleanup?.();
    };
    try {
      const [inspectorModule, viewer, woodlandMaterials] = await Promise.all([
        import('./threejs/material-inspector.js'),
        import('./threejs/viewer.js'),
        import('./threejs/woodland-materials.js'),
      ]);
      if (!lifecycle.isActive() || !inspectorHost.isConnected) return;
      disposeModel = viewer.disposeModel;
      let ownerFile;
      if (mode === 'material') {
        ownerFile = file;
      } else if (route.owner) {
        const owner = woodlandMaterials.getTextureOwners(file.path).find(candidate =>
          candidate.path === route.owner && (!route.slot || candidate.slot === route.slot)
        );
        ownerFile = owner && files.get(owner.path);
        if (ownerFile) selectedSlot = owner.slot;
      }
      if (ownerFile) {
        if (mode === 'texture' && lifecycle.isActive()) {
          onHeadingDownloadOwnerChange(ownerFile, assetForModel(ownerFile.path));
        }
        try {
          model = await viewer.loadModel(assetURL(ownerFile.path), ownerFile.type, { signal: lifecycle.signal });
          lifecycle.registerCleanup(releaseModel);
          if (!lifecycle.isActive()) {
            releaseModel();
            return;
          }
          woodlandMaterials.applyWoodlandMaterials(model, ownerFile.path);
          selectedOwnerPath = ownerFile.path;
        } catch (error) {
          releaseModel();
          if (!lifecycle.isActive()) return;
          if (mode === 'material') throw error;
          ownerLoadError = error;
          selectedOwnerPath = undefined;
          selectedSlot = undefined;
        }
      }
      if (!lifecycle.isActive() || !inspectorHost.isConnected) {
        releaseModel();
        return;
      }
      inspectorCleanup = inspectorModule.showMaterialInspector(inspectorHost, {
        model,
        path: selectedOwnerPath,
        slot: selectedSlot,
        materialHref,
        modelHref,
        textureHref,
        mode,
        texturePath: mode === 'texture' ? file.path : undefined,
        sourceHref: assetURL(file.path),
        signal: lifecycle.signal,
      });
      lifecycle.registerCleanup(releaseInspector);
      const stripPath = selectedOwnerPath || file.path;
      const stripAsset = modelTypes.has(files.get(stripPath)?.type) ? assetForModel(stripPath) : asset;
      modelStrip = stripAsset ? inspectorStrip(file, stripAsset, { currentPath: stripPath }) : undefined;
      if (modelStrip) inspectorHost.append(modelStrip);
      initializeStripPreviews(modelStrip, lifecycle);
      if (ownerLoadError) {
        const status = inspectorHost.querySelector('.material-inspector__status');
        if (status) status.textContent = 'Owner model preview failed; showing the texture by itself.';
      }
    } catch (error) {
      modelStrip?.remove();
      releaseInspector();
      releaseModel();
      if (!lifecycle.isActive() || !inspectorHost.isConnected) return;
      const message = mode === 'material'
        ? `Material preview failed. ${error.message}`
        : `Texture inspector failed. ${error.message}`;
      const preview = element('div', 'asset-preview asset-preview--message', message);
      const actions = element('div', 'asset-preview__actions');
      if (mode === 'texture') {
        actions.append(createAssetDownload(
          assetURL(file.path), file.filename, 'Download source map', 'asset-source-link',
        ));
      }
      const targetPath = selectedOwnerPath || route.owner || (mode === 'material' ? file.path : undefined);
      if (targetPath) {
        const back = element('a', 'asset-source-link', 'Back to model');
        back.href = modelHref(selectedSlot, targetPath);
        actions.append(back);
      }
      inspectorHost.replaceChildren(preview, actions);
      const stripPath = targetPath || file.path;
      const stripAsset = modelTypes.has(files.get(stripPath)?.type) ? assetForModel(stripPath) : asset;
      const modelStrip = stripAsset ? inspectorStrip(file, stripAsset, { currentPath: stripPath }) : undefined;
      if (modelStrip) inspectorHost.append(modelStrip);
      initializeStripPreviews(modelStrip, lifecycle);
    }
  })();
}

function mountLegacyDetail(host, props, lifecycle) {
  if (!lifecycle.isActive()) return;
  const { file, asset, route, onHeadingDownloadOwnerChange } = props;
  if ((route.view === 'material' && modelTypes.has(file.type))
      || (route.view === 'texture' && textureTypes.has(file.type))) {
    showMaterialInspectorView(file, asset, route, host, lifecycle, onHeadingDownloadOwnerChange);
  } else {
    showFile(file, asset, route, host, lifecycle);
  }
}

const root = createRoot(document.querySelector('#app'));
flushSync(() => root.render(createReactElement(AssetBrowserApp, { assetIndex, mountLegacyDetail, assetURL })));
const themeToggle = document.querySelector('[data-theme-toggle]');
if (themeToggle) mountTheme(themeToggle);

