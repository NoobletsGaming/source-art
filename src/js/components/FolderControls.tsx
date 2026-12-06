import { useId } from 'react';
import { LayoutGrid, List, Search } from '../icons.js';
import { LucideIcon } from './LucideIcon';

export type FolderView = 'grid' | 'list';

export interface FolderControlsProps {
  view: FolderView;
  filter: string;
  onViewChange: (view: FolderView) => void;
  onFilterChange: (filter: string) => void;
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
          <LucideIcon definition={LayoutGrid} className="folder-controls__icon" />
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
          <LucideIcon definition={List} className="folder-controls__icon" />
        </button>
      </div>
      <label className="folder-controls__filter" htmlFor={filterId}>
        <span className="folder-controls__filter-label">Filter in this folder</span>
        <LucideIcon definition={Search} className="folder-controls__filter-icon" />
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
