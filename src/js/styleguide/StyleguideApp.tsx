import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { StructuredAsset } from '../inventory-types';
import { soundTagKind } from '../audio-tags';
import { isHiddenAssetPath } from '../domain/asset-index';
import { mountTheme } from '../theme.js';
import { FolderControls } from '../components/FolderControls';
import type { FolderView } from '../components/FolderControls';
import { AudioPlayer } from '../components/audio/AudioPlayer';
import { AssetCard } from '../components/listings/AssetCard';
import { FileRow } from '../components/listings/FileRow';
import { FolderCard, FolderContactSheet } from '../components/listings/FolderCard';
import { FolderRow } from '../components/listings/FolderRow';
import { Breadcrumbs } from '../components/navigation/Breadcrumbs';
import { FolderTree } from '../components/navigation/FolderTree';
import { SiteHeader } from '../components/navigation/SiteHeader';
import { SpotlightSearch } from '../components/navigation/SpotlightSearch';
import { AssetDownloadLink } from '../components/shared/AssetDownloadLink';
import { AssetHeading } from '../components/shared/AssetHeading';
import { TagBadge } from '../components/shared/TagBadge';
import { TagFilter } from '../components/shared/TagFilter';
import { FolderListings } from '../components/listings/FolderListings';
import {
  chimeFile,
  defaultFixtureRoute,
  fieldKitFolder,
  fieldNotesFile,
  fixtureAssetURL,
  fixtureFiles,
  fixtureFolders,
  fixtureRoot,
  guideHref,
  meadowStudies,
  routeFromHash,
  soundEffectsFolder,
  woodlandFolder,
} from './fixtures';
import type { FixtureRoute } from './fixtures';
import { IntegratedBrowserDemo } from './IntegratedBrowserDemo';

const emptyAssetsByFolder = new Map<string, StructuredAsset>();
const styleguideTagLabels = ['Flora', 'Playful', 'Reference'];

function GuideSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="folder-controls-guide__section" id={id} aria-labelledby={`${id}-heading`}>
      <header className="folder-controls-guide__section-header">
        <h2 id={`${id}-heading`}>{title}</h2>
        <p className="folder-controls-guide__section-description">{description}</p>
      </header>
      {children}
    </section>
  );
}

function ButtonControlSample() {
  const [view, setView] = useState<FolderView>('grid');
  const [filter, setFilter] = useState('');
  const [selectedTags, setSelectedTags] = useState<Set<string>>(() => new Set());

  return (
    <div className="folder-controls-guide__samples">
      <div className="folder-controls-guide__sample">
        <h3 className="folder-controls-guide__listing-title">View and tag controls</h3>
        <div className="folder-controls-guide__toolbar">
          <FolderControls view={view} filter={filter} onViewChange={setView} onFilterChange={setFilter} />
        </div>
        <div className="folder-controls-guide__button-row">
          <TagFilter
            labels={styleguideTagLabels}
            selectedTags={selectedTags}
            getKind={soundTagKind}
            onChange={setSelectedTags}
          />
          <p className="folder-controls-guide__sample-copy">
            The tag filter opens in place. Clear all is disabled until a tag is selected; grid and list expose their pressed state.
          </p>
        </div>
        <p className="folder-controls-guide__button-notes" role="status" aria-live="polite">
          {view === 'grid' ? 'Grid view selected.' : 'List view selected.'}
        </p>
      </div>
      <div className="folder-controls-guide__sample">
        <h3 className="folder-controls-guide__listing-title">Playback</h3>
        <p className="folder-controls-guide__sample-copy">Play or seek the short local chime fixture.</p>
        <AudioPlayer file={chimeFile} display="card" assetURL={fixtureAssetURL} />
      </div>
    </div>
  );
}

function FolderListingDemo({
  title,
  folder,
  initialFilter = '',
}: {
  title: string;
  folder: typeof meadowStudies;
  initialFilter?: string;
}) {
  const [view, setView] = useState<FolderView>('grid');
  const [filter, setFilter] = useState(initialFilter);
  const [selectedTags, setSelectedTags] = useState<Set<string>>(() => new Set());
  const [filterStatus, setFilterStatus] = useState('');
  const reportVisibleCount = useCallback((count: number, hasFilter: boolean) => {
    setFilterStatus(hasFilter ? `${count} ${count === 1 ? 'result' : 'results'} in this folder` : '');
  }, []);
  const labels = [...new Set(folder.files.flatMap(file => file.tags || []))];

  return (
    <section className="folder-controls-guide__listing-demo" aria-label={title}>
      <h3 className="folder-controls-guide__listing-title">{title}</h3>
      <div className="folder-controls-guide__listing-toolbar">
        <div className="folder-controls-guide__toolbar">
          <FolderControls view={view} filter={filter} onViewChange={setView} onFilterChange={setFilter} />
        </div>
        <TagFilter
          labels={labels}
          selectedTags={selectedTags}
          getKind={soundTagKind}
          onChange={setSelectedTags}
        />
      </div>
      <p className="folder-controls-guide__listing-status folder-controls__status" role="status" aria-live="polite">
        {filterStatus}
      </p>
      <FolderListings
        folder={folder}
        view={view}
        filter={filter}
        selectedTags={selectedTags}
        href={guideHref}
        assetURL={fixtureAssetURL}
        onVisibleCountChange={reportVisibleCount}
      />
    </section>
  );
}

