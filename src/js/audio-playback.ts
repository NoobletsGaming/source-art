let activeAudio: HTMLAudioElement | undefined;

export function claimActiveAudio(audio: HTMLAudioElement): void {
  const previousAudio = activeAudio;
  activeAudio = audio;
  if (previousAudio && previousAudio !== audio) previousAudio.pause();
}

export function ownsActiveAudio(audio: HTMLAudioElement): boolean {
  return activeAudio === audio;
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
