import inventory, { folderMetadata, structuredAssets } from 'virtual:asset-inventory';
import { createElement as createReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createAssetDownload } from './asset-download.js';
import { parseAssetRouteHash, replaceAssetRouteParam, serializeAssetRouteHash } from './asset-route';
import { assetURL } from './asset-url.js';
import { formatAudioDuration } from './audio-duration.js';
import {
  Box,
  createIcon,
  ChevronRight,
  Download,
  EighthNote,
  FileText,
  Image,
  Maximize2,
  Pause,
  Play,
  X,
} from './icons.js';
import { mountTheme } from './theme.js';
import { resolveWardrobePath } from './wardrobe-paths.js';
import { createTag, createTagFilter } from './tags.js';
import { FolderControls } from './components/FolderControls';
import { FolderListings } from './components/listings/FolderListings';
import { audioTypes, imageTypes } from './components/listings/folder-listing-models';
import { AssetBrowserShell } from './components/navigation/AssetBrowserShell';
import { publishNavigationSnapshot } from './components/navigation/navigation-store';
import { ViewerLifecycleHost } from './components/viewer/ViewerLifecycleHost';
import '../scss/style.scss';

const shellRoot = createRoot(document.querySelector('#app'));
flushSync(() => shellRoot.render(createReactElement(AssetBrowserShell)));

mountTheme(document.querySelector('[data-theme-toggle]'));

const element = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};
const title = document.querySelector('#title');
const headingDownloads = document.querySelector('[data-heading-downloads]');
const details = document.querySelector('#details');
const viewerOutlet = document.querySelector('[data-viewer-root]');
const viewerRoot = createRoot(viewerOutlet);
const listingOutlet = document.querySelector('[data-listing-root]');
const listingRoot = createRoot(listingOutlet);
const tagFilterHost = document.querySelector('[data-tag-filter-host]');
const folderControls = document.querySelector('[data-folder-controls]');
const folderControlsRoot = createRoot(document.querySelector('[data-folder-controls-react]'));
const filterStatus = document.querySelector('[data-filter-status]');
let folderView = 'grid';
let folderFilterValue = '';
let currentFolder;
let selectedTags = new Set();
let listingRenderKey = 0;
let activeViewerRouteController;
const folders = new Map();
const files = new Map();
const makeFolder = (path, name) => ({ path, name, folders: [], files: [] });
const root = makeFolder('', 'Source art');
folders.set('', root);
const extension = path => path.split('.').at(-1).toLowerCase();
const modelTypes = new Set(['glb', 'gltf', 'fbx', 'obj']);
const textureTypes = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif']);
const videoTypes = new Set(['mp4', 'webm']);
const href = path => serializeAssetRouteHash({ path });
const scopedHref = (path, values = {}) => serializeAssetRouteHash({ path, values });
const order = (first, second) => first.name.localeCompare(second.name, undefined, { numeric: true });

for (const record of inventory) {
  const parts = record.path.split('/');
  const filename = parts.pop();
  let parent = root;
  for (const name of parts) {
    const path = parent.path ? parent.path + '/' + name : name;
    if (!folders.has(path)) {
      const folder = makeFolder(path, name);
      folders.set(path, folder);
      parent.folders.push(folder);
    }
    parent = folders.get(path);
  }
  const file = { ...record, filename, name: record.name || filename, type: extension(filename) };
  parent.files.push(file);
  files.set(record.path, file);
}
for (const folder of folders.values()) {
  const parentPath = folder.path.split('/').slice(0, -1).join('/');
  const parentEntry = folderMetadata[parentPath]?.entries?.[folder.path.split('/').at(-1)];
  const metadata = { ...parentEntry, ...folderMetadata[folder.path] };
  if (metadata.title) folder.name = metadata.title;
  folder.metadata = metadata;
  for (const file of folder.files) {
    const entry = folderMetadata[folder.path]?.entries?.[file.filename];
    if (entry?.title) file.name = entry.title;
    if (entry?.description) file.description = entry.description;
    if (entry?.tags) file.tags = entry.tags;
  }
}
for (const folder of folders.values()) {
  folder.folders = folder.folders.filter(child => !child.metadata?.hidden);
  folder.folders.sort(order);
  folder.files.sort(order);
}

