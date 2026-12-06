import type {
  AssetFolderMetadata,
  AssetFolderMetadataByPath,
  AssetInventoryRecord,
  StructuredAsset,
} from '../inventory-types';

export interface BrowserFile {
  path: string;
  filename: string;
  name: string;
  type: string;
  size?: number;
  id?: string;
  description?: string;
  tags?: string[];
}

export interface BrowserFolder {
  path: string;
  name: string;
  files: BrowserFile[];
  folders: BrowserFolder[];
  metadata?: AssetFolderMetadata;
}

/** `null` means multiple assets claim the file; a missing key means no asset claims it. */
type UniqueAssetFileAssociation = StructuredAsset | null;

export interface AssetIndex {
  root: BrowserFolder;
  folders: Map<string, BrowserFolder>;
  files: Map<string, BrowserFile>;
  assetsById: Map<string, StructuredAsset>;
  uniqueAssetByFile: Map<string, UniqueAssetFileAssociation>;
  assetsByFamily: Map<string, StructuredAsset[]>;
  assetsByFolder: Map<string, StructuredAsset>;
}

export const imageTypes = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif']);
export const audioTypes = new Set(['wav', 'ogg', 'mp3', 'flac']);
export const modelTypes = new Set(['glb', 'gltf', 'fbx', 'obj']);
export const textureTypes = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif']);
export const videoTypes = new Set(['mp4', 'webm']);

export function extensionOf(path: string): string {
  const filename = path.split(/[\\/]/).at(-1) || '';
  const dot = filename.lastIndexOf('.');
  if (dot <= 0 || dot === filename.length - 1) return '';
  return filename.slice(dot + 1).toLowerCase();
}

export function isHiddenAssetPath(
  path: string,
  folders: ReadonlyMap<string, BrowserFolder>,
): boolean {
  const parts = path.split('/');
  return parts.some((_, index) =>
    folders.get(parts.slice(0, index + 1).join('/'))?.metadata?.hidden === true);
}

function makeFolder(path: string, name: string): BrowserFolder {
  return { path, name, folders: [], files: [] };
}

function order(first: BrowserFolder | BrowserFile, second: BrowserFolder | BrowserFile): number {
  return first.name.localeCompare(second.name, undefined, { numeric: true });
}

export function createAssetIndex(
  records: readonly AssetInventoryRecord[],
  folderMetadata: AssetFolderMetadataByPath,
  structuredAssets: readonly StructuredAsset[],
): AssetIndex {
  const folders = new Map<string, BrowserFolder>();
  const files = new Map<string, BrowserFile>();
  const root = makeFolder('', 'Source art');
  folders.set('', root);

  for (const record of records) {
    const parts = record.path.split('/');
    const filename = parts.pop() || record.path;
    let parent = root;
    for (const name of parts) {
      const path = parent.path ? `${parent.path}/${name}` : name;
      let folder = folders.get(path);
      if (!folder) {
        folder = makeFolder(path, name);
        folders.set(path, folder);
        parent.folders.push(folder);
      }
      parent = folder;
    }
    const file: BrowserFile = {
      ...record,
      filename,
      name: record.name || filename,
      type: extensionOf(filename),
    };
    parent.files.push(file);
    files.set(record.path, file);
  }

  for (const folder of folders.values()) {
    const pathParts = folder.path.split('/');
    const parentPath = pathParts.slice(0, -1).join('/');
    const parentEntry = folderMetadata[parentPath]?.entries?.[pathParts.at(-1) || ''];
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
    // Hidden collections stay addressable through the path index, but are not
    // discoverable through their parent's visible child list.
    folder.folders = folder.folders.filter(child => !child.metadata?.hidden);
    folder.folders.sort(order);
    folder.files.sort(order);
  }

  const assetsById = new Map(structuredAssets.map(asset => [asset.id, asset]));
  const uniqueAssetByFile = new Map<string, UniqueAssetFileAssociation>();
  const assetsByFamily = new Map<string, StructuredAsset[]>();
  for (const asset of structuredAssets) {
    if (asset.family) {
      const family = assetsByFamily.get(asset.family) || [];
      family.push(asset);
      assetsByFamily.set(asset.family, family);
    }
    for (const path of new Set([...asset.models, ...asset.textures])) {
      uniqueAssetByFile.set(path, uniqueAssetByFile.has(path) ? null : asset);
    }
  }
  const assetsByFolder = new Map(
    structuredAssets
      .filter(asset => asset.folder !== undefined && folders.has(asset.folder))
      .map(asset => [asset.folder as string, asset]),
  );

  return {
    root,
    folders,
    files,
    assetsById,
    uniqueAssetByFile,
    assetsByFamily,
    assetsByFolder,
  };
}
