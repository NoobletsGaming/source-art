import type { AssetFolderMetadata } from '../../inventory-types';

export type { FolderView } from '../FolderControls';

export interface BrowserFile {
  path: string;
  filename: string;
  name: string;
  type: string;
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

export interface VisibleFolderItems {
  folders: BrowserFolder[];
  files: BrowserFile[];
}

export const imageTypes = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif']);
export const audioTypes = new Set(['wav', 'ogg', 'mp3', 'flac']);

export function collectFolderFiles(folder: BrowserFolder): BrowserFile[] {
  return [...folder.files, ...folder.folders.flatMap(collectFolderFiles)];
}

export function getVisibleFolderItems(
  folder: BrowserFolder,
  filter: string,
  selectedTags: ReadonlySet<string>,
): VisibleFolderItems {
  const query = filter.trim().toLocaleLowerCase();
  const matches = (item: BrowserFolder | BrowserFile) => [
    item.name,
    'filename' in item ? item.filename : undefined,
    item.path.split('/').at(-1),
    'id' in item ? item.id : undefined,
    ...('tags' in item ? item.tags ?? [] : []),
  ].some(value => String(value ?? '').toLocaleLowerCase().includes(query));

  return {
    folders: selectedTags.size ? [] : folder.folders.filter(matches),
    files: folder.files.filter(file => matches(file)
      && (!selectedTags.size || file.tags?.some(tag => selectedTags.has(tag)))),
  };
}
