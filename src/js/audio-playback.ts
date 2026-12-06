let activeAudio: HTMLAudioElement | undefined;

export function playExclusive(audio: HTMLAudioElement): void {
  if (activeAudio && activeAudio !== audio) activeAudio.pause();
  activeAudio = audio;
}

export function stopActiveAudio(): void {
  const audio = activeAudio;
  activeAudio = undefined;
  audio?.pause();
}

export function releaseAudio(audio: HTMLAudioElement): void {
  if (activeAudio === audio) activeAudio = undefined;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}
