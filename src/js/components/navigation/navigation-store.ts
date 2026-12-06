import { useSyncExternalStore } from 'react';
import type { StructuredAsset } from '../../inventory-types';
import type { BrowserFile, BrowserFolder } from '../listings/folder-listing-models';

export interface NavigationSnapshot {
  root: BrowserFolder;
  folders: ReadonlyMap<string, BrowserFolder>;
  files: ReadonlyMap<string, BrowserFile>;
  assetsByFolder: ReadonlyMap<string, StructuredAsset>;
  currentPath: string;
  activeFolderPath: string;
}

const emptyRoot: BrowserFolder = {
  path: '',
  name: 'Source art',
  files: [],
  folders: [],
};

let snapshot: NavigationSnapshot = {
  root: emptyRoot,
  folders: new Map([['', emptyRoot]]),
  files: new Map(),
  assetsByFolder: new Map(),
  currentPath: '',
  activeFolderPath: '',
};

const listeners = new Set<() => void>();

export function getNavigationSnapshot(): NavigationSnapshot {
  return snapshot;
}

export function subscribeToNavigation(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishNavigationSnapshot(next: NavigationSnapshot): void {
  snapshot = next;
  listeners.forEach(listener => listener());
}

export function useNavigationSnapshot(): NavigationSnapshot {
  return useSyncExternalStore(subscribeToNavigation, getNavigationSnapshot, getNavigationSnapshot);
}
