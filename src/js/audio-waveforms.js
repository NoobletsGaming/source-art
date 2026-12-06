function abortError(reason) {
  if (reason instanceof Error) return reason;
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

export function extractWaveformPeaks(audioBuffer, peakCount = 200) {
  if (!Number.isInteger(peakCount) || peakCount <= 0) {
    throw new RangeError('Waveform peak count must be a positive integer.');
  }

  const peaks = new Float32Array(peakCount);
  for (let channel = 0; channel < audioBuffer.numberOfChannels; channel += 1) {
    const samples = audioBuffer.getChannelData(channel);
    for (let index = 0; index < peaks.length; index += 1) {
      const start = Math.floor(index * samples.length / peaks.length);
      const end = Math.floor((index + 1) * samples.length / peaks.length);
      for (let sample = start; sample < end; sample += 1) {
        peaks[index] = Math.max(peaks[index], Math.abs(samples[sample]));
      }
    }
  }
  return peaks;
}

async function decodeWaveform(url, signal, fetchAudio, createAudioContext) {
  const response = await fetchAudio(url, { signal });
  if (signal.aborted) throw abortError(signal.reason);
  if (!response.ok) throw new Error('Unable to load audio');
  const data = await response.arrayBuffer();
  if (signal.aborted) throw abortError(signal.reason);

  const audioContext = createAudioContext();
  let closePromise;
  const closeAudioContext = () => {
    if (!closePromise) {
      closePromise = Promise.resolve()
        .then(() => audioContext.close())
        .catch(error => {
          console.error('Unable to close waveform audio context', error);
        });
    }
    return closePromise;
  };
  const closeWhenAborted = () => {
    closeAudioContext().catch(() => {});
  };
  signal.addEventListener('abort', closeWhenAborted, { once: true });

  try {
    if (signal.aborted) throw abortError(signal.reason);
    const audioBuffer = await audioContext.decodeAudioData(data);
    if (signal.aborted) throw abortError(signal.reason);
    return extractWaveformPeaks(audioBuffer);
  } finally {
    signal.removeEventListener('abort', closeWhenAborted);
    await closeAudioContext();
  }
}

export function createWaveformLoader({
  fetchAudio = globalThis.fetch,
  createAudioContext = () => new AudioContext(),
} = {}) {
  const cache = new Map();

  function subscribe(entry, signal) {
    return new Promise((resolve, reject) => {
      entry.consumers += 1;
      let released = false;

      const release = () => {
        if (released) return false;
        released = true;
        signal?.removeEventListener('abort', cancel);
        entry.consumers -= 1;
        if (entry.consumers === 0 && !entry.settled) {
          if (cache.get(entry.url) === entry) cache.delete(entry.url);
          entry.controller.abort();
        }
        return true;
      };

      const cancel = () => {
        if (release()) reject(abortError(signal?.reason));
      };

      entry.promise.then(value => {
        if (release()) resolve(value);
      }, error => {
        if (release()) reject(error);
      });

      if (signal) {
        signal.addEventListener('abort', cancel, { once: true });
        if (signal.aborted) cancel();
      }
    });
  }

  function loadWaveform(url, { signal } = {}) {
    if (signal?.aborted) return Promise.reject(abortError(signal.reason));

    let entry = cache.get(url);
    if (!entry) {
      const controller = new AbortController();
      entry = {
        url,
        controller,
        consumers: 0,
        settled: false,
        promise: undefined,
      };
      entry.promise = decodeWaveform(url, controller.signal, fetchAudio, createAudioContext).then(value => {
        entry.settled = true;
        return value;
      }, error => {
        entry.settled = true;
        if (cache.get(url) === entry) cache.delete(url);
        throw error;
      });
      cache.set(url, entry);
    }

    return subscribe(entry, signal);
  }

  return { loadWaveform };
}

const defaultLoader = createWaveformLoader();

/**
 * Loads shared waveform peaks for an audio URL.
 * Aborting detaches this consumer and only cancels work with no active consumers.
 * @param {string} url
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<Float32Array>}
 */
export function loadWaveform(url, options = {}) {
  return defaultLoader.loadWaveform(url, options);
}
