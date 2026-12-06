import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatAudioDuration } from '../src/js/components/audio/audio-duration.js';

test('audio duration uses unpadded minutes and padded seconds and milliseconds', () => {
  assert.equal(formatAudioDuration(0), '0:00.000');
  assert.equal(formatAudioDuration(2045), '0:02.045');
  assert.equal(formatAudioDuration(59999), '0:59.999');
  assert.equal(formatAudioDuration(60000), '1:00.000');
  assert.equal(formatAudioDuration(602005), '10:02.005');
});
