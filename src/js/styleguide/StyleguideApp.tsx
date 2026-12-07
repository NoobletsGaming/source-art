import { useEffect, useRef, useState } from 'react';
import { isHiddenAssetPath } from '../domain/asset-index';
import { SiteHeader } from '../components/navigation/SiteHeader';
import { SpotlightSearch } from '../components/navigation/SpotlightSearch';
import {
  defaultFixtureRoute,
  fixtureFiles,
  fixtureFolders,
  guideHref,
  routeFromHash,
} from './fixtures';
import type { FixtureRoute } from './fixtures';
import { IntegratedBrowserDemo } from './IntegratedBrowserDemo';
import { StyleguideCatalog } from './StyleguideCatalog';

export function StyleguideApp() {
  const [route, setRoute] = useState<FixtureRoute>(() => routeFromHash(window.location.hash) ?? defaultFixtureRoute);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const foldersTrigger = useRef<HTMLButtonElement>(null);
  const searchOpener = useRef<HTMLElement>(null);

  useEffect(() => {
    const updateRoute = () => {
      if (!window.location.hash.startsWith('#guide/')) return;
      setRoute(routeFromHash(window.location.hash) ?? defaultFixtureRoute);
      setNavigationOpen(false);
    };
    window.addEventListener('hashchange', updateRoute);
    return () => window.removeEventListener('hashchange', updateRoute);
  }, []);

  function openSearch() {
    const active = document.activeElement;
    searchOpener.current = active instanceof HTMLElement ? active : searchTrigger.current;
    setSearchOpen(true);
  }

  return (
    <>
      <SiteHeader
        searchTriggerRef={searchTrigger}
        foldersTriggerRef={foldersTrigger}
        searchLabel="Search local fixtures"
        searchText="Search fixtures"
        foldersOpen={navigationOpen}
        foldersControlsId="styleguide-integrated-tree"
        onSearchOpen={openSearch}
        onFoldersToggle={() => setNavigationOpen(open => !open)}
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

        <StyleguideCatalog
          integratedBrowser={<IntegratedBrowserDemo route={route} navigationOpen={navigationOpen} />}
        />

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
