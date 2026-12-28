import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  claimActiveAudio,
  ownsActiveAudio,
  releaseAudio,
  stopActiveAudio,
} from '../src/js/components/audio/audio-playback.ts';

interface AudioStub extends Pick<HTMLAudioElement, 'pause' | 'removeAttribute' | 'load'> {
  pauseCalls: number;
  removedAttributes: string[];
  loadCalls: number;
}

function makeAudio(): AudioStub {
  return {
    pauseCalls: 0,
    removedAttributes: [],
    loadCalls: 0,
    pause(this: AudioStub) {
      this.pauseCalls += 1;
    },
    removeAttribute(this: AudioStub, name: string) {
      this.removedAttributes.push(name);
    },
    load(this: AudioStub) {
      this.loadCalls += 1;
    },
  };
}

function asAudioElement(audio: AudioStub): HTMLAudioElement {
  // The production helpers only need the methods in AudioStub in these Node tests.
  return audio as unknown as HTMLAudioElement;
}

test('claimActiveAudio pauses the previous owner and stop releases the current owner', (t: TestContext) => {
  t.after(stopActiveAudio);
  const first = makeAudio();
  const second = makeAudio();

  claimActiveAudio(asAudioElement(first));
  assert.equal(ownsActiveAudio(asAudioElement(first)), true);

  claimActiveAudio(asAudioElement(second));
  assert.equal(first.pauseCalls, 1);
  assert.equal(ownsActiveAudio(asAudioElement(first)), false);
  assert.equal(ownsActiveAudio(asAudioElement(second)), true);

  stopActiveAudio();
  assert.equal(second.pauseCalls, 1);
  assert.equal(ownsActiveAudio(asAudioElement(second)), false);
});

test('releaseAudio clears its owner and releases the media source', (t: TestContext) => {
  t.after(stopActiveAudio);
  const audio = makeAudio();

  claimActiveAudio(asAudioElement(audio));
  releaseAudio(asAudioElement(audio));

  assert.equal(ownsActiveAudio(asAudioElement(audio)), false);
  assert.equal(audio.pauseCalls, 1);
  assert.deepEqual(audio.removedAttributes, ['src']);
  assert.equal(audio.loadCalls, 1);
});
