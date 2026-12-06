import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveWardrobePath } from '../src/js/wardrobe-paths.js';

test('previous wardrobe routes resolve to the reorganized items', () => {
  assert.equal(resolveWardrobePath('characters/wardrobe/jade/hair'), 'characters/wardrobe/hair/auburn-waves');
  assert.equal(resolveWardrobePath('characters/wardrobe/shaun/top/shaun_top.glb'),
    'characters/wardrobe/top/blue-camp-shirt/shaun_top.glb');
  assert.equal(resolveWardrobePath('characters/wardrobe/jade'), 'characters/wardrobe');
  assert.equal(resolveWardrobePath('characters/wardrobe/hair'), 'characters/wardrobe/hair');
});
