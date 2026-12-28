import { useEffect, useId, useRef, useState } from 'react';
import { ListFilter } from '../../icons.js';
import { LucideIcon } from '../LucideIcon';
import { TagBadge } from './TagBadge';
import type { TagBadgeKind } from './TagBadge';

export interface TagFilterProps {
  labels: readonly string[];
  selectedTags: ReadonlySet<string>;
  getKind?: (label: string) => TagBadgeKind | undefined;
  onChange: (selectedTags: Set<string>) => void;
}

const groups: Array<{ kind: TagBadgeKind; heading: string }> = [
  { kind: 'category', heading: 'Category' },
  { kind: 'mood', heading: 'Mood' },
  { kind: 'other', heading: 'Tags' },
];

export function TagFilter({ labels, selectedTags, getKind, onChange }: TagFilterProps) {
  const uniqueLabels = [...new Set(labels)].sort((first, second) => first.localeCompare(second));
  const labelsKey = uniqueLabels.join('\u0000');

  return (
    <TagFilterDisclosure
      key={labelsKey}
      labels={uniqueLabels}
      selectedTags={selectedTags}
      getKind={getKind}
      onChange={onChange}
    />
  );
}

function TagFilterDisclosure({ labels, selectedTags, getKind, onChange }: TagFilterProps) {
  const root = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const activeLabel = selectedTags.size
    ? `Filter by tags, ${selectedTags.size} selected`
    : 'Filter by tags';

  useEffect(() => {
    const closeIfOutside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !open) return;
      setOpen(false);
      trigger.current?.focus();
    };

    document.addEventListener('click', closeIfOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('click', closeIfOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const clear = () => onChange(new Set());

  return (
    <details
      ref={root}
      className="tag-filter"
      hidden={labels.length === 0}
      open={open}
      onToggle={event => setOpen(event.currentTarget.open)}
    >
      <summary
        ref={trigger}
        className={`tag-filter__trigger${selectedTags.size ? ' tag-filter__trigger--active' : ''}`}
        aria-label={activeLabel}
        title="Filter by tags"
      >
        <LucideIcon definition={ListFilter} />
      </summary>
      <div className="tag-filter__popup" aria-labelledby={titleId}>
        <div className="tag-filter__header">
          <span className="tag-filter__title" id={titleId}>Filter by tags</span>
          <button className="tag-filter__clear" type="button" disabled={!selectedTags.size} onClick={clear}>
            Clear all
          </button>
        </div>
        <div className="tag-filter__groups">
          {groups.map(group => {
            const groupLabels = labels.filter(label => (getKind?.(label) || 'other') === group.kind);
            if (!groupLabels.length) return null;

            return (
              <fieldset className="tag-filter__group" key={group.kind}>
                <legend>{group.heading}</legend>
                <div className="tag-filter__list">
                  {groupLabels.map(label => (
                    <label className="tag-filter__option" key={label}>
                      <input
                        type="checkbox"
                        value={label}
                        aria-label={label}
                        checked={selectedTags.has(label)}
                        onChange={event => {
                          const next = new Set(selectedTags);
                          if (event.currentTarget.checked) next.add(label);
                          else next.delete(label);
                          onChange(next);
                        }}
                      />
                      <TagBadge label={label} kind={getKind?.(label) || 'other'} />
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>
      </div>
    </details>
  );
}
