import type { BrowserFile, BrowserFolder } from '../../domain/asset-index';

type FolderCountChild = BrowserFile | BrowserFolder;
type ChildPredicate = (child: FolderCountChild) => boolean;

export function isWavFile(child: FolderCountChild): boolean {
  return 'type' in child && child.type === 'wav';
}

function isFile(child: FolderCountChild): boolean {
  return 'filename' in child;
}

export function countValidChildren(
  folder: BrowserFolder,
  isValidChild: ChildPredicate = isFile,
): number {
  let count = 0;
  for (const file of folder.files) {
    if (isValidChild(file)) count += 1;
  }
  for (const child of folder.folders) {
    if (isValidChild(child)) count += 1;
    count += countValidChildren(child, isValidChild);
  }
  return count;
}
