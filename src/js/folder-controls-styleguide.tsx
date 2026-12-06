import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StructuredAsset } from './inventory-types';
import { Search } from './icons.js';
import { mountTheme } from './theme.js';
import { FolderControls } from './components/FolderControls';
import { LucideIcon } from './components/LucideIcon';
import { FolderListings } from './components/listings/FolderListings';
import type { BrowserFile, BrowserFolder, FolderView } from './components/listings/FolderListings';
import { Breadcrumbs } from './components/navigation/Breadcrumbs';
import { FolderTree } from './components/navigation/FolderTree';
import { SpotlightSearch } from './components/navigation/SpotlightSearch';
import '../scss/styleguide.scss';

interface FixtureRoute {
  folderPath: string;
  selectedFilePath?: string;
}

const arrangementFiles: BrowserFile[] = [
  {
    path: 'concepts/meadow-studies/flower-arches/bellflower-arch.svg',
    filename: 'bellflower-arch.svg',
    name: 'Bellflower arch',
    type: 'svg',
    id: 'concept.bellflower-arch',
    tags: ['Flora', 'Blue'],
  },
  {
    path: 'concepts/meadow-studies/flower-arches/clover-curve.svg',
    filename: 'clover-curve.svg',
    name: 'Clover curve',
    type: 'svg',
    id: 'concept.clover-curve',
    tags: ['Flora', 'Green'],
  },
  {
    path: 'concepts/meadow-studies/flower-arches/morning-light.svg',
    filename: 'morning-light.svg',
    name: 'Morning light',
    type: 'svg',
    id: 'concept.morning-light',
    tags: ['Light', 'Reference'],
  },
];

const meadowStudies: BrowserFolder = {
  path: 'concepts/meadow-studies',
  name: 'Meadow studies',
  metadata: {
    icon: 'flower',
    cover_image: 'concepts/meadow-studies/bellflower-study.svg',
  },
  files: [
    {
      path: 'concepts/meadow-studies/bellflower-study.svg',
      filename: 'bellflower-study.svg',
      name: 'Bellflower study',
      type: 'svg',
      id: 'concept.bellflower-study',
      tags: ['Flora', 'Blue'],
    },
    {
      path: 'concepts/meadow-studies/moss-texture.png',
      filename: 'moss-texture.png',
      name: 'Moss texture',
      type: 'png',
      id: 'texture.moss-texture',
      tags: ['Texture', 'Green'],
    },
    {
      path: 'concepts/meadow-studies/woodland-light.svg',
      filename: 'woodland-light.svg',
      name: 'Woodland light',
      type: 'svg',
      id: 'concept.woodland-light',
      tags: ['Light', 'Reference'],
    },
    {
      path: 'concepts/meadow-studies/field-notes.md',
      filename: 'field-notes.md',
      name: 'Field notes',
      type: 'md',
      id: 'notes.field-observations',
      tags: ['Reference', 'Notes'],
    },
  ],
  folders: [
    {
      path: 'concepts/meadow-studies/flower-arches',
      name: 'Flower arches',
      metadata: { icon: 'flower', cover_image: arrangementFiles[0].path },
      files: arrangementFiles,
      folders: [],
    },
  ],
};

const conceptsFolder: BrowserFolder = {
  path: 'concepts',
  name: 'Concepts',
  metadata: { icon: 'concepts' },
  files: [],
  folders: [meadowStudies],
};

const environmentFolder: BrowserFolder = {
  path: 'environment',
  name: 'Environment',
  metadata: { icon: 'environment' },
  files: [],
  folders: [
    {
      path: 'environment/woodland',
      name: 'Woodland',
      metadata: { icon: 'trees', cover_image: 'concepts/meadow-studies/moss-texture.png' },
      files: [],
      folders: [],
    },
  ],
};

const fixtureRoot: BrowserFolder = {
  path: '',
  name: 'Source art',
  files: [],
  folders: [conceptsFolder, environmentFolder],
};

const fixtureFolders = new Map<string, BrowserFolder>();
const fixtureFiles = new Map<string, BrowserFile>();

function indexFixture(folder: BrowserFolder) {
  fixtureFolders.set(folder.path, folder);
  folder.files.forEach(file => fixtureFiles.set(file.path, file));
  folder.folders.forEach(indexFixture);
}

indexFixture(fixtureRoot);

const publicArtwork = new Map<string, string>([
  ['concepts/meadow-studies/bellflower-study.svg', 'phase1/blossom.svg'],
  ['concepts/meadow-studies/moss-texture.png', 'textures/parchment.png'],
  ['concepts/meadow-studies/woodland-light.svg', 'strawberry.svg'],
  ['concepts/meadow-studies/flower-arches/bellflower-arch.svg', 'phase1/blossom.svg'],
  ['concepts/meadow-studies/flower-arches/clover-curve.svg', 'textures/parchment.png'],
  ['concepts/meadow-studies/flower-arches/morning-light.svg', 'branding/strawberry-hollow-wordmark-dark.svg'],
]);

const defaultRoute: FixtureRoute = { folderPath: 'concepts/meadow-studies' };
const emptyTags = new Set<string>();
const noAudioPlayer = () => document.createElement('div');

function fixtureRouteForPath(path: string): FixtureRoute {
  if (fixtureFolders.has(path)) return { folderPath: path };
  if (fixtureFiles.has(path)) {
    const folderPath = path.split('/').slice(0, -1).join('/');
    return { folderPath: fixtureFolders.has(folderPath) ? folderPath : '', selectedFilePath: path };
  }
  return defaultRoute;
}

