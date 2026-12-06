import { imageTypes, modelTypes, textureTypes } from './domain/asset-index.ts';
import { isConceptsDescendant } from './domain/collection-paths.ts';
import type { AssetIndex, BrowserFile, BrowserFolder } from './domain/asset-index.ts';
import type { StructuredAsset } from './inventory-types.ts';

export type AssetView = 'material' | 'texture';

export type AssetRouteValue = string | number | null | undefined;

export interface AssetRouteHash {
  path: string;
  hasQuery: boolean;
  params: URLSearchParams;
  assetId?: string;
  view?: string;
  owner?: string;
  slot?: string;
}

export interface AssetRouteHashInput {
  path: string;
  values?: Readonly<Record<string, AssetRouteValue>>;
}

export interface ResolvedAssetRoute {
  path: string;
  asset?: StructuredAsset;
  view?: AssetView;
  owner?: string;
  slot?: string;
}

export type AssetRouteTargets =
  | { kind: 'folder'; currentFolderRoute: BrowserFolder }
  | { kind: 'asset'; folderAsset: StructuredAsset; detailFile: BrowserFile; currentFolderRoute: BrowserFolder }
  | { kind: 'gallery'; galleryFolder: BrowserFolder; initialGalleryFile?: BrowserFile; requestedFile?: BrowserFile }
  | { kind: 'file'; requestedFile: BrowserFile; detailFile: BrowserFile }
  | {
    kind: 'inspector';
    requestedFile: BrowserFile;
    detailFile: BrowserFile;
    inspectorMode: AssetView;
  };

export interface AssetRouteContext {
  targets: AssetRouteTargets;
  asset?: StructuredAsset;
  activeFolderPath: string;
}

interface SplitAssetRouteHash {
  rawPath: string;
  hasQuery: boolean;
  params: URLSearchParams;
}

function splitAssetRouteHash(hash: string): SplitAssetRouteHash {
  const fragment = hash.startsWith('#') ? hash.slice(1) : hash;
  const separator = fragment.indexOf('?');
  return {
    rawPath: separator === -1 ? fragment : fragment.slice(0, separator),
    hasQuery: separator !== -1,
    params: new URLSearchParams(separator === -1 ? '' : fragment.slice(separator + 1)),
  };
}

export function serializeAssetRouteHash({ path, values = {} }: AssetRouteHashInput): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const query = params.toString();
  return `#${encodeURIComponent(path)}${query ? `?${query}` : ''}`;
}

export function replaceAssetRouteParam(hash: string, key: string, value: AssetRouteValue): string {
  const { rawPath, params } = splitAssetRouteHash(hash);
  if (value === undefined || value === null || value === '') params.delete(key);
  else params.set(key, String(value));
  return `#${rawPath}?${params.toString()}`;
}

function resolveSlot(slot: string | undefined, resolvePath: (path: string) => string): string | undefined {
  if (!slot) return undefined;
  if (!slot.startsWith('slot:')) return slot;

  const lastSeparator = slot.lastIndexOf(':');
  const meshSeparator = slot.lastIndexOf(':', lastSeparator - 1);
  if (meshSeparator <= 5) return slot;
  return `slot:${resolvePath(slot.slice(5, meshSeparator))}${slot.slice(meshSeparator)}`;
}

export function parseAssetRouteHash(
  hash: string,
  resolvePath: (path: string) => string = path => path,
): AssetRouteHash {
  const { rawPath, hasQuery, params } = splitAssetRouteHash(hash);

  let decodedPath: string | undefined;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    // Invalid percent escapes resolve to the library root.
  }
  const path = decodedPath === undefined ? '' : resolvePath(decodedPath);

  const rawOwner = params.get('owner');
  const owner = rawOwner === null ? undefined : resolvePath(rawOwner);
  const slot = resolveSlot(params.get('slot') || undefined, resolvePath);

  return {
    path,
    hasQuery,
    params,
    assetId: params.get('asset') || undefined,
    view: params.get('view') || undefined,
    owner,
    slot,
  };
}

