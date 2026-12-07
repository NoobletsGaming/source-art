import assert from 'node:assert/strict';
import test from 'node:test';
import type { BrowserFile, BrowserFolder } from '../src/js/domain/asset-index.ts';
import { countValidChildren, isWavFile } from '../src/js/components/listings/folder-count.ts';

function file(path: string, type: string): BrowserFile {
  const filename = path.split('/').at(-1) || path;
  return { path, filename, name: filename, type };
}

const folder: BrowserFolder = {
  path: 'audio',
  name: 'Audio',
  files: [file('audio/Theme.wav', 'wav'), file('audio/Notes.txt', 'txt')],
  folders: [
    {
      path: 'audio/sfx',
      name: 'Sound Effects',
      files: [
        file('audio/sfx/Jump.WAV', 'wav'),
        file('audio/sfx/Land.ogg', 'ogg'),
        file('audio/sfx/wav', ''),
        file('audio/sfx/Misleading.wav', 'ogg'),
      ],
      folders: [],
    },
    { path: 'audio/empty', name: 'Empty.wav', files: [], folders: [] },
  ],
};

test('folder counts recurse and preserve WAV and custom child filtering', () => {
  assert.equal(countValidChildren(folder), 6);
  assert.equal(countValidChildren(folder, isWavFile), 2);
  assert.equal(countValidChildren(folder.folders[1], isWavFile), 0);
  assert.equal(countValidChildren(folder, child => 'folders' in child && child.name === 'Sound Effects'), 1);
});
