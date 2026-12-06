import { useCallback, useLayoutEffect, useState } from 'react';
import { assetURL } from '../../asset-url.js';
import { stopActiveAudio } from '../../audio-playback';
import { soundTagKind } from '../../audio-tags';
import type { BrowserFolder } from '../../domain/asset-index';
import { FolderControls } from '../FolderControls';
import { FolderListings } from '../listings/FolderListings';
import { TagFilter } from '../shared/TagFilter';
import { AssetRouteLayout, folderDetails, folderHeading } from './AssetRouteLayout';

export interface FolderRouteProps {
  folder: BrowserFolder;
  href: (path: string) => string;
  view: 'grid' | 'list';
  onViewChange: (view: 'grid' | 'list') => void;
}

export function FolderRoute({ folder, href, view, onViewChange }: FolderRouteProps) {
  const [filter, setFilter] = useState('');
  const [selectedTags, setSelectedTags] = useState<Set<string>>(() => new Set());
  const [filterStatus, setFilterStatus] = useState('');

  useLayoutEffect(() => {
    stopActiveAudio();
  }, [filter, selectedTags, view]);

  const reportVisibleCount = useCallback((count: number, hasFilter: boolean) => {
    setFilterStatus(hasFilter ? `${count} ${count === 1 ? 'result' : 'results'} in this folder` : '');
  }, []);
  const controls = (
    <div className="folder-controls" data-folder-controls>
      <div className="folder-controls__react" data-folder-controls-react>
        <FolderControls view={view} filter={filter} onViewChange={onViewChange} onFilterChange={setFilter} />
      </div>
      <div className="folder-controls__tag-filter" data-tag-filter-host>
        <TagFilter
          labels={folder.files.flatMap(file => file.tags || [])}
          selectedTags={selectedTags}
          getKind={folder.path === 'audio/sfx' ? soundTagKind : undefined}
          onChange={setSelectedTags}
        />
      </div>
    </div>
  );
  const listing = (
    <FolderListings
      folder={folder}
      view={view}
      filter={filter}
      selectedTags={selectedTags}
      href={href}
      assetURL={assetURL}
      onVisibleCountChange={reportVisibleCount}
    />
  );

  return (
    <AssetRouteLayout
      title={folderHeading(folder)}
      details={folderDetails(folder)}
      controls={controls}
      filterStatus={filterStatus}
      viewer={null}
      listing={listing}
    />
  );
}
