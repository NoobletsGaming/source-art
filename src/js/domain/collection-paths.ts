export function isConceptsDescendant(path: string): boolean {
  return path.startsWith('concepts/');
}

const audioRoot = 'audio';
const soundEffectsRoot = `${audioRoot}/sfx`;

export function isSoundEffectsRoot(path: string): boolean {
  return path === soundEffectsRoot;
}

export function isSoundEffectsDescendant(path: string): boolean {
  return path.startsWith(`${soundEffectsRoot}/`);
}

export function isAudioCollectionPath(path: string): boolean {
  return path === audioRoot || path.startsWith(`${audioRoot}/`);
}