export function StyleguideApp() {
  const [route, setRoute] = useState<FixtureRoute>(() => routeFromHash(window.location.hash) ?? defaultFixtureRoute);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const foldersTrigger = useRef<HTMLButtonElement>(null);
  const searchOpener = useRef<HTMLElement>(null);
  const conceptImage = fixtureFiles.get('concepts/meadow-studies/bellflower-study.svg');
  const selectedSource = fixtureFiles.get(chimeFile.path);

  useEffect(() => {
    const updateRoute = () => {
      if (!window.location.hash.startsWith('#guide/')) return;
      setRoute(routeFromHash(window.location.hash) ?? defaultFixtureRoute);
      setNavigationOpen(false);
    };
    window.addEventListener('hashchange', updateRoute);
    return () => window.removeEventListener('hashchange', updateRoute);
  }, []);

  useEffect(() => {
    const themeToggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
    if (themeToggle) mountTheme(themeToggle);
  }, []);

  function openSearch() {
    const active = document.activeElement;
    searchOpener.current = active instanceof HTMLElement ? active : searchTrigger.current;
    setSearchOpen(true);
  }

  const headingDownloads = (
    <>
      <span className="content-heading__download-label">Download:</span>
      {conceptImage && (
        <AssetDownloadLink
          className="asset-source-link"
          href={fixtureAssetURL(conceptImage.path)}
          filename={conceptImage.filename}
          label="Download concept artwork"
          iconOnly
        />
      )}
      {selectedSource && (
        <AssetDownloadLink
          className="asset-source-link"
          href={fixtureAssetURL(selectedSource.path)}
          filename={selectedSource.filename}
          label="Download sound fixture"
          iconOnly
        />
      )}
    </>
  );

  return (
    <>
      <SiteHeader
        baseUrl={import.meta.env.BASE_URL}
        searchTriggerRef={searchTrigger}
        foldersTriggerRef={foldersTrigger}
        searchLabel="Search local fixtures"
        searchText="Search fixtures"
        foldersOpen={navigationOpen}
        foldersControlsId="styleguide-integrated-tree"
        onSearchOpen={openSearch}
        onFoldersToggle={() => setNavigationOpen(open => !open)}
        showFolders
        showThemeToggle
        className="styleguide-page__site-header"
      />
      <div className="sh-trim" aria-hidden="true" />
      <main className="folder-controls-guide" id="styleguide-top">
        <div className="folder-controls-guide__intro">
          <h1>Asset browser components</h1>
          <p>
            Explore the real Strawberry Hollow browser UI with local fixtures. Try its controls, follow fixture links,
            and compare the desktop and mobile site header at the width of your browser.
          </p>
        </div>

        <nav className="folder-controls-guide__section-nav" aria-label="Styleguide sections">
          <div className="folder-controls-guide__section-links">
            <a href="#styleguide-typography">Typography</a>
            <a href="#styleguide-buttons">Buttons</a>
            <a href="#styleguide-navigation">Headers and navigation</a>
            <a href="#styleguide-cards">Cards and rows</a>
            <a href="#styleguide-listings">Grids and lists</a>
            <a href="#styleguide-integrated">Integrated browser</a>
          </div>
        </nav>

        <GuideSection
          id="styleguide-typography"
          title="Typography"
          description="Production text roles for the page title, section heading, body, caption, filename, and format."
        >
          <div className="folder-controls-guide__type-samples">
            <div className="folder-controls-guide__type-sample">
              <span className="folder-controls-guide__sample-copy">Page title · asset-title</span>
              <h3 className="asset-title">Meadow studies</h3>
            </div>
            <div className="folder-controls-guide__type-sample">
              <span className="folder-controls-guide__sample-copy">Inspector section heading · display face</span>
              <h3 className="model-inspector__section-title">Folder contents</h3>
            </div>
            <div className="folder-controls-guide__type-sample">
              <span className="folder-controls-guide__sample-copy">Body · body face</span>
              <p>Bellflowers and clover curves gathered for a meadow collection.</p>
            </div>
            <div className="folder-controls-guide__type-sample">
              <span className="folder-controls-guide__sample-copy">Gallery thumbnail caption</span>
              <span className="concept-gallery__thumbnail-title">Bellflower study · meadow concept collection</span>
            </div>
            <div className="folder-controls-guide__type-sample">
              <span className="folder-controls-guide__sample-copy">Filename</span>
              <small className="file-row__filename">bellflower-study.svg</small>
            </div>
            <div className="folder-controls-guide__type-sample">
              <span className="folder-controls-guide__sample-copy">Format</span>
              <span className="asset-download__format">SVG</span>
            </div>
          </div>
        </GuideSection>

        <GuideSection
          id="styleguide-buttons"
          title="Buttons"
          description="Search, folders, and theme are in the responsive page header. The real view controls, tag filter, and playback control below keep their own state."
        >
          <ButtonControlSample />
        </GuideSection>

        <GuideSection
          id="styleguide-navigation"
          title="Headers and navigation"
          description="The page header is above. The production asset heading, downloads, breadcrumbs, and expandable tree below use local fixture routes."
        >
          <div className="folder-controls-guide__navigation-demo">
            <AssetHeading
              titleId="styleguide-asset-heading"
              headingLevel="h3"
              title={(
                <>
                  {conceptImage && <img className="asset-title__illustration" src={fixtureAssetURL(conceptImage.path)} alt="" />}
                  <span>Meadow studies</span>
                </>
              )}
              downloads={headingDownloads}
            />
            <Breadcrumbs
              id="styleguide-navigation-breadcrumbs"
              path="concepts/meadow-studies"
              rootName={fixtureRoot.name}
              folders={fixtureFolders}
              files={fixtureFiles}
              href={guideHref}
            />
            <aside className="folder-controls-guide__navigation-demo-tree" aria-label="Expandable folder tree example">
              <FolderTree
                id="styleguide-navigation-tree"
                root={fixtureRoot}
                files={fixtureFiles}
                assetsByFolder={emptyAssetsByFolder}
                currentPath="concepts/meadow-studies"
                activeFolderPath="concepts/meadow-studies"
                href={guideHref}
              />
            </aside>
          </div>
        </GuideSection>

        <GuideSection
          id="styleguide-cards"
          title="Cards and rows"
          description="Isolated production components use the same folder covers, fallback icons, concept contact sheet, image preview, and audio player as the browser."
        >
          <div className="folder-controls-guide__component-grid">
            <div className="folder-controls-guide__sample">
              <h3 className="folder-controls-guide__listing-title">Folder cover</h3>
              <FolderCard folder={woodlandFolder} href={guideHref} assetURL={fixtureAssetURL} />
            </div>
            <div className="folder-controls-guide__sample">
              <h3 className="folder-controls-guide__listing-title">Fallback folder icon</h3>
              <FolderCard folder={fieldKitFolder} href={guideHref} assetURL={fixtureAssetURL} />
            </div>
            <div className="folder-controls-guide__sample">
              <h3 className="folder-controls-guide__listing-title">Concept contact sheet</h3>
              <FolderContactSheet folder={meadowStudies.folders[0]} href={guideHref} assetURL={fixtureAssetURL} />
            </div>
            {conceptImage && (
              <div className="folder-controls-guide__sample">
                <h3 className="folder-controls-guide__listing-title">Image asset card</h3>
                <AssetCard file={conceptImage} href={guideHref} assetURL={fixtureAssetURL} />
              </div>
            )}
            <div className="folder-controls-guide__sample">
              <h3 className="folder-controls-guide__listing-title">Compact file rows</h3>
              <div className="file-list">
                <FolderRow folder={meadowStudies.folders[0]} href={guideHref} assetURL={fixtureAssetURL} />
                <FileRow file={fieldNotesFile} href={guideHref} assetURL={fixtureAssetURL} />
              </div>
            </div>
            <div className="folder-controls-guide__sample">
              <h3 className="folder-controls-guide__listing-title">Audio row and tag badges</h3>
              <div className="file-list file-list--sfx">
                <AudioPlayer file={chimeFile} display="row" assetURL={fixtureAssetURL} />
              </div>
              <div className="folder-controls-guide__button-row">
                <TagBadge label="Playful" kind="mood" />
                <TagBadge label="Magic" kind="category" />
              </div>
            </div>
          </div>
        </GuideSection>

        <GuideSection
          id="styleguide-listings"
          title="Grids and lists"
          description="Each real listing uses an independent fixture, search field, view buttons, and tag selection. The Sound Effects example places child folders before its audio cards."
        >
          <div className="folder-controls-guide__listings">
            <FolderListingDemo title="Mixed image, folder, and file content" folder={meadowStudies} />
            <FolderListingDemo title="Sound Effects with a child folder" folder={soundEffectsFolder} />
            <FolderListingDemo title="Filtered results" folder={meadowStudies} initialFilter="bellflower" />
            <FolderListingDemo title="Empty filtered state" folder={meadowStudies} initialFilter="nothing-here" />
          </div>
        </GuideSection>

        <GuideSection
          id="styleguide-integrated"
          title="Integrated browser"
          description="Use breadcrumbs, the tree, search, folder controls, cards, and fixture routes together. Route links keep their existing #guide/ paths."
        >
          <IntegratedBrowserDemo route={route} navigationOpen={navigationOpen} />
        </GuideSection>

        <a className="folder-controls-guide__back" href={import.meta.env.BASE_URL}>Return to the asset browser</a>
      </main>

      <SpotlightSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        folders={fixtureFolders}
        files={fixtureFiles}
        href={guideHref}
        isHidden={item => isHiddenAssetPath(item.path, fixtureFolders)}
        triggerRef={searchTrigger}
        openerRef={searchOpener}
      />
    </>
  );
}
