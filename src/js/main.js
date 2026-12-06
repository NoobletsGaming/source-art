import inventory, { folderMetadata, structuredAssets } from 'virtual:asset-inventory';
import { assetURL } from './asset-url.js';
import { formatAudioDuration, readAudioDuration } from './audio-duration.js';
import { countValidChildren, isWavFile } from './folder-count.js';
import {
  AudioLines,
  BriefcaseBusiness,
  Box,
  createIcon,
  ChevronRight,
  EighthNote,
  FileText,
  Folder,
  Flower2,
  Image,
  LayoutGrid,
  Leaf,
  Lightbulb,
  List,
  Menu,
  Mountain,
  Package,
  Search,
  Trees,
  UsersRound,
  X,
} from './icons.js';
import { mountSpotlight } from './spotlight.js';
import { mountTheme } from './theme.js';
import '../scss/style.scss';

mountTheme(document.querySelector('[data-theme-toggle]'));

const element = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};
const tree = document.querySelector('#tree');
const breadcrumbs = document.querySelector('#breadcrumbs');
const title = document.querySelector('#title');
const details = document.querySelector('#details');
const panel = document.querySelector('#panel');
const sidebar = document.querySelector('#folder-drawer');
const drawerScrim = document.querySelector('#drawer-scrim');
const folderTrigger = document.querySelector('[data-open-folders]');
const searchTrigger = document.querySelector('[data-open-search]');
const folderControls = document.querySelector('[data-folder-controls]');
const folderFilter = document.querySelector('[data-folder-filter]');
const filterStatus = document.querySelector('[data-filter-status]');
const viewButtons = [...document.querySelectorAll('[data-view]')];
let folderView = 'grid';
let currentFolder;
const folders = new Map();
const files = new Map();
const expandedFolders = new Set();
const makeFolder = (path, name) => ({ path, name, folders: [], files: [] });
const root = makeFolder('', 'Source art');
folders.set('', root);
const extension = path => path.split('.').at(-1).toLowerCase();
const modelTypes = new Set(['glb', 'gltf', 'fbx', 'obj']);
const imageTypes = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif']);
const audioTypes = new Set(['wav', 'ogg', 'mp3', 'flac']);
const videoTypes = new Set(['mp4', 'webm']);
const href = path => '#' + encodeURIComponent(path);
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
    const title = folderMetadata[folder.path]?.entries?.[file.filename]?.title;
    if (title) file.name = title;
  }
}
for (const folder of folders.values()) {
  folder.folders.sort(order);
  folder.files.sort(order);
}