const assetsById = new Map(structuredAssets.map(asset => [asset.id, asset]));
const assetsByFile = new Map();
const assetsByFamily = new Map();
for (const asset of structuredAssets) {
  if (asset.family) {
    if (!assetsByFamily.has(asset.family)) assetsByFamily.set(asset.family, []);
    assetsByFamily.get(asset.family).push(asset);
  }
  for (const path of new Set([...asset.models, ...asset.textures])) {
    assetsByFile.set(path, assetsByFile.has(path) ? null : asset);
  }
}
const assetsByFolder = new Map(structuredAssets.filter(asset => folders.has(asset.folder)).map(asset => [asset.folder, asset]));

function link(name, path, className, current) {
  const anchor = element('a', className, name);
  anchor.href = href(path);
  if (path === current) anchor.setAttribute('aria-current', 'location');
  return anchor;
}

function renderFolderControls() {
  folderControlsRoot.render(createReactElement(FolderControls, {
    view: folderView,
    filter: folderFilterValue,
    onViewChange: view => {
      folderView = view;
      renderFolderControls();
      renderFolderContents();
    },
    onFilterChange: value => {
      folderFilterValue = value;
      renderFolderControls();
      renderFolderContents();
    },
  }));
}

const moodTags = new Set(['Curious', 'Effort', 'Excited', 'Playful']);
const soundTagKind = tag => moodTags.has(tag) ? 'mood' : 'category';

let activeAudio;
const waveformCache = new Map();

function loadWaveform(url) {
  if (!waveformCache.has(url)) {
    const promise = fetch(url)
      .then(response => {
        if (!response.ok) throw new Error('Unable to load audio');
        return response.arrayBuffer();
      })
      .then(async data => {
        const context = new AudioContext();
        try {
          const buffer = await context.decodeAudioData(data);
          const peaks = new Float32Array(200);
          for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
            const samples = buffer.getChannelData(channel);
            for (let i = 0; i < peaks.length; i += 1) {
              const start = Math.floor(i * samples.length / peaks.length);
              const end = Math.floor((i + 1) * samples.length / peaks.length);
              for (let j = start; j < end; j += 1) {
                peaks[i] = Math.max(peaks[i], Math.abs(samples[j]));
              }
            }
          }
          return peaks;
        } finally {
          await context.close();
        }
      })
      .catch(error => {
        waveformCache.delete(url);
        throw error;
      });
    waveformCache.set(url, promise);
  }
  return waveformCache.get(url);
}

