import assert from 'node:assert/strict';
import test from 'node:test';
import {
  claimActiveAudio,
  ownsActiveAudio,
  releaseAudio,
  stopActiveAudio,
} from '../src/js/audio-playback.ts';

function makeAudio() {
  return {
    pauseCalls: 0,
    removedAttributes: [],
    loadCalls: 0,
    pause() {
      this.pauseCalls += 1;
    },
    removeAttribute(name) {
      this.removedAttributes.push(name);
    },
    load() {
      this.loadCalls += 1;
    },
  };
}

test('claimActiveAudio pauses the previous owner and stop releases the current owner', t => {
  t.after(stopActiveAudio);
  const first = makeAudio();
  const second = makeAudio();

  claimActiveAudio(first);
  assert.equal(ownsActiveAudio(first), true);

  claimActiveAudio(second);
  assert.equal(first.pauseCalls, 1);
  assert.equal(ownsActiveAudio(first), false);
  assert.equal(ownsActiveAudio(second), true);

  stopActiveAudio();
  assert.equal(second.pauseCalls, 1);
  assert.equal(ownsActiveAudio(second), false);
});

test('releaseAudio clears its owner and releases the media source', t => {
  t.after(stopActiveAudio);
  const audio = makeAudio();

  claimActiveAudio(audio);
  releaseAudio(audio);

  assert.equal(ownsActiveAudio(audio), false);
  assert.equal(audio.pauseCalls, 1);
  assert.deepEqual(audio.removedAttributes, ['src']);
  assert.equal(audio.loadCalls, 1);
});