const assetsById = new Map(structuredAssets.map(asset => [asset.id, asset]));
const assetsByFile = new Map();
for (const asset of structuredAssets) {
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

const categoryIcons = {
  audio: AudioLines,
  characters: UsersRound,
  concepts: Lightbulb,
  environment: Trees,
  gear: BriefcaseBusiness,
  items: Package,
};

const metadataIcons = {
  folder: Folder,
  trees: Trees,
  audio: AudioLines,
  characters: UsersRound,
  concepts: Lightbulb,
  environment: Trees,
  gear: BriefcaseBusiness,
  items: Package,
  flower: Flower2,
  leaf: Leaf,
  mountain: Mountain,
};

function folderIcon(folder) {
  if (metadataIcons[folder.metadata?.icon]) return metadataIcons[folder.metadata.icon];
  const category = folder.path.split('/')[0];
  return !folder.path.includes('/') ? categoryIcons[category] || Folder : Folder;
}

function folderLink(name, path, current, activeFolderPath) {
  const anchor = link('', path, 'folder-tree__link', current);
  if (path === activeFolderPath) anchor.dataset.activeFolder = 'true';
  anchor.append(createIcon(folderIcon(folders.get(path)), 'folder-tree__icon'), element('span', 'folder-tree__name', name));
  return anchor;
}

function folderBranch(folder, current, activeFolderPath) {
  const branch = element('details', 'folder-tree__branch');
  branch.dataset.path = folder.path;
  const summary = element('summary', 'folder-tree__label');
  const isCurrentBranch = current === folder.path || current.startsWith(folder.path + '/');
  branch.addEventListener('toggle', () => {
    if (branch.open) expandedFolders.add(folder.path);
    else expandedFolders.delete(folder.path);
  });
  branch.open = expandedFolders.has(folder.path) || isCurrentBranch;
  summary.append(createIcon(ChevronRight, 'folder-tree__disclosure'), folderLink(folder.name, folder.path, current, activeFolderPath));
  branch.append(summary);
  const nested = element('div', 'folder-tree__children');
  for (const child of folder.folders) nested.append(folderBranch(child, current, activeFolderPath));
  branch.append(nested);
  return branch;
}

function breadcrumbsFor(path) {
  breadcrumbs.replaceChildren(link(root.name, '', '', path));
  const parts = path ? path.split('/') : [];
  parts.forEach((part, index) => {
    const partial = parts.slice(0, index + 1).join('/');
    breadcrumbs.append(element('span', 'breadcrumbs__separator', '/'));
    const item = files.get(partial) || folders.get(partial);
    breadcrumbs.append(link(item?.name || part, partial, '', path));
  });
}

function fileCard(file) {
  const card = element('a', 'asset-card');
  card.href = href(file.path);
  const thumb = element('div', 'asset-card__thumb');
  if (imageTypes.has(file.type)) {
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    image.src = assetURL(file.path);
    thumb.append(image);
  } else {
    thumb.append(element('span', 'asset-card__format', file.type.toUpperCase()));
  }
  card.append(thumb, element('strong', 'asset-card__name', file.name));
  if (file.name !== file.filename) card.append(element('small', 'asset-card__filename', file.filename));
  return card;
}

function folderCard(folder) {
  const card = link('', folder.path, 'folder-card');
  const art = element('span', 'folder-card__art');
  const image = folder.metadata?.cover_image;
  if (image) {
    const thumbnail = element('img', 'folder-card__image');
    thumbnail.src = assetURL(image);
    thumbnail.alt = '';
    thumbnail.loading = 'lazy';
    art.append(thumbnail);
  } else {
    art.append(createIcon(folderIcon(folder), 'folder-card__icon'));
  }
  art.append(folderCountBadge(folder, card, 'folder-card__count'));
  card.append(art, element('span', 'folder-card__name', folder.name));
  return card;
}

function folderCountBadge(folder, anchor, className) {
  const wavOnly = folder.path === 'audio' || folder.path.startsWith('audio/');
  const count = countValidChildren(folder, wavOnly ? isWavFile : undefined);
  const number = count.toLocaleString();
  const unit = wavOnly ? 'WAV file' : 'file';
  anchor.setAttribute('aria-label', `${folder.name}, ${number} ${unit}${count === 1 ? '' : 's'}`);
  const badge = element('span', className, number);
  badge.setAttribute('aria-hidden', 'true');
  return badge;
}

function fileRow(file) {
  const row = link('', file.path, 'file-row');
  const isAudio = audioTypes.has(file.type);
  row.append(createIcon(isAudio ? EighthNote : FileText, 'file-row__icon'));
  const text = element('span', 'file-row__text');
  text.append(element('strong', 'file-row__name', file.name));
  if (file.name !== file.filename) text.append(element('small', 'file-row__filename', file.filename));
  const format = element('span', 'file-row__format', file.type.toUpperCase());
  row.append(text, format);
  if (isAudio) {
    readAudioDuration(assetURL(file.path)).then(milliseconds => {
      if (milliseconds === null || !format.isConnected) return;
      const duration = element('time', 'file-row__duration', formatAudioDuration(milliseconds));
      duration.dateTime = `PT${milliseconds / 1000}S`;
      format.append(' ', duration);
    });
  }
  return row;
}

function folderRow(folder) {
  const row = link('', folder.path, 'file-row');
  row.append(
    createIcon(folderIcon(folder), 'file-row__icon'),
    element('strong', 'file-row__name', folder.name),
    folderCountBadge(folder, row, 'file-row__format'),
  );
  return row;
}

function renderFolderContents() {
  const query = folderFilter.value.trim().toLocaleLowerCase();
  const matches = item => [item.name, item.filename, item.path.split('/').at(-1), item.id]
    .some(value => String(value ?? '').toLocaleLowerCase().includes(query));
  const matchingFolders = currentFolder.folders.filter(matches);
  const matchingFiles = currentFolder.files.filter(matches);
  panel.replaceChildren();
  viewButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === folderView)));
  const count = matchingFolders.length + matchingFiles.length;
  filterStatus.textContent = query ? `${count} ${count === 1 ? 'result' : 'results'} in this folder` : '';
  if (query && !count) {
    panel.append(element('p', 'folder-empty', 'No items match this filter.'));
    return;
  }
  if (folderView === 'list') {
    const list = element('div', 'file-list');
    for (const folder of matchingFolders) list.append(folderRow(folder));
    for (const file of matchingFiles) list.append(fileRow(file));
    if (count) panel.append(list);
    return;
  }
  if (matchingFolders.length) {
    const list = element('div', 'folder-list');
    for (const child of matchingFolders) list.append(folderCard(child));
    panel.append(list);
  }
  const images = matchingFiles.filter(file => imageTypes.has(file.type));
  const otherFiles = matchingFiles.filter(file => !imageTypes.has(file.type));
  if (images.length) {
    const cards = element('div', 'asset-grid');
    for (const file of images) cards.append(fileCard(file));
    panel.append(cards);
  }
  if (otherFiles.length) {
    const list = element('div', 'file-list');
    for (const file of otherFiles) list.append(fileRow(file));
    panel.append(list);
  }
}