function audioPlayer(file, display = 'row') {
  const isCard = display === 'card';
  const isSoundEffect = file.path.startsWith('audio/sfx/');
  const classPrefix = isCard ? 'audio-card' : 'file-row';
  const rowClass = isCard
    ? `audio-card${isSoundEffect ? ' audio-card--sfx' : ''}`
    : `file-row file-row--audio${isSoundEffect ? ' file-row--sfx' : ''}`;
  const row = element(isCard ? 'article' : 'div', rowClass);
  const audio = new Audio(assetURL(file.path));
  audio.preload = 'metadata';
  const button = element('button', `${classPrefix}__play`);
  button.type = 'button';
  const updateButton = () => {
    const playing = !audio.paused && !audio.ended;
    button.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} ${file.name}`);
    if (isCard) {
      button.replaceChildren(...(playing
        ? [createIcon(Pause, 'audio-card__pause-icon')]
        : [createIcon(EighthNote, 'audio-card__note'), createIcon(Play, 'audio-card__play-icon')]));
    } else {
      button.replaceChildren(createIcon(playing ? Pause : EighthNote, 'file-row__note'), createIcon(playing ? Pause : Play, 'file-row__play-icon'));
    }
    row.classList.toggle(isCard ? 'audio-card--playing' : 'file-row--playing', playing);
  };
  const startPlayback = () => {
    if (activeAudio && activeAudio !== audio) activeAudio.pause();
    activeAudio = audio;
    if (audio.paused) audio.play().catch(() => updateButton());
  };
  button.addEventListener('click', () => {
    if (!audio.paused) audio.pause();
    else {
      if (audio.ended) audio.currentTime = 0;
      startPlayback();
    }
  });
  const text = element('span', `${classPrefix}__text`);
  const heading = element('span', isCard ? 'audio-card__heading' : 'file-row__heading');
  heading.append(element(isCard ? 'h2' : 'strong', `${classPrefix}__name`, file.name));
  for (const tag of file.tags || []) {
    heading.append(createTag(tag, file.path.startsWith('audio/sfx/') ? soundTagKind(tag) : undefined));
  }
  text.append(heading);
  if (file.name !== file.filename) text.append(element('small', `${classPrefix}__filename`, file.filename));
  const duration = element('time', `${classPrefix}__duration`);
  const download = element('a', `${classPrefix}__download`);
  download.href = assetURL(file.path);
  download.download = file.filename;
  download.setAttribute('aria-label', `Download ${file.name}`);
  download.title = `Download ${file.filename}`;
  download.append(createIcon(Download));
  const timeline = element('span', `${classPrefix}__timeline`);
  const waveform = element('canvas', `${classPrefix}__waveform`);
  waveform.width = 400;
  waveform.height = isCard ? 64 : 28;
  waveform.setAttribute('aria-hidden', 'true');
  let waveformLoaded = false;
  let waveformPeaks;
  const drawWaveform = () => {
    if (!waveformPeaks) return;
    const context = waveform.getContext('2d');
    if (!context) return;
    const progress = Number.isFinite(audio.duration) && audio.duration > 0
      ? Math.min(1, Math.max(0, audio.currentTime / audio.duration)) : 0;
    const loudestPeak = Math.max(...waveformPeaks);
    context.clearRect(0, 0, waveform.width, waveform.height);
    context.fillStyle = getComputedStyle(waveform).color;
    waveformPeaks.forEach((peak, index) => {
      const relativePeak = loudestPeak > 0 ? peak / loudestPeak : 0;
      const height = Math.max(1, Math.sqrt(relativePeak) * waveform.height);
      context.globalAlpha = index / waveformPeaks.length < progress ? 1 : 0.25;
      context.fillRect(index * 2, (waveform.height - height) / 2, 1, height);
    });
    context.globalAlpha = 1;
  };
  const showWaveform = () => {
    if (waveformLoaded) return;
    waveformLoaded = true;
    loadWaveform(assetURL(file.path)).then(peaks => {
      waveformPeaks = peaks;
      drawWaveform();
    }).catch(() => { waveformLoaded = false; });
  };
  if (isCard) showWaveform();
  else {
    row.addEventListener('pointerenter', showWaveform);
    row.addEventListener('focusin', showWaveform);
    row.addEventListener('pointerdown', showWaveform);
  }
  const seek = element('input', `${classPrefix}__seek`);
  seek.type = 'range';
  seek.min = '0';
  seek.max = '0';
  seek.step = 'any';
  seek.value = '0';
  seek.disabled = true;
  seek.setAttribute('aria-label', `Seek within ${file.name}`);
  audio.addEventListener('loadedmetadata', () => {
    if (!Number.isFinite(audio.duration)) return;
    const milliseconds = Math.round(audio.duration * 1000);
    duration.textContent = formatAudioDuration(milliseconds);
    duration.dateTime = `PT${milliseconds / 1000}S`;
    seek.max = String(audio.duration);
    seek.disabled = audio.duration <= 0;
  });
  const updateProgress = () => {
    seek.value = String(audio.currentTime);
    drawWaveform();
  };
  let progressFrame;
  const animateProgress = () => {
    updateProgress();
    if (!audio.paused && !audio.ended) progressFrame = requestAnimationFrame(animateProgress);
  };
  audio.addEventListener('play', () => {
    cancelAnimationFrame(progressFrame);
    animateProgress();
  });
  for (const event of ['pause', 'ended']) {
    audio.addEventListener(event, () => {
      cancelAnimationFrame(progressFrame);
      updateProgress();
    });
  }
  audio.addEventListener('timeupdate', updateProgress);
  seek.addEventListener('pointerdown', () => audio.pause());
  seek.addEventListener('input', () => {
    audio.currentTime = Number(seek.value);
    drawWaveform();
  });
  seek.addEventListener('change', startPlayback);
  seek.addEventListener('pointerup', startPlayback);
  for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, updateButton);
  updateButton();
  timeline.append(waveform, seek);
  if (isCard) {
    const top = element('div', 'audio-card__top');
    top.append(button, text);
    const footer = element('div', 'audio-card__footer');
    footer.append(duration, download);
    row.append(top, timeline, footer);
  } else {
    row.append(button, text, duration, download, timeline);
  }
  return row;
}

function renderFolderContents() {
  activeAudio?.pause();
  activeAudio = undefined;
  viewerOutlet.hidden = true;
  listingOutlet.hidden = false;
  listingRoot.render(createReactElement(FolderListings, {
    key: ++listingRenderKey,
    folder: currentFolder,
    view: folderView,
    filter: folderFilterValue,
    selectedTags,
    href,
    assetURL,
    onVisibleCountChange,
    renderAudioPlayer: audioPlayer,
  }));
}

function onVisibleCountChange(count, hasFilter) {
  filterStatus.textContent = hasFilter
    ? `${count} ${count === 1 ? 'result' : 'results'} in this folder`
    : '';
}

function showFolder(folder, host, lifecycle) {
  currentFolder = folder;
  folderControls.hidden = false;
  folderFilterValue = '';
  renderFolderControls();
  selectedTags = new Set();
  tagFilter.setOptions(folder.files.flatMap(file => [...new Set(file.tags || [])]), {
    getKind: folder.path === 'audio/sfx' ? soundTagKind : undefined,
  });
  const count = folder.folders.length;
  title.replaceChildren();
  if (folder.metadata?.heading_image) {
    const illustration = element('img', 'asset-title__illustration');
    illustration.src = assetURL(folder.metadata.heading_image);
    illustration.alt = '';
    title.append(illustration);
  }
  title.append(document.createTextNode(folder.name));
  details.textContent = count + ' ' + (count === 1 ? 'folder' : 'folders') + ' · ' + folder.files.length + ' files';
  if (folder.path === 'characters/wardrobe') {
    const demoLink = element('a', 'asset-source-link', 'Open the interactive 3D wardrobe demo');
    demoLink.href = import.meta.env.BASE_URL + 'wardrobe-demo.html';
    details.append(document.createTextNode(' · '), demoLink);
  }
  if (folder.path.startsWith('concepts/') && folder.files.some(file => imageTypes.has(file.type))) {
    folderControls.hidden = true;
    showConceptGallery(folder, undefined, host, lifecycle);
  } else {
    renderFolderContents();
  }
}

const tagFilter = createTagFilter({ onChange: tags => {
  selectedTags = tags;
  renderFolderContents();
} });
tagFilterHost.append(tagFilter.element);

function showConceptGallery(folder, initialFile, host, lifecycle) {
  const images = folder.files.filter(file => imageTypes.has(file.type));
  let selected = Math.max(0, images.indexOf(initialFile));
  const gallery = element('section', 'concept-gallery');
  gallery.setAttribute('aria-label', `${folder.name} image collection`);
  const stage = element('div', 'concept-gallery__stage');
  const image = element('img', 'concept-gallery__image');
  const caption = element('div', 'concept-gallery__caption');
  const captionCopy = element('span', 'concept-gallery__caption-copy');
  captionCopy.setAttribute('aria-live', 'polite');
  const captionTitle = element('strong', 'concept-gallery__caption-title');
  const captionDescription = element('span', 'concept-gallery__caption-description');
  captionCopy.append(captionTitle, captionDescription);
  caption.append(captionCopy);
  const controls = element('div', 'concept-gallery__controls');
  const download = element('a', 'concept-gallery__control');
  download.setAttribute('aria-label', 'Download source');
  download.setAttribute('title', 'Download source');
  download.append(createIcon(Download));
  const fullscreen = element('button', 'concept-gallery__control');
  fullscreen.type = 'button';
  fullscreen.setAttribute('aria-label', 'Enter fullscreen');
  fullscreen.setAttribute('title', 'Enter fullscreen');
  fullscreen.append(createIcon(Maximize2));
  caption.append(download);
  controls.append(fullscreen);
  const previous = element('button', 'concept-gallery__arrow concept-gallery__arrow--previous');
  const next = element('button', 'concept-gallery__arrow');
  previous.type = next.type = 'button';
  previous.setAttribute('aria-label', 'Previous image');
  next.setAttribute('aria-label', 'Next image');
  previous.append(createIcon(ChevronRight));
  next.append(createIcon(ChevronRight));
  stage.append(previous, image, next, caption, controls);
  const stripFrame = element('div', 'concept-gallery__strip-frame');
  const strip = element('div', 'concept-gallery__strip');
  stripFrame.append(strip);
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Choose an image');
  const thumbnails = images.map((file, index) => {
    const button = element('button', 'concept-gallery__thumbnail');
    button.type = 'button';
    const preview = element('img', 'concept-gallery__thumbnail-image');
    preview.src = assetURL(file.path);
    preview.alt = '';
    preview.loading = 'lazy';
    button.setAttribute('aria-label', `Show ${file.name}`);
    button.append(preview, element('span', 'concept-gallery__thumbnail-title', file.filename));
    button.addEventListener('click', () => select(index));
    strip.append(button);
    return button;
  });
  const updateStripShadows = () => {
    const horizontal = getComputedStyle(strip).flexDirection === 'row';
    const position = horizontal ? strip.scrollLeft : strip.scrollTop;
    const remaining = horizontal
      ? strip.scrollWidth - strip.clientWidth - position
      : strip.scrollHeight - strip.clientHeight - position;
    stripFrame.classList.toggle('has-scroll-start', position > 1);
    stripFrame.classList.toggle('has-scroll-end', remaining > 1);
  };
  strip.addEventListener('scroll', updateStripShadows, { passive: true });
  const stripObserver = new ResizeObserver(updateStripShadows);
  stripObserver.observe(strip);
  thumbnails.forEach(thumbnail => stripObserver.observe(thumbnail));
  function select(index) {
    selected = (index + images.length) % images.length;
    showControls();
    const file = images[selected];
    image.src = assetURL(file.path);
    image.alt = file.name;
    captionTitle.textContent = file.name;
    captionDescription.textContent = file.description || '';
    captionDescription.hidden = !file.description;
    download.href = assetURL(file.path);
    download.download = file.filename;
    if (initialFile) {
      title.textContent = file.name;
      details.textContent = [file.type.toUpperCase(), file.id, file.name !== file.filename ? file.filename : ''].filter(Boolean).join(' · ');
    }
    thumbnails.forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)));
    const thumbnail = thumbnails[selected];
    const stripRect = strip.getBoundingClientRect();
    const thumbnailRect = thumbnail.getBoundingClientRect();
    if (strip.scrollHeight > strip.clientHeight) {
      if (thumbnailRect.top < stripRect.top) strip.scrollTop += thumbnailRect.top - stripRect.top;
      else if (thumbnailRect.bottom > stripRect.bottom) strip.scrollTop += thumbnailRect.bottom - stripRect.bottom;
    } else if (thumbnailRect.left < stripRect.left) {
      strip.scrollLeft += thumbnailRect.left - stripRect.left;
    } else if (thumbnailRect.right > stripRect.right) {
      strip.scrollLeft += thumbnailRect.right - stripRect.right;
    }
  }
  previous.addEventListener('click', () => select(selected - 1));
  next.addEventListener('click', () => select(selected + 1));
  const onKeydown = event => {
    if (event.key === 'Escape' && document.fullscreenElement === stage) {
      event.preventDefault();
      document.exitFullscreen().catch(() => {});
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, textarea, select, [contenteditable="true"], dialog[open]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      select(selected + (event.key === 'ArrowRight' ? 1 : -1));
    }
  };
  let idleTimer;
  const showControls = () => {
    stage.classList.remove('is-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => stage.classList.add('is-idle'), 2500);
  };
  const onFullscreenChange = () => {
    const active = document.fullscreenElement === stage;
    fullscreen.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
    fullscreen.title = active ? 'Exit fullscreen' : 'Enter fullscreen';
    fullscreen.replaceChildren(createIcon(active ? X : Maximize2));
    showControls();
  };
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch (error) {
      console.warn('Unable to change fullscreen mode', error);
    }
  });
  window.addEventListener('pointermove', showControls);
  window.addEventListener('keydown', onKeydown);
  document.addEventListener('fullscreenchange', onFullscreenChange);
  showControls();
  lifecycle.registerCleanup(() => {
    clearTimeout(idleTimer);
    stripObserver.disconnect();
    window.removeEventListener('pointermove', showControls);
    window.removeEventListener('keydown', onKeydown);
    document.removeEventListener('fullscreenchange', onFullscreenChange);
    if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
  });
  previous.hidden = next.hidden = images.length < 2;
  gallery.append(stage, stripFrame);
  host.append(gallery);
  const otherFiles = folder.files.filter(file => !imageTypes.has(file.type));
  if (otherFiles.length || folder.folders.length) {
    listingOutlet.hidden = false;
    listingRoot.render(createReactElement(FolderListings, {
      key: ++listingRenderKey,
      folder: { ...folder, files: otherFiles },
      view: 'list',
      filter: '',
      selectedTags: new Set(),
      href,
      assetURL,
      onVisibleCountChange,
      renderAudioPlayer: audioPlayer,
    }));
  }
  select(selected);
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

function assetGroups(asset) {
  return [
    ['Models', Box, asset.models],
    ['Textures', Image, asset.textures],
    ['Source', FileText, asset.sources],
  ];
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

let headingDownloadId = 0;

function headingDownload(file) {
  const format = file.type.toUpperCase();
  const label = file.type === 'blend' ? 'Download Blender source file' : `Download ${format} model`;
  const item = element('span', 'content-heading__download');
  const link = createAssetDownload(assetURL(file.path), file.filename, label, 'asset-source-link', { iconOnly: true });
  const tooltip = element('span', 'content-heading__download-tooltip');
  tooltip.setAttribute('role', 'tooltip');
  const description = element('span', 'content-heading__download-filename', file.filename);
  description.id = `heading-download-filename-${++headingDownloadId}`;
  link.setAttribute('aria-describedby', description.id);
  tooltip.append(element('strong', '', label), description);
  item.append(link, tooltip);
  item.addEventListener('pointerleave', () => item.removeAttribute('data-tooltip-dismissed'));
  link.addEventListener('blur', () => item.removeAttribute('data-tooltip-dismissed'));
  return item;
}

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  headingDownloads.querySelectorAll('.content-heading__download:is(:hover, :focus-within)').forEach(item => {
    item.setAttribute('data-tooltip-dismissed', '');
  });
});

function showHeadingDownloads(file, asset) {
  const selectedVariant = asset?.modelVariants?.find(variant => variant.paths.includes(file.path));
  const assetModelPaths = selectedVariant?.paths || asset?.models || [];
  const modelPaths = [...new Set([...assetModelPaths, ...(modelTypes.has(file.type) ? [file.path] : [])])];
  const sourcePaths = [...new Set([...(asset?.sources || []).filter(path => files.get(path)?.type === 'blend'), ...(file.type === 'blend' ? [file.path] : [])])];
  const sortModels = paths => paths.sort((first, second) => modelFormatPriority.indexOf(files.get(first)?.type)
    - modelFormatPriority.indexOf(files.get(second)?.type));
  const downloadPaths = [...sortModels(modelPaths), ...sourcePaths.filter(path => !modelPaths.includes(path))];
  if (!downloadPaths.length) return;
  headingDownloads.append(element('span', 'content-heading__download-label', 'Download:'));
  for (const path of downloadPaths) {
    const member = files.get(path);
    if (member) headingDownloads.append(headingDownload(member));
  }
  headingDownloads.hidden = false;
}

function showFile(file, asset, route, host, lifecycle) {
  currentFolder = undefined;
  folderControls.hidden = true;
  filterStatus.textContent = '';
  title.textContent = asset?.name || file.name;
  details.textContent = [
    file.type.toUpperCase(),
    asset?.id || file.id,
    title.textContent !== file.filename ? file.filename : '',
  ].filter(Boolean).join(' · ');
  const parent = folders.get(file.path.split('/').slice(0, -1).join('/'));
  if (parent?.path.startsWith('concepts/') && imageTypes.has(file.type)) {
    showConceptGallery(parent, file, host, lifecycle);
    return;
  }
  const url = assetURL(file.path);
  const isModel = modelTypes.has(file.type);
  const hasHeadingDownload = isModel || file.type === 'blend';
  if (hasHeadingDownload) showHeadingDownloads(file, asset);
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

function showMaterialInspectorView(file, asset, route, host, lifecycle) {
  currentFolder = undefined;
  folderControls.hidden = true;
  filterStatus.textContent = '';
  const mode = route.view;
  if (mode === 'material') showHeadingDownloads(file, asset);
  title.textContent = file.name;
  details.textContent = mode === 'material'
    ? [asset?.name, file.type.toUpperCase(), file.filename].filter(Boolean).join(' · ')
    : ['Texture', asset?.name, file.filename].filter(Boolean).join(' · ');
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
        if (mode === 'texture' && lifecycle.isActive()) showHeadingDownloads(ownerFile, assetForModel(ownerFile.path));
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

function currentRoute() {
  const parsed = parseAssetRouteHash(location.hash, resolveWardrobePath);
  const { path } = parsed;
  if (!folders.has(path) && !files.has(path)) return { path: '' };
  if (!parsed.hasQuery) return { path };

  const requestedAsset = assetsById.get(parsed.assetId);
  const asset = requestedAsset && assetGroups(requestedAsset).some(([, , paths]) => paths.includes(path))
    ? requestedAsset
    : undefined;
  const file = files.get(path);
  const view = parsed.view === 'texture' && textureTypes.has(file?.type)
    ? 'texture'
    : parsed.view === 'material' && modelTypes.has(file?.type)
      ? 'material'
      : undefined;
  const owner = modelTypes.has(files.get(parsed.owner)?.type) ? parsed.owner : undefined;
  return { path, asset, view, owner, slot: parsed.slot };
}

function render() {
  const restoreStripFocus = document.activeElement.matches('.asset-strip__link');
  activeViewerRouteController?.abort();
  const routeController = new AbortController();
  activeViewerRouteController = routeController;
  activeAudio?.pause();
  activeAudio = undefined;
  listingRoot.render(null);
  listingOutlet.hidden = true;
  viewerOutlet.hidden = false;
  headingDownloads.replaceChildren();
  headingDownloads.hidden = true;
  const route = currentRoute();
  const { path: current, asset: scopedAsset } = route;
  const activeFolderPath = files.has(current)
    ? current.split('/').slice(0, -1).join('/')
    : current;
  publishNavigationSnapshot({ root, folders, files, assetsByFolder, currentPath: current, activeFolderPath });
  const folderAsset = assetsByFolder.get(current);
  const file = files.get(current) || files.get(folderAsset?.models[0]);
  const mount = (host, lifecycle) => {
    if (!lifecycle.isActive()) return;
    if (file) {
      const fileAsset = modelTypes.has(file.type) ? assetsByFile.get(file.path) : undefined;
      const asset = scopedAsset || folderAsset || fileAsset;
      if (route.view === 'material' && modelTypes.has(file.type)) {
        showMaterialInspectorView(file, asset, route, host, lifecycle);
      } else if (route.view === 'texture' && textureTypes.has(file.type)) {
        showMaterialInspectorView(file, asset, route, host, lifecycle);
      } else {
        showFile(file, asset, route, host, lifecycle);
      }
      if (restoreStripFocus) {
        const selected = host.querySelector('.asset-strip__link[aria-current]');
        if (selected) {
          selected.focus({ preventScroll: true });
          selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } else {
          title.setAttribute('tabindex', '-1');
          title.focus({ preventScroll: true });
        }
      }
    } else {
      showFolder(folders.get(current), host, lifecycle);
    }
  };
  viewerRoot.render(createReactElement(ViewerLifecycleHost, {
    key: location.hash,
    routeSignal: routeController.signal,
    mount,
  }));
}

window.addEventListener('hashchange', () => {
  render();
});
render();

