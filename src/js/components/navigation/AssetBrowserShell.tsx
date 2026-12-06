import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';
import { Menu, Search, X } from '../../icons.js';
import { serializeAssetRouteHash } from '../../asset-route';
import { LucideIcon } from '../LucideIcon';
import { Breadcrumbs } from './Breadcrumbs';
import { FolderTree } from './FolderTree';
import { SpotlightSearch } from './SpotlightSearch';
import { useNavigationSnapshot } from './navigation-store';
import type { BrowserFile, BrowserFolder } from '../listings/folder-listing-models';

export function AssetBrowserShell() {
  const snapshot = useNavigationSnapshot();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const closeFolders = useRef<HTMLButtonElement>(null);
  const folderTrigger = useRef<HTMLButtonElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const drawerOpener = useRef<HTMLButtonElement | null>(null);
  const searchOpener = useRef<HTMLElement | null>(null);
  const restoreDrawerFocus = useRef(false);
  const drawerOpenRef = useRef(false);
  drawerOpenRef.current = drawerOpen;

  useLayoutEffect(() => {
    if (drawerOpen) {
      closeFolders.current?.focus();
      return;
    }
    if (restoreDrawerFocus.current && drawerOpener.current?.isConnected) {
      drawerOpener.current.focus();
    }
    restoreDrawerFocus.current = false;
  }, [drawerOpen]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 761px)');
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches || !drawerOpenRef.current) return;
      restoreDrawerFocus.current = false;
      drawerOpenRef.current = false;
      setDrawerOpen(false);
    };
    media.addEventListener('change', closeOnDesktop);
    return () => media.removeEventListener('change', closeOnDesktop);
  }, []);

  useEffect(() => {
    const closeOnHashChange = () => {
      if (!drawerOpenRef.current) return;
      restoreDrawerFocus.current = false;
      drawerOpenRef.current = false;
      setDrawerOpen(false);
    };
    window.addEventListener('hashchange', closeOnHashChange);
    return () => window.removeEventListener('hashchange', closeOnHashChange);
  }, []);

  useEffect(() => {
    const onShortcut = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.key !== '/'
          || event.ctrlKey || event.metaKey || event.altKey || searchOpen
          || document.querySelector('dialog[open]')) return;
      if (event.composedPath().some(node => node instanceof HTMLElement
          && (node.isContentEditable || node.matches('input, textarea, select, [role="textbox"]')))) return;
      event.preventDefault();
      openSearch();
    };
    document.addEventListener('keydown', onShortcut);
    return () => document.removeEventListener('keydown', onShortcut);
  }, [searchOpen]);

  function openSearch() {
    const openedFromDrawer = drawerOpenRef.current;
    if (openedFromDrawer) closeDrawer(false);
    const active = document.activeElement;
    searchOpener.current = openedFromDrawer
      ? folderTrigger.current
      : active instanceof HTMLElement ? active : searchTrigger.current;
    setSearchOpen(true);
  }

  function openDrawer() {
    drawerOpener.current = folderTrigger.current;
    restoreDrawerFocus.current = true;
    drawerOpenRef.current = true;
    setDrawerOpen(true);
  }

  function closeDrawer(restoreFocus = true) {
    if (!drawerOpenRef.current) return;
    restoreDrawerFocus.current = restoreFocus;
    drawerOpenRef.current = false;
    setDrawerOpen(false);
  }

  function trapDrawerFocus(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...(sidebar.current?.querySelectorAll<HTMLElement>('a[href], summary, button:not([disabled])') || [])]
      .filter(node => node.getClientRects().length > 0);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function closeDrawerOnLink(event: ReactMouseEvent<HTMLElement>) {
    const target = event.target;
    if (target instanceof Element && target.closest('a[href^="#"]')) closeDrawer();
  }

  const href = (path: string) => serializeAssetRouteHash({ path });
  const isHidden = (item: BrowserFile | BrowserFolder) => {
    const parts = item.path.split('/');
    return parts.some((_, index) =>
      snapshot.folders.get(parts.slice(0, index + 1).join('/'))?.metadata?.hidden);
  };

  return (
    <>
      <header className="site-header" inert={drawerOpen || undefined}>
        <a className="site-header__brand" href={import.meta.env.BASE_URL} aria-label="Strawberry Hollow home">
          <img
            className="site-header__wordmark site-header__wordmark--dark"
            src={`${import.meta.env.BASE_URL}branding/strawberry-hollow-wordmark-dark.svg`}
            alt=""
          />
          <img
            className="site-header__wordmark site-header__wordmark--light"
            src={`${import.meta.env.BASE_URL}branding/strawberry-hollow-wordmark-light.svg`}
            alt=""
          />
        </a>
        <button
          ref={searchTrigger}
          className="site-header__search"
          type="button"
          data-open-search
          aria-label="Find an asset"
          aria-haspopup="dialog"
          aria-controls="asset-search"
          aria-keyshortcuts="/"
          onClick={openSearch}
        >
          <LucideIcon definition={Search} className="site-header__search-icon" />
          <span>Search</span>
          <kbd>/</kbd>
        </button>
        <button
          ref={folderTrigger}
          className="site-header__folders"
          type="button"
          data-open-folders
          aria-label="Folders"
          aria-controls="folder-drawer"
          aria-expanded={drawerOpen}
          onClick={() => drawerOpen ? closeDrawer() : openDrawer()}
        >
          <LucideIcon definition={Menu} className="site-header__folders-icon" />
          <span>Folders</span>
        </button>
        <button
          className="site-header__theme"
          type="button"
          data-theme-toggle
          aria-label="Switch theme"
          title="Switch theme"
        />
      </header>
      <div className="sh-trim" aria-hidden="true" />

      <main className="workspace">
        <button
          className="workspace__scrim"
          id="drawer-scrim"
          type="button"
          aria-label="Close folders"
          hidden={!drawerOpen}
          onClick={() => closeDrawer()}
        />
        <aside
          ref={sidebar}
          className="workspace__sidebar"
          id="folder-drawer"
          aria-label="Asset folders"
          aria-labelledby="folder-drawer-title"
          role={drawerOpen ? 'dialog' : undefined}
          aria-modal={drawerOpen || undefined}
          data-open={drawerOpen ? 'true' : undefined}
          onKeyDown={trapDrawerFocus}
          onClick={closeDrawerOnLink}
        >
          <div className="workspace__sidebar-heading">
            <h2 id="folder-drawer-title">Folders</h2>
            <button
              ref={closeFolders}
              className="workspace__drawer-close"
              type="button"
              data-close-folders
              aria-label="Close folders"
              onClick={() => closeDrawer()}
            >
              <LucideIcon definition={X} className="workspace__drawer-close-icon" />
            </button>
          </div>
          <FolderTree
            root={snapshot.root}
            folders={snapshot.folders}
            files={snapshot.files}
            assetsByFolder={snapshot.assetsByFolder}
            currentPath={snapshot.currentPath}
            activeFolderPath={snapshot.activeFolderPath}
            href={href}
          />
        </aside>
        <section className="workspace__content" aria-labelledby="title" inert={drawerOpen || undefined}>
          <Breadcrumbs
            path={snapshot.currentPath}
            rootName={snapshot.root.name}
            folders={snapshot.folders}
            files={snapshot.files}
            href={href}
          />
          <div className="content-heading">
            <h1 id="title" className="asset-title" />
            <div className="content-heading__downloads" data-heading-downloads hidden />
            <div className="folder-controls" data-folder-controls hidden>
              <div className="folder-controls__react" data-folder-controls-react />
              <div className="folder-controls__tag-filter" data-tag-filter-host />
            </div>
          </div>
          <p id="details" className="asset-details" />
          <p className="folder-controls__status" data-filter-status role="status" />
          <div id="panel">
            <div className="workspace__viewer" data-viewer-root />
            <div className="workspace__listing" data-listing-root />
          </div>
        </section>
      </main>
      <SpotlightSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        folders={snapshot.folders}
        files={snapshot.files}
        href={href}
        isHidden={isHidden}
        triggerRef={searchTrigger}
        openerRef={searchOpener}
      />
    </>
  );
}
