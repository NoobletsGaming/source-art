import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countValidChildren, isWavFile } from '../src/js/folder-count.js';

test('folder counts use the same traversal for file and directory rules', () => {
  const folder = {
    name: 'Audio',
    files: [{ filename: 'Theme.wav' }, { filename: 'Notes.txt' }],
    folders: [
      {
        name: 'Sound Effects',
        files: [{ filename: 'Jump.WAV' }, { filename: 'Land.ogg' }, { filename: 'wav' }],
        folders: [],
      },
      { name: 'Empty.wav', files: [], folders: [] },
    ],
  };

  assert.equal(countValidChildren(folder), 5);
  assert.equal(countValidChildren(folder, isWavFile), 2);
  assert.equal(countValidChildren(folder.folders[1], isWavFile), 0);
  assert.equal(countValidChildren(folder, child => child.name === 'Sound Effects'), 1);
});