export function resolveAssetRoute(
  hash: string,
  index: AssetIndex,
  resolvePath: (path: string) => string = path => path,
): ResolvedAssetRoute {
  const parsed = parseAssetRouteHash(hash, resolvePath);
  const { path } = parsed;
  if (!index.folders.has(path) && !index.files.has(path)) return { path: '' };
  if (!parsed.hasQuery) return { path };

  const requestedAsset = index.assetsById.get(parsed.assetId || '');
  const asset = requestedAsset && [
    ...requestedAsset.models,
    ...requestedAsset.textures,
    ...requestedAsset.sources,
  ].includes(path) ? requestedAsset : undefined;
  const file = index.files.get(path);
  const view = parsed.view === 'texture' && file && textureTypes.has(file.type)
    ? 'texture'
    : parsed.view === 'material' && file && modelTypes.has(file.type)
      ? 'material'
      : undefined;
  const owner = modelTypes.has(index.files.get(parsed.owner || '')?.type || '')
    ? parsed.owner
    : undefined;
  return { path, asset, view, owner, slot: parsed.slot };
}

export function resolveAssetRouteTargets(
  route: ResolvedAssetRoute,
  index: AssetIndex,
): AssetRouteTargets {
  const { path } = route;
  const folderAsset = index.assetsByFolder.get(path);
  const requestedFile = index.files.get(path);
  const detailFile = requestedFile || index.files.get(folderAsset?.models[0] || '');
  const inspectorMode = route.view;
  const parentPath = requestedFile ? requestedFile.path.split('/').slice(0, -1).join('/') : undefined;
  const requestedParentFolder = parentPath === undefined ? undefined : index.folders.get(parentPath);
  const initialGalleryFile = requestedFile
    && !inspectorMode
    && requestedParentFolder
    && isConceptsDescendant(requestedParentFolder.path)
    && imageTypes.has(requestedFile.type)
    ? requestedFile
    : undefined;
  const currentFolderRoute = !requestedFile ? index.folders.get(path) : undefined;
  const galleryFolder = initialGalleryFile
    ? requestedParentFolder
    : !detailFile && currentFolderRoute && isConceptsDescendant(currentFolderRoute.path)
      && currentFolderRoute.files.some(candidate => imageTypes.has(candidate.type))
      ? currentFolderRoute
      : undefined;
  if (inspectorMode && requestedFile && detailFile) {
    return { kind: 'inspector', requestedFile, detailFile, inspectorMode };
  }
  if (galleryFolder) return { kind: 'gallery', galleryFolder, initialGalleryFile, requestedFile };
  if (requestedFile && detailFile) return { kind: 'file', requestedFile, detailFile };
  if (folderAsset && detailFile && currentFolderRoute) {
    return { kind: 'asset', folderAsset, detailFile, currentFolderRoute };
  }
  return { kind: 'folder', currentFolderRoute: currentFolderRoute || index.root };
}

export function resolveAssetRouteContext(
  route: ResolvedAssetRoute,
  index: AssetIndex,
): AssetRouteContext {
  const targets = resolveAssetRouteTargets(route, index);
  const detailFile = 'detailFile' in targets
    ? targets.detailFile
    : targets.kind === 'gallery' ? targets.initialGalleryFile : undefined;
  const associatedAsset = detailFile && modelTypes.has(detailFile.type)
    ? index.uniqueAssetByFile.get(detailFile.path) || undefined
    : undefined;
  const asset = route.asset || (targets.kind === 'asset' ? targets.folderAsset : associatedAsset);
  const requestedFile = targets.kind === 'file' || targets.kind === 'inspector'
    ? targets.requestedFile
    : targets.kind === 'gallery' ? targets.requestedFile : undefined;

  return {
    targets,
    asset,
    activeFolderPath: requestedFile ? route.path.split('/').slice(0, -1).join('/') : route.path,
  };
}
