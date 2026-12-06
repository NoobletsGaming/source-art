import assert from 'node:assert/strict';
import test from 'node:test';
import { createWaveformLoader, extractWaveformPeaks } from '../src/js/components/audio/audio-waveforms.js';

const url = '/fixtures/meadow-loop.wav';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function audioBuffer(channels) {
  return {
    numberOfChannels: channels.length,
    getChannelData: index => channels[index],
  };
}

function response() {
  return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
}

function contextFor(buffer, onClose = () => {}) {
  return {
    decodeAudioData: async () => buffer,
    close: async () => onClose(),
  };
}

test('extracts 200 absolute maximum peaks across all channels', () => {
  const firstChannel = new Float32Array(400);
  const secondChannel = new Float32Array(400);
  firstChannel[0] = 0.25;
  firstChannel[1] = -0.875;
  firstChannel[200] = 0.25;
  secondChannel[1] = -0.5;
  secondChannel[399] = 0.75;

  const peaks = extractWaveformPeaks(audioBuffer([firstChannel, secondChannel]));

  assert.equal(peaks.length, 200);
  assert.equal(peaks[0], 0.875);
  assert.equal(peaks[100], 0.25);
  assert.equal(peaks[199], 0.75);
});

test('shares an in-flight decode and caches its successful peaks', async () => {
  const fetchGate = deferred();
  let fetchCalls = 0;
  let decodeCalls = 0;
  let closeCalls = 0;
  const peaks = new Float32Array(400);
  peaks[0] = 0.625;
  const loader = createWaveformLoader({
    fetchAudio: async () => {
      fetchCalls += 1;
      return fetchGate.promise;
    },
    createAudioContext: () => ({
      decodeAudioData: async () => {
        decodeCalls += 1;
        return audioBuffer([peaks]);
      },
      close: async () => { closeCalls += 1; },
    }),
  });

  const first = loader.loadWaveform(url);
  const second = loader.loadWaveform(url);
  assert.equal(fetchCalls, 1);
  fetchGate.resolve(response());
  const [firstPeaks, secondPeaks] = await Promise.all([first, second]);
  const cachedPeaks = await loader.loadWaveform(url);

  assert.strictEqual(firstPeaks, secondPeaks);
  assert.strictEqual(firstPeaks, cachedPeaks);
  assert.equal(firstPeaks.length, 200);
  assert.equal(firstPeaks[0], 0.625);
  assert.equal(fetchCalls, 1);
  assert.equal(decodeCalls, 1);
  assert.equal(closeCalls, 1);
});

test('aborting one consumer leaves a shared request available to others', async () => {
  const fetchGate = deferred();
  const controller = new AbortController();
  let requestSignal;
  let closeCalls = 0;
  const loader = createWaveformLoader({
    fetchAudio: async (_url, { signal }) => {
      requestSignal = signal;
      return fetchGate.promise;
    },
    createAudioContext: () => contextFor(audioBuffer([new Float32Array(400).fill(0.375)]), () => {
      closeCalls += 1;
    }),
  });

  const cancelled = loader.loadWaveform(url, { signal: controller.signal });
  const surviving = loader.loadWaveform(url);
  controller.abort();

  await assert.rejects(cancelled, { name: 'AbortError' });
  assert.equal(requestSignal.aborted, false);
  fetchGate.resolve(response());
  const peaks = await surviving;

  assert.equal(peaks[0], 0.375);
  assert.equal(requestSignal.aborted, false);
  assert.equal(closeCalls, 1);
});

test('last-consumer abort closes decode once and allows an immediate same-URL retry', async () => {
  const decodeStarted = deferred();
  const lateDecode = deferred();
  const firstContextClosed = deferred();
  let fetchCalls = 0;
  let firstRequestSignal;
  let firstCloseCalls = 0;
  let secondCloseCalls = 0;
  let contextCalls = 0;
  const loader = createWaveformLoader({
    fetchAudio: async (_url, { signal }) => {
      fetchCalls += 1;
      if (fetchCalls === 1) firstRequestSignal = signal;
      return response();
    },
    createAudioContext: () => {
      contextCalls += 1;
      if (contextCalls === 1) {
        return {
          decodeAudioData: () => {
            decodeStarted.resolve();
            return lateDecode.promise;
          },
          close: async () => {
            firstCloseCalls += 1;
            firstContextClosed.resolve();
          },
        };
      }
      return contextFor(audioBuffer([new Float32Array(400).fill(0.625)]), () => {
        secondCloseCalls += 1;
      });
    },
  });

  const controller = new AbortController();
  const cancelled = loader.loadWaveform(url, { signal: controller.signal });
  await decodeStarted.promise;
  controller.abort();
  await assert.rejects(cancelled, { name: 'AbortError' });
  await firstContextClosed.promise;
  assert.equal(firstRequestSignal.aborted, true);
  assert.equal(firstCloseCalls, 1);

  const retryPeaks = await loader.loadWaveform(url);
  assert.equal(retryPeaks[0], 0.625);
  assert.equal(fetchCalls, 2);

  lateDecode.resolve(audioBuffer([new Float32Array(400).fill(0.875)]));
  await new Promise(resolve => setImmediate(resolve));
  const cachedPeaks = await loader.loadWaveform(url);

  assert.strictEqual(cachedPeaks, retryPeaks);
  assert.equal(cachedPeaks[0], 0.625);
  assert.equal(fetchCalls, 2);
  assert.equal(firstCloseCalls, 1);
  assert.equal(secondCloseCalls, 1);
});

test('removes a failed request so the same URL can retry', async () => {
  let fetchCalls = 0;
  let closeCalls = 0;
  const loader = createWaveformLoader({
    fetchAudio: async () => {
      fetchCalls += 1;
      return fetchCalls === 1 ? { ok: false } : response();
    },
    createAudioContext: () => contextFor(audioBuffer([new Float32Array(400).fill(0.25)]), () => {
      closeCalls += 1;
    }),
  });

  await assert.rejects(loader.loadWaveform(url), /Unable to load audio/);
  const peaks = await loader.loadWaveform(url);

  assert.equal(peaks[0], 0.25);
  assert.equal(fetchCalls, 2);
  assert.equal(closeCalls, 1);
});

test('context close failure is reported without masking decoded peaks', async t => {
  const peaks = new Float32Array(400).fill(0.5);
  const closeError = new Error('context close failed');
  const logged = [];
  let closeCalls = 0;
  t.mock.method(console, 'error', (...args) => logged.push(args));
  const loader = createWaveformLoader({
    fetchAudio: async () => response(),
    createAudioContext: () => contextFor(audioBuffer([peaks]), () => {
      closeCalls += 1;
      throw closeError;
    }),
  });

  const decodedPeaks = await loader.loadWaveform(url);

  assert.equal(decodedPeaks[0], 0.5);
  assert.equal(closeCalls, 1);
  assert.deepEqual(logged, [['Unable to close waveform audio context', closeError]]);
});

test('context close failure does not replace the original decode error', async t => {
  const decodeError = new Error('audio decode failed');
  const closeError = new Error('context close failed');
  const logged = [];
  let closeCalls = 0;
  t.mock.method(console, 'error', (...args) => logged.push(args));
  const loader = createWaveformLoader({
    fetchAudio: async () => response(),
    createAudioContext: () => ({
      decodeAudioData: async () => { throw decodeError; },
      close: async () => {
        closeCalls += 1;
        throw closeError;
      },
    }),
  });

  await assert.rejects(loader.loadWaveform(url), error => error === decodeError);

  assert.equal(closeCalls, 1);
  assert.deepEqual(logged, [['Unable to close waveform audio context', closeError]]);
});
