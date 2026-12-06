import inventory from 'virtual:asset-inventory';
import { assetURL } from './asset-url.js';
import { createIcon, ChevronRight } from './icons.js';
import './scss/style.scss';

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
const search = document.querySelector('#search');
const folders = new Map();
const files = new Map();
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
  folder.folders.sort(order);
  folder.files.sort(order);
}

function link(name, path, className, current) {
  const anchor = element('a', className, name);
  anchor.href = href(path);
  if (path === current) anchor.setAttribute('aria-current', 'location');
  return anchor;
}

function folderBranch(folder, current) {
  const branch = element('details', 'folder-tree__branch');
  branch.open = current === folder.path || current.startsWith(folder.path + '/');
  const summary = element('summary', 'folder-tree__label');
  summary.append(link(folder.name, folder.path, 'folder-tree__link', current));
  branch.append(summary);
  const nested = element('div', 'folder-tree__children');
  for (const child of folder.folders) nested.append(folderBranch(child, current));
  branch.append(nested);
  return branch;
}

function breadcrumbsFor(path) {
  breadcrumbs.replaceChildren(link(root.name, ''));
  const parts = path ? path.split('/') : [];
  parts.forEach((part, index) => {
    const partial = parts.slice(0, index + 1).join('/');
    breadcrumbs.append(element('span', 'breadcrumbs__separator', '/'));
    const item = files.get(partial);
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

function showFolder(folder) {
  const count = folder.folders.length;
  title.textContent = folder.name;
  details.textContent = count + ' ' + (count === 1 ? 'folder' : 'folders') + ' · ' + folder.files.length + ' files';
  if (count) {
    const list = element('div', 'folder-list');
    for (const child of folder.folders) {
      const card = link(child.name, child.path, 'folder-card');
      card.prepend(createIcon(ChevronRight, 'folder-card__icon'));
      list.append(card);
    }
    panel.append(list);
  }
  if (folder.files.length) {
    const cards = element('div', 'asset-grid');
    for (const file of folder.files) cards.append(fileCard(file));
    panel.append(cards);
  }
}

let cleanup;
async function showFile(file) {
  title.textContent = file.name;
  details.textContent = [file.type.toUpperCase(), file.id, file.name !== file.filename ? file.filename : ''].filter(Boolean).join(' · ');
  const url = assetURL(file.path);
  const preview = element('div', 'asset-preview');
  panel.append(preview);
  if (modelTypes.has(file.type)) {
    const { showModel } = await import('./viewer.js');
    if (preview.isConnected) cleanup = showModel(preview, url, file.type, file.path);
  } else if (imageTypes.has(file.type)) {
    const image = element('img');
    image.src = url;
    image.alt = file.name;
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
  const source = element('a', 'asset-source-link', 'Download source');
  source.href = url;
  source.download = file.filename;
  panel.append(source);
}

function render() {
  cleanup?.();
  cleanup = undefined;
  let current = '';
  try { current = decodeURIComponent(location.hash.slice(1)); } catch { /* Use the root for invalid URLs. */ }
  if (!folders.has(current) && !files.has(current)) current = '';
  const query = search.value.trim().toLowerCase();
  tree.replaceChildren(link(root.name, '', 'folder-tree__root-link', current), ...root.folders.map(folder => folderBranch(folder, current)));
  panel.replaceChildren();
  breadcrumbsFor(query ? '' : current);
  if (query) {
    const matches = [...files.values()].filter(file =>
      [file.path, file.name, file.id].some(value => value?.toLowerCase().includes(query))
    ).sort(order);
    title.textContent = 'Search results';
    details.textContent = matches.length + ' matching files';
    const cards = element('div', 'asset-grid');
    for (const file of matches) cards.append(fileCard(file));
    panel.append(cards);
  } else if (files.has(current)) {
    showFile(files.get(current)).catch(error => {
      if (decodeURIComponent(location.hash.slice(1)) === current) {
        panel.append(element('p', '', 'Preview failed. ' + error.message));
      }
    });
  } else {
    showFolder(folders.get(current));
  }
}
search.addEventListener('input', event => {
  if (event.target.value.trim() || event.target.value === '') render();
});
document.addEventListener('click', event => {
  if (!event.target.closest('a[href^="#"]')) return;
  if (search.value) {
    search.value = '';
    render();
  }
});
window.addEventListener('hashchange', render);
render();

