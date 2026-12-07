import assert from 'node:assert/strict';
import test from 'node:test';
import { createRecipeTextureErrorHandler } from '../src/js/threejs/woodland-texture-errors.js';

test('a cached recipe texture request reports its original failure once with both paths', t => {
  const reports = [];
  t.mock.method(console, 'error', (...args) => reports.push(args));
  const failure = new Error('Texture request failed');
  const onError = createRecipeTextureErrorHandler(
    'environment/woodland/shared/T_Bark.png',
    'environment/woodland/root/SM_RootArch.glb',
  );

  onError(failure);
  onError(new Error('duplicate event'));

  assert.equal(reports.length, 1);
  assert.match(reports[0][0], /environment\/woodland\/shared\/T_Bark\.png/);
  assert.match(reports[0][0], /environment\/woodland\/root\/SM_RootArch\.glb/);
  assert.equal(reports[0][1], failure);
});

test('an abandoned recipe texture request does not report a later failure', t => {
  const reports = [];
  t.mock.method(console, 'error', (...args) => reports.push(args));
  const controller = new AbortController();
  const onError = createRecipeTextureErrorHandler('texture.png', 'model.glb', controller.signal);
  controller.abort();

  onError(new Error('late failure'));

  assert.equal(reports.length, 0);
});
