const durations = new Map();

export function readAudioDuration(url) {
  if (!durations.has(url)) {
    const request = new Promise(resolve => {
      const audio = new Audio();
      audio.preload = 'metadata';

      const finish = duration => {
        audio.onloadedmetadata = null;
        audio.onerror = null;
        audio.removeAttribute('src');
        audio.load();
        resolve(duration);
      };
      audio.onloadedmetadata = () => {
        const milliseconds = Math.round(audio.duration * 1000);
        finish(Number.isSafeInteger(milliseconds) && milliseconds >= 0 ? milliseconds : null);
      };
      audio.onerror = () => finish(null);
      audio.src = url;
    }).then(duration => {
      if (duration === null) durations.delete(url);
      return duration;
    });
    durations.set(url, request);
  }
  return durations.get(url);
}

export function formatAudioDuration(milliseconds) {
  const minutes = Math.floor(milliseconds / 60000);
  const seconds = String(Math.floor(milliseconds / 1000) % 60).padStart(2, '0');
  const fraction = String(milliseconds % 1000).padStart(3, '0');
  return `${minutes}:${seconds}.${fraction}`;
}
