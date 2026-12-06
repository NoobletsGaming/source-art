import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isAudioCollectionPath,
  isConceptsDescendant,
  isSoundEffectsDescendant,
  isSoundEffectsRoot,
} from '../src/js/domain/collection-paths.ts';

test('collection path predicates preserve root, descendant, and sibling boundaries', () => {
  assert.equal(isConceptsDescendant('concepts'), false);
  assert.equal(isConceptsDescendant('concepts/meadow'), true);
  assert.equal(isConceptsDescendant('concepts-extra/meadow'), false);

  assert.equal(isSoundEffectsRoot('audio/sfx'), true);
  assert.equal(isSoundEffectsDescendant('audio/sfx'), false);
  assert.equal(isSoundEffectsDescendant('audio/sfx/field-recordings'), true);
  assert.equal(isSoundEffectsDescendant('audio/sfx-extra'), false);

  assert.equal(isAudioCollectionPath('audio'), true);
  assert.equal(isAudioCollectionPath('audio/sfx'), true);
  assert.equal(isAudioCollectionPath('audio-extra/sfx'), false);
});
