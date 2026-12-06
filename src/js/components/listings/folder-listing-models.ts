import type { BrowserFile, BrowserFolder } from '../../domain/asset-index.ts';

export type { FolderView } from '../FolderControls';
export type { BrowserFile, BrowserFolder } from '../../domain/asset-index.ts';
export { audioTypes, imageTypes } from '../../domain/asset-index.ts';

export interface VisibleFolderItems {
  folders: BrowserFolder[];
  files: BrowserFile[];
}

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