function showFolder(folder) {
  currentFolder = folder;
  folderControls.hidden = false;
  folderFilter.value = '';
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
  renderFolderContents();
}

folderFilter.parentElement.prepend(createIcon(Search, 'folder-controls__filter-icon'));
folderFilter.addEventListener('input', renderFolderContents);
for (const button of viewButtons) {
  button.append(createIcon(button.dataset.view === 'grid' ? LayoutGrid : List, 'folder-controls__icon'));
  button.addEventListener('click', () => {
    folderView = button.dataset.view;
    renderFolderContents();
  });
}

let cleanup;

function assetGroups(asset) {
  return [
    ['Models', Box, asset.models],
    ['Textures', Image, asset.textures],
    ['Source', FileText, asset.sources],
  ];
}

function inspectorStrip(file, asset) {
  const parent = folders.get(file.path.split('/').slice(0, -1).join('/'));
  const siblings = parent.files.filter(candidate => modelTypes.has(candidate.type));
  if (!asset && siblings.length < 2) return;

  const label = asset ? 'Asset contents' : 'Related models';
  const strip = element('nav', 'asset-strip');
  strip.setAttribute('aria-label', label);
  strip.append(element('h2', 'asset-strip__title', label));
  const groups = element('div', 'asset-strip__groups');
  const entries = asset ? assetGroups(asset) : [[null, Box, siblings.map(sibling => sibling.path)]];
  for (const [name, icon, paths] of entries) {
    if (!paths.length) continue;
    const group = element('div', 'asset-strip__group');
    if (name) group.append(element('h3', 'asset-strip__group-title', name));
    const list = element('ul', 'asset-strip__files');
    for (const path of paths) {
      const member = files.get(path);
      const item = element('li');
      const card = link('', path, 'asset-strip__link', file.path);
      if (asset && assetsByFile.get(path) !== asset) card.href += '?asset=' + encodeURIComponent(asset.id);
      if (member.name !== member.filename) card.title = member.filename;
      const art = element('span', 'asset-strip__art');
      if (imageTypes.has(member.type)) {
        const image = element('img');
        image.src = assetURL(path);
        image.alt = '';
        image.loading = 'lazy';
        art.append(image);
      } else {
        art.append(createIcon(icon));
      }
      const text = element('span', 'asset-strip__text');
      text.append(
        element('strong', 'asset-strip__name', member.name),
        element('span', 'asset-strip__format', member.type.toUpperCase()),
      );
      card.append(art, text);
      item.append(card);
      list.append(item);
    }
    group.append(list);
    groups.append(group);
  }
  strip.append(groups);
  return strip;
}

function showFile(file, asset) {
  currentFolder = undefined;
  folderControls.hidden = true;
  filterStatus.textContent = '';
  title.textContent = asset?.name || file.name;
  details.textContent = [
    file.type.toUpperCase(),
    asset?.id || file.id,
    title.textContent !== file.filename ? file.filename : '',
  ].filter(Boolean).join(' · ');
  const url = assetURL(file.path);
  const source = element('a', 'asset-source-link', 'Download source');
  source.href = url;
  source.download = file.filename;
  const isModel = modelTypes.has(file.type);
  const layout = isModel || asset ? element('div', 'model-inspector') : null;
  let railDetails;
  let stage;
  if (layout) {
    stage = element('div', 'model-inspector__stage');
    const rail = element('aside', 'model-inspector__rail');
    rail.setAttribute('aria-label', 'Asset inspector');
    railDetails = element('div', 'model-inspector__details');
    rail.append(railDetails, source);
    layout.append(stage);
    const strip = inspectorStrip(file, asset);
    if (strip) layout.append(strip);
    layout.append(rail);
    panel.append(layout);
  }
  if (isModel) {
    const loading = element('p', 'model-inspector__gesture-help', 'Loading preview…');
    loading.setAttribute('role', 'status');
    stage.append(loading);
    import('./threejs/viewer.js').then(({ showModel }) => {
      if (!stage.isConnected) return;
      loading.remove();
      cleanup = showModel(stage, url, file.type, file.path, { inspector: railDetails });
    }).catch(error => {
      if (!stage.isConnected) return;
      loading.textContent = 'Preview failed. ' + error.message;
      stage.append(loading);
    });
    return;
  }

  const preview = element('div', 'asset-preview');
  (stage || panel).append(preview);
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
  if (!layout) panel.append(source);
}

