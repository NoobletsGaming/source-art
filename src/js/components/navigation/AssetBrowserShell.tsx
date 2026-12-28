import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { serializeAssetRouteHash } from '../../asset-route';
import { isHiddenAssetPath } from '../../domain/asset-index';
import type { AssetIndex } from '../../domain/asset-index';
import { X } from '../../icons.js';
import { LucideIcon } from '../LucideIcon';
import { Breadcrumbs } from './Breadcrumbs';
import { FolderTree } from './FolderTree';
import { SiteHeader } from './SiteHeader';
import { SpotlightSearch } from './SpotlightSearch';

export type ShellNavigationSnapshot = Pick<AssetIndex, 'root' | 'folders' | 'files' | 'assetsByFolder'> & {
  currentPath: string;
  activeFolderPath: string;
};

export interface AssetBrowserShellProps {
  snapshot: ShellNavigationSnapshot;
  routeRevision: number;
  children: ReactNode;
}

export function AssetBrowserShell({ snapshot, routeRevision, children }: AssetBrowserShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const content = useRef<HTMLElement>(null);
  const closeFolders = useRef<HTMLButtonElement>(null);
  const folderTrigger = useRef<HTMLButtonElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const drawerOpener = useRef<HTMLButtonElement | null>(null);
  const searchOpener = useRef<HTMLElement | null>(null);
  const restoreDrawerFocus = useRef(false);
  const routeFocusTarget = useRef<string | null>(null);
  const drawerOpenRef = useRef(false);
  drawerOpenRef.current = drawerOpen;

  const closeDrawer = useCallback((restoreFocus = true) => {
    if (!drawerOpenRef.current) return;
    restoreDrawerFocus.current = restoreFocus;
    drawerOpenRef.current = false;
    setDrawerOpen(false);
  }, []);

  useLayoutEffect(() => {
    if (drawerOpen) {
      let frame = 0;
      const focusCloseButton = () => {
        if (!drawerOpenRef.current) return;
        const drawerVisible = sidebar.current
          && window.getComputedStyle(sidebar.current).visibility === 'visible';
        if (!drawerVisible) {
          frame = window.requestAnimationFrame(focusCloseButton);
          return;
        }
        closeFolders.current?.focus({ preventScroll: true });
      };
      frame = window.requestAnimationFrame(focusCloseButton);
      return () => window.cancelAnimationFrame(frame);
    }
    if (restoreDrawerFocus.current && drawerOpener.current?.isConnected) {
      drawerOpener.current.focus();
    }
    restoreDrawerFocus.current = false;
  }, [drawerOpen]);

  useLayoutEffect(() => {
    const expectedHash = routeFocusTarget.current;
    if (!expectedHash) return;
    routeFocusTarget.current = null;
    if (expectedHash !== window.location.hash) return;
    const selected = content.current?.querySelector<HTMLAnchorElement>(
      '[data-viewer-root] [data-route-focus="related-model"][aria-current="location"]',
    );
    if (selected) {
      selected.focus({ preventScroll: true });
      selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }
    const heading = content.current?.querySelector<HTMLHeadingElement>('#title');
    if (!heading) return;
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }, [routeRevision]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 761px)');
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) return;
      closeDrawer(false);
    };
    media.addEventListener('change', closeOnDesktop);
    return () => media.removeEventListener('change', closeOnDesktop);
  }, [closeDrawer]);

  useEffect(() => {
    const captureRouteFocusIntent = (event: MouseEvent) => {
      routeFocusTarget.current = null;
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey
          || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest<HTMLAnchorElement>('[data-route-focus="related-model"]');
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;

      const current = new URL(window.location.href);
      const destination = new URL(link.href, current);
      if (destination.origin !== current.origin || destination.pathname !== current.pathname
          || destination.search !== current.search || destination.hash === current.hash) return;

      routeFocusTarget.current = destination.hash;
      queueMicrotask(() => {
        if (event.defaultPrevented && routeFocusTarget.current === destination.hash) {
          routeFocusTarget.current = null;
        }
      });
    };
    document.addEventListener('click', captureRouteFocusIntent, true);
    return () => document.removeEventListener('click', captureRouteFocusIntent, true);
  }, []);

  useEffect(() => {
    const closeOnHashChange = () => closeDrawer(false);
    window.addEventListener('hashchange', closeOnHashChange);
    return () => window.removeEventListener('hashchange', closeOnHashChange);
  }, [closeDrawer]);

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

  function toggleDrawer() {
    if (drawerOpenRef.current) closeDrawer();
    else openDrawer();
  }

  function trapDrawerFocus(event: ReactKeyboardEvent<HTMLElement>) {
    if (!drawerOpenRef.current) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...(sidebar.current?.querySelectorAll<HTMLElement>('a[href], summary, button:not([disabled])') || [])]
      .filter(node => {
        if (!node.getClientRects().length) return false;
        let branch = node.closest('details');
        while (branch) {
          const summary = branch.querySelector(':scope > summary');
          if (!branch.open && !summary?.contains(node)) return false;
          branch = branch.parentElement?.closest('details') ?? null;
        }
        return true;
      });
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
  const isHidden = (item: { path: string }) => isHiddenAssetPath(item.path, snapshot.folders);

  return (
    <>
      <SiteHeader
        searchTriggerRef={searchTrigger}
        foldersTriggerRef={folderTrigger}
        onSearchOpen={openSearch}
        onFoldersToggle={toggleDrawer}
        foldersOpen={drawerOpen}
        isInert={drawerOpen}
      />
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
            files={snapshot.files}
            assetsByFolder={snapshot.assetsByFolder}
            currentPath={snapshot.currentPath}
            activeFolderPath={snapshot.activeFolderPath}
            href={href}
          />
        </aside>
        <section ref={content} className="workspace__content" aria-labelledby="title" inert={drawerOpen || undefined}>
          <Breadcrumbs
            path={snapshot.currentPath}
            rootName={snapshot.root.name}
            folders={snapshot.folders}
            files={snapshot.files}
            href={href}
          />
          {children}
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
