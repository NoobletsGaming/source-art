import { useCallback, useState } from 'react';
import type { StructuredAsset } from '../inventory-types';
import type { BrowserFolder } from '../domain/asset-index';
import { FolderControls } from '../components/FolderControls';
import type { FolderView } from '../components/FolderControls';
import { FolderListings } from '../components/listings/FolderListings';
import { Breadcrumbs } from '../components/navigation/Breadcrumbs';
import { FolderTree } from '../components/navigation/FolderTree';
import { TagFilter } from '../components/shared/TagFilter';
import { soundTagKind } from '../audio-tags';
import {
  fixtureAssetURL,
  fixtureFiles,
  fixtureFolders,
  fixtureRoot,
  guideHref,
} from './fixtures';
import type { FixtureRoute } from './fixtures';

const emptyAssetsByFolder = new Map<string, StructuredAsset>();

export interface IntegratedBrowserDemoProps {
  route: FixtureRoute;
  navigationOpen: boolean;
}

export function IntegratedBrowserDemo({ route, navigationOpen }: IntegratedBrowserDemoProps) {
  const [view, setView] = useState<FolderView>('grid');
  const routeKey = route.selectedFilePath
    ? `file:${route.selectedFilePath}`
    : `folder:${route.folderPath}`;
  const currentFolder = fixtureFolders.get(route.folderPath) ?? fixtureRoot;
  const currentPath = route.selectedFilePath ?? currentFolder.path;
  const selectedFile = route.selectedFilePath ? fixtureFiles.get(route.selectedFilePath) : undefined;
  const selectedFileStatus = selectedFile
    ? `Selected fixture: ${selectedFile.name} (${selectedFile.path})`
    : '';

  return (
    <section className="folder-controls-guide__demo" id="guide-browser-demo" aria-labelledby="browser-fixture-heading">
      <div className="folder-controls-guide__browser-heading">
        <div>
          <h3 id="browser-fixture-heading" className="folder-controls-guide__heading">Local browser fixture</h3>
          <Breadcrumbs
            id="styleguide-integrated-breadcrumbs"
            path={currentPath}
            rootName={fixtureRoot.name}
            folders={fixtureFolders}
            files={fixtureFiles}
            href={guideHref}
          />
        </div>
      </div>

      <div className="folder-controls-guide__browser">
        <aside
          className="folder-controls-guide__navigation folder-controls-guide__navigation--integrated"
          data-open={navigationOpen ? 'true' : 'false'}
          aria-label="Local browser folder tree"
        >
          <h4 className="folder-controls-guide__subheading">Folder tree</h4>
          <FolderTree
            id="styleguide-integrated-tree"
            root={fixtureRoot}
            files={fixtureFiles}
            assetsByFolder={emptyAssetsByFolder}
            currentPath={currentPath}
            activeFolderPath={currentFolder.path}
            href={guideHref}
          />
        </aside>

        <div className="folder-controls-guide__contents">
          <FixtureRouteControls
            routeKey={routeKey}
            currentFolder={currentFolder}
            selectedFileStatus={selectedFileStatus}
            view={view}
            onViewChange={setView}
          />
        </div>
      </div>

      <p className="folder-controls-guide__keyboard-help">
        Use Tab to reach controls and links. Press Enter or Space to change a view or expand a folder. Search from the page header, then use an ordinary section anchor without changing the selected fixture route.
      </p>
    </section>
  );
}

function FixtureRouteControls({
  routeKey,
  currentFolder,
  selectedFileStatus,
  view,
  onViewChange,
}: {
  routeKey: string;
  currentFolder: BrowserFolder;
  selectedFileStatus: string;
  view: FolderView;
  onViewChange: (view: FolderView) => void;
}) {
  const [filterState, setFilterState] = useState(() => ({
    routeKey,
    filter: '',
    selectedTags: new Set<string>(),
    filterStatus: '',
  }));
  if (filterState.routeKey !== routeKey) {
    // Reset route-scoped filters before committing the new fixture route.
    setFilterState({ routeKey, filter: '', selectedTags: new Set<string>(), filterStatus: '' });
  }
  const { filter, selectedTags, filterStatus } = filterState;
  const setFilter = (nextFilter: string) => {
    setFilterState(previous => previous.routeKey === routeKey
      ? { ...previous, filter: nextFilter }
      : previous);
  };
  const setSelectedTags = (nextTags: Set<string>) => {
    setFilterState(previous => previous.routeKey === routeKey
      ? { ...previous, selectedTags: nextTags }
      : previous);
  };
  const reportVisibleCount = useCallback((count: number, hasFilter: boolean) => {
    const filterStatus = hasFilter ? `${count} ${count === 1 ? 'result' : 'results'} in this folder` : '';
    setFilterState(previous => previous.routeKey === routeKey
      ? { ...previous, filterStatus }
      : previous);
  }, [routeKey]);

  return (
    <>
      <div className="folder-controls-guide__listing-toolbar">
        <div className="folder-controls-guide__toolbar">
          <FolderControls view={view} filter={filter} onViewChange={onViewChange} onFilterChange={setFilter} />
        </div>
        <TagFilter
          labels={currentFolder.files.flatMap(file => file.tags || [])}
          selectedTags={selectedTags}
          getKind={currentFolder.path === 'audio/sfx' ? soundTagKind : undefined}
          onChange={setSelectedTags}
        />
      </div>
      <p className="folder-controls__status" role="status" aria-live="polite">{filterStatus}</p>
      {selectedFileStatus && <p className="folder-controls-guide__selection" role="status">{selectedFileStatus}</p>}
      <FolderListings
        folder={currentFolder}
        view={view}
        filter={filter}
        selectedTags={selectedTags}
        href={guideHref}
        assetURL={fixtureAssetURL}
        onVisibleCountChange={reportVisibleCount}
      />
    </>
  );
}