function currentRoute() {
  const fragment = location.hash.slice(1);
  try {
    const existingPath = decodeURIComponent(fragment);
    if (folders.has(existingPath) || files.has(existingPath)) return { path: existingPath };
    const separator = fragment.indexOf('?');
    if (separator !== -1) {
      const path = decodeURIComponent(fragment.slice(0, separator));
      const params = new URLSearchParams(fragment.slice(separator + 1));
      const asset = assetsById.get(params.get('asset'));
      if (asset && assetGroups(asset).some(([, , paths]) => paths.includes(path))) return { path, asset };
    }
  } catch {
    // Use the root for invalid URLs.
  }
  return { path: '' };
}

function render() {
  cleanup?.();
  cleanup = undefined;
  const restoreStripFocus = document.activeElement.matches('.asset-strip__link');
  const { path: current, asset: scopedAsset } = currentRoute();
  const activeFolderPath = files.has(current)
    ? current.split('/').slice(0, -1).join('/')
    : current;
  const rootLink = link(root.name, '', 'folder-tree__root-link', current);
  if (activeFolderPath === '') rootLink.dataset.activeFolder = 'true';
  const brandmark = element('img', 'folder-tree__brandmark');
  brandmark.src = import.meta.env.BASE_URL + 'strawberry.svg';
  brandmark.alt = '';
  brandmark.setAttribute('aria-hidden', 'true');
  rootLink.append(brandmark);
  tree.replaceChildren(rootLink, ...root.folders.map(folder => folderBranch(folder, current, activeFolderPath)));
  panel.replaceChildren();
  breadcrumbsFor(current);
  const folderAsset = assetsByFolder.get(current);
  const file = files.get(current) || files.get(folderAsset?.models[0]);
  if (file) {
    showFile(file, scopedAsset || folderAsset || assetsByFile.get(current));
    if (restoreStripFocus) {
      const selected = panel.querySelector('.asset-strip__link[aria-current]');
      selected?.focus({ preventScroll: true });
      selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  } else {
    showFolder(folders.get(current));
  }
}

const header = document.querySelector('.site-header');
document.querySelector('.site-header__brand').href = import.meta.env.BASE_URL;
searchTrigger.prepend(createIcon(Search, 'site-header__search-icon'));
folderTrigger.prepend(createIcon(Menu, 'site-header__folders-icon'));
document.querySelector('[data-close-folders]').append(createIcon(X, 'workspace__drawer-close-icon'));
document.querySelector('.spotlight__close').append(createIcon(X, 'spotlight__close-icon'));

let drawerOpener;
function closeDrawer({ restoreFocus = true } = {}) {
  if (!sidebar.dataset.open) return;
  delete sidebar.dataset.open;
  sidebar.removeAttribute('role');
  sidebar.removeAttribute('aria-modal');
  drawerScrim.hidden = true;
  folderTrigger.setAttribute('aria-expanded', 'false');
  header.inert = false;
  document.querySelector('.workspace__content').inert = false;
  if (restoreFocus && drawerOpener?.isConnected) drawerOpener.focus();
}

function openDrawer() {
  drawerOpener = folderTrigger;
  sidebar.dataset.open = 'true';
  sidebar.setAttribute('role', 'dialog');
  sidebar.setAttribute('aria-modal', 'true');
  drawerScrim.hidden = false;
  folderTrigger.setAttribute('aria-expanded', 'true');
  header.inert = true;
  document.querySelector('.workspace__content').inert = true;
  sidebar.querySelector('[data-close-folders]').focus();
}

folderTrigger.addEventListener('click', () => {
  if (sidebar.dataset.open) closeDrawer();
  else openDrawer();
});
document.querySelector('[data-close-folders]').addEventListener('click', () => closeDrawer());
drawerScrim.addEventListener('click', () => closeDrawer());
sidebar.addEventListener('click', event => {
  if (event.target.closest('a[href^="#"]')) closeDrawer();
});
sidebar.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeDrawer();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = [...sidebar.querySelectorAll('a[href], summary, button:not([disabled])')]
    .filter(node => node.getClientRects().length);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
window.matchMedia('(min-width: 761px)').addEventListener('change', event => {
  if (event.matches) closeDrawer({ restoreFocus: false });
});

mountSpotlight({
  dialog: document.querySelector('#asset-search'),
  trigger: searchTrigger,
  folders,
  files,
  href,
  beforeOpen: () => closeDrawer(),
});
window.addEventListener('hashchange', () => {
  closeDrawer();
  render();
});
render();