function routeFromHash(hash: string): FixtureRoute | undefined {
  const prefix = '#guide/';
  if (!hash.startsWith(prefix)) return undefined;
  try {
    return fixtureRouteForPath(decodeURIComponent(hash.slice(prefix.length)));
  } catch {
    return defaultRoute;
  }
}

function guideHref(path: string) {
  return `#guide/${encodeURIComponent(path)}`;
}

function fixtureAssetURL(path: string) {
  const publicPath = publicArtwork.get(path) ?? 'format-icons/blender.svg';
  return `${import.meta.env.BASE_URL}${publicPath}`;
}

function ComponentStyleguide() {
  const [route, setRoute] = useState<FixtureRoute>(() => routeFromHash(window.location.hash) ?? defaultRoute);
  const [view, setView] = useState<FolderView>('grid');
  const [filter, setFilter] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const searchOpener = useRef<HTMLElement>(null);
  const currentFolder = fixtureFolders.get(route.folderPath) ?? fixtureRoot;
  const currentPath = route.selectedFilePath ?? currentFolder.path;
  const selectedFile = route.selectedFilePath ? fixtureFiles.get(route.selectedFilePath) : undefined;

  useEffect(() => {
    const updateRoute = () => {
      const nextRoute = routeFromHash(window.location.hash);
      setRoute(nextRoute ?? defaultRoute);
    };
    window.addEventListener('hashchange', updateRoute);
    return () => window.removeEventListener('hashchange', updateRoute);
  }, []);

  useEffect(() => {
    setFilter('');
  }, [route.folderPath]);

  const reportVisibleCount = useCallback((count: number, hasFilter: boolean) => {
    setFilterStatus(hasFilter ? `${count} ${count === 1 ? 'result' : 'results'} in this folder` : '');
  }, []);

  const isHidden = useCallback((item: BrowserFile | BrowserFolder) => {
    const parts = item.path.split('/');
    return parts.some((_, index) =>
      fixtureFolders.get(parts.slice(0, index + 1).join('/'))?.metadata?.hidden);
  }, []);

  function openSearch() {
    const active = document.activeElement;
    searchOpener.current = active instanceof HTMLElement ? active : searchTrigger.current;
    setSearchOpen(true);
  }

  const selectedFileStatus = selectedFile
    ? `Selected fixture: ${selectedFile.name} (${selectedFile.path})`
    : '';

  return (
    <section className="folder-controls-guide__demo" id="guide-browser-demo" aria-labelledby="browser-fixture-heading">
      <div className="folder-controls-guide__browser-heading">
        <div>
          <h2 id="browser-fixture-heading" className="folder-controls-guide__heading">Local browser fixture</h2>
          <Breadcrumbs
            path={currentPath}
            rootName={fixtureRoot.name}
            folders={fixtureFolders}
            files={fixtureFiles}
            href={guideHref}
          />
        </div>
        <button
          ref={searchTrigger}
          className="site-header__search folder-controls-guide__search"
          type="button"
          aria-label="Search fixtures"
          aria-haspopup="dialog"
          aria-controls="asset-search"
          onClick={openSearch}
        >
          <LucideIcon definition={Search} className="site-header__search-icon" />
          <span>Search fixtures</span>
        </button>
      </div>

      <div className="folder-controls-guide__browser">
        <aside className="folder-controls-guide__navigation" aria-labelledby="fixture-tree-heading">
          <h3 id="fixture-tree-heading" className="folder-controls-guide__subheading">Folder tree</h3>
          <FolderTree
            root={fixtureRoot}
            folders={fixtureFolders}
            files={fixtureFiles}
            assetsByFolder={new Map<string, StructuredAsset>()}
            currentPath={currentPath}
            activeFolderPath={currentFolder.path}
            href={guideHref}
          />
        </aside>

        <div className="folder-controls-guide__contents">
          <div className="folder-controls-guide__toolbar">
            <FolderControls
              view={view}
              filter={filter}
              onViewChange={setView}
              onFilterChange={setFilter}
            />
          </div>
          <p className="folder-controls__status" role="status" aria-live="polite">{filterStatus}</p>
          {selectedFileStatus && <p className="folder-controls-guide__selection" role="status">{selectedFileStatus}</p>}
          <FolderListings
            folder={currentFolder}
            view={view}
            filter={filter}
            selectedTags={emptyTags}
            href={guideHref}
            assetURL={fixtureAssetURL}
            onVisibleCountChange={reportVisibleCount}
            renderAudioPlayer={noAudioPlayer}
          />
        </div>
      </div>

      <p className="folder-controls-guide__keyboard-help">
        Use Tab to reach the controls and links. Use Enter or Space to change the view or expand a folder. Filter with “bellflower” or try “nothing-here” to see the empty state. Use the page theme control to compare light and dark themes.
      </p>

      <SpotlightSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        folders={fixtureFolders}
        files={fixtureFiles}
        href={guideHref}
        isHidden={isHidden}
        triggerRef={searchTrigger}
        openerRef={searchOpener}
      />
    </section>
  );
}

const themeToggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
if (themeToggle) mountTheme(themeToggle);

const mount = document.querySelector<HTMLElement>('[data-folder-controls-styleguide]');
if (mount) createRoot(mount).render(<ComponentStyleguide />);
