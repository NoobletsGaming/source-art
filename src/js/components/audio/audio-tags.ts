const moodTags = new Set(['Curious', 'Effort', 'Excited', 'Playful']);

export type AudioTagKind = 'mood' | 'category';

export function soundTagKind(tag: string): AudioTagKind {
  return moodTags.has(tag) ? 'mood' : 'category';
}
