import { LucideIcon } from '../LucideIcon';
import { Smile, Tag } from '../../icons.js';

export type TagBadgeKind = 'mood' | 'category' | 'other';

export interface TagBadgeProps {
  label: string;
  kind?: TagBadgeKind;
}

export function TagBadge({ label, kind }: TagBadgeProps) {
  const color = [...label].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 4;

  return (
    <span className={`tag tag--${color}`}>
      <LucideIcon definition={kind === 'mood' ? Smile : Tag} className="tag__icon" />
      {label}
    </span>
  );
}
