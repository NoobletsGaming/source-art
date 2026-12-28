import { useLayoutEffect, useState } from 'react';
import { assetURL } from '../../asset-url.js';
import { isSoundEffectsRoot } from '../../domain/collection-paths';
import { stopActiveAudio } from '../audio/audio-playback';
import { soundTagKind } from '../audio/audio-tags';
import type { BrowserFolder } from '../../domain/asset-index';
import { FolderControls } from '../FolderControls';
import { FolderListings } from '../listings/FolderListings';
import { folderListingStatus, planFolderListing } from '../listings/folder-listing-layout';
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

  useLayoutEffect(() => {
    stopActiveAudio();
  }, [filter, selectedTags, view]);

  const plan = planFolderListing(folder, view, filter, selectedTags);
  const controls = (
    <div className="folder-controls" data-folder-controls>
      <div className="folder-controls__react" data-folder-controls-react>
        <FolderControls view={view} filter={filter} onViewChange={onViewChange} onFilterChange={setFilter} />
      </div>
      <div className="folder-controls__tag-filter" data-tag-filter-host>
        <TagFilter
          labels={folder.files.flatMap(file => file.tags || [])}
          selectedTags={selectedTags}
          getKind={isSoundEffectsRoot(folder.path) ? soundTagKind : undefined}
          onChange={setSelectedTags}
        />
      </div>
    </div>
  );
  const listing = (
    <FolderListings
      plan={plan}
      href={href}
      assetURL={assetURL}
    />
  );

  return (
    <AssetRouteLayout
      title={folderHeading(folder)}
      details={folderDetails(folder)}
      controls={controls}
      filterStatus={folderListingStatus(plan)}
      viewer={null}
      listing={listing}
    />
  );
}
