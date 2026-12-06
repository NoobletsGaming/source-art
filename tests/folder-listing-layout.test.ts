import assert from 'node:assert/strict';
import test from 'node:test';
import { folderListingStatus, planFolderListing } from '../src/js/components/listings/folder-listing-layout.ts';
import type { BrowserFile, BrowserFolder } from '../src/js/domain/asset-index.ts';

function file(path: string, type: string, tags: string[] = []): BrowserFile {
  const filename = path.split('/').at(-1) || path;
  return { path, filename, name: filename, type, tags };
}

function folder(path: string, files: BrowserFile[] = [], folders: BrowserFolder[] = []): BrowserFolder {
  return { path, name: path.split('/').at(-1) || path, files, folders };
}

test('Sound Effects grid lays out child folders before mixed files', () => {
  const firstFolder = folder('audio/sfx/creatures');
  const secondFolder = folder('audio/sfx/foley');
  const firstAudio = file('audio/sfx/zap.wav', 'wav', ['Magic']);
  const image = file('audio/sfx/cover.png', 'png');
  const secondAudio = file('audio/sfx/wind.ogg', 'ogg');
  const soundEffects = folder('audio/sfx', [firstAudio, image, secondAudio], [firstFolder, secondFolder]);

  const plan = planFolderListing(soundEffects, 'grid', '', new Set());

  assert.equal(plan.layout, 'sound-effects');
  assert.deepEqual(plan.sections.map(section => section.type), ['folders', 'audio', 'files']);
  assert.deepEqual(plan.sections[0].items, [firstFolder, secondFolder]);
  assert.deepEqual(plan.sections[1].items, [firstAudio, secondAudio]);
  assert.deepEqual(plan.sections[2].items, [image]);
});

test('ordinary grid keeps folder, image, and other file sections', () => {
  const child = folder('items/flowers');
  const image = file('items/rose.png', 'png');
  const source = file('items/notes.txt', 'txt');
  const plan = planFolderListing(folder('items', [source, image], [child]), 'grid', '', new Set());

  assert.equal(plan.layout, 'grid');
  assert.deepEqual(plan.sections.map(section => section.type), ['folders', 'images', 'files']);
  assert.deepEqual(plan.sections[1].items, [image]);
  assert.deepEqual(plan.sections[2].items, [source]);
});

test('list layout keeps matching child folders before files', () => {
  const child = folder('audio/sfx/foley');
  const tagged = file('audio/sfx/step.wav', 'wav', ['Foley']);
  const other = file('audio/sfx/chime.wav', 'wav', ['Magic']);
  const plan = planFolderListing(folder('audio/sfx', [tagged, other], [child]), 'list', '', new Set());

  assert.equal(plan.layout, 'list');
  assert.equal(plan.soundEffects, true);
  assert.deepEqual(plan.sections.map(section => section.type), ['folders', 'files']);
  assert.deepEqual(plan.sections[0].items, [child]);
  assert.deepEqual(plan.sections[1].items, [tagged, other]);
});

test('selected tags suppress folders and empty matches produce the empty plan', () => {
  const child = folder('audio/sfx/foley');
  const tagged = file('audio/sfx/step.wav', 'wav', ['Foley']);
  const other = file('audio/sfx/chime.wav', 'wav', ['Magic']);
  const soundEffects = folder('audio/sfx', [tagged, other], [child]);
  const filtered = planFolderListing(soundEffects, 'grid', '', new Set(['Foley']));
  const empty = planFolderListing(soundEffects, 'grid', 'missing', new Set());

  assert.equal(filtered.layout, 'sound-effects');
  assert.deepEqual(filtered.sections.map(section => section.type), ['audio']);
  assert.deepEqual(filtered.sections[0].items, [tagged]);
  assert.deepEqual(empty, { layout: 'empty', count: 0, hasFilter: true });
});

test('listing status is formatted from the rendered plan count', () => {
  const items = folder('items', [
    file('items/one.wav', 'wav', ['Foley']),
    file('items/two.wav', 'wav', ['Foley']),
    file('items/three.wav', 'wav', ['Magic']),
  ]);
  const unfiltered = planFolderListing(items, 'list', '', new Set());
  const oneResult = planFolderListing(items, 'list', 'one', new Set());
  const multipleResults = planFolderListing(items, 'list', '', new Set(['Foley']));
  const noResults = planFolderListing(items, 'list', 'missing', new Set());

  assert.equal(folderListingStatus(unfiltered), '');
  assert.equal(folderListingStatus(oneResult), '1 result in this folder');
  assert.equal(folderListingStatus(multipleResults), '2 results in this folder');
  assert.equal(folderListingStatus(noResults), '0 results in this folder');
});
