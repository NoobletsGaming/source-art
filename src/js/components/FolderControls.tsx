import { useId, useLayoutEffect, useRef } from 'react';
import type { IconNode } from 'lucide';
import { createIcon, LayoutGrid, List, Search } from '../icons.js';

export type FolderView = 'grid' | 'list';

export interface FolderControlsProps {
  view: FolderView;
  filter: string;
  onViewChange: (view: FolderView) => void;
  onFilterChange: (filter: string) => void;
}

interface DecorativeIconProps {
  definition: IconNode;
  className?: string;
}

function DecorativeIcon({ definition, className }: DecorativeIconProps) {
  const host = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    host.current?.replaceChildren(createIcon(definition, className));
  }, [definition, className]);

  return <span ref={host} aria-hidden="true" />;
}

export function FolderControls({ view, filter, onViewChange, onFilterChange }: FolderControlsProps) {
  const filterId = useId();

  return (
    <>
      <div className="folder-controls__views" role="group" aria-label="Folder view">
        <button
          className="folder-controls__view"
          type="button"
          data-view="grid"
          aria-label="Grid view"
          aria-pressed={view === 'grid'}
          title="Grid view"
          onClick={() => onViewChange('grid')}
        >
          <DecorativeIcon definition={LayoutGrid} className="folder-controls__icon" />
        </button>
        <button
          className="folder-controls__view"
          type="button"
          data-view="list"
          aria-label="List view"
          aria-pressed={view === 'list'}
          title="List view"
          onClick={() => onViewChange('list')}
        >
          <DecorativeIcon definition={List} className="folder-controls__icon" />
        </button>
      </div>
      <label className="folder-controls__filter" htmlFor={filterId}>
        <span className="folder-controls__filter-label">Filter in this folder</span>
        <DecorativeIcon definition={Search} className="folder-controls__filter-icon" />
        <input
          id={filterId}
          type="search"
          data-folder-filter
          aria-label="Filter in this folder"
          placeholder="Filter in this folder"
          autoComplete="off"
          value={filter}
          onChange={event => onFilterChange(event.currentTarget.value)}
        />
      </label>
    </>
  );
}
