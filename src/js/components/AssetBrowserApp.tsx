import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { stopActiveAudio } from './audio/audio-playback';
import { replaceAssetRouteParam, resolveAssetRoute, resolveAssetRouteContext, serializeAssetRouteHash } from '../asset-route';
import type { ResolvedAssetRoute } from '../asset-route';
import type { AssetIndex } from '../domain/asset-index';
import { ensureRouteControllerScope } from '../route-lifecycle';
import type { RouteControllerScope } from '../route-lifecycle';
import { resolveWardrobePath } from '../wardrobe-paths.js';
import { AssetBrowserShell } from './navigation/AssetBrowserShell';
import type { ShellNavigationSnapshot } from './navigation/AssetBrowserShell';
import { FileRoute } from './routes/FileRoute';
import { FolderRoute } from './routes/FolderRoute';
import { GalleryRoute } from './routes/GalleryRoute';
import { InspectorRoute } from './routes/InspectorRoute';

interface RouteState {
  route: ResolvedAssetRoute;
  signal: AbortSignal;
  revision: number;
}

export interface AssetBrowserAppProps {
  assetIndex: AssetIndex;
}

export function AssetBrowserApp({ assetIndex }: AssetBrowserAppProps) {
  const routeController = useRef<RouteControllerScope | null>(null);
  const ownedRouteHash = useRef(window.location.hash);
  const [routeState, setRouteState] = useState<RouteState>(() => {
    const scope = ensureRouteControllerScope(null, assetIndex);
    routeController.current = scope;
    return {
      route: resolveAssetRoute(window.location.hash, assetIndex, resolveWardrobePath),
      signal: scope.controller.signal,
      revision: 0,
    };
  });
  const [folderView, setFolderView] = useState<'grid' | 'list'>('grid');
  const { route, signal, revision } = routeState;
  const { targets, asset: routeAsset, activeFolderPath } = resolveAssetRouteContext(route, assetIndex);

  const snapshot = useMemo<ShellNavigationSnapshot>(() => ({
    root: assetIndex.root,
    folders: assetIndex.folders,
    files: assetIndex.files,
    assetsByFolder: assetIndex.assetsByFolder,
    currentPath: route.path,
    activeFolderPath,
  }), [activeFolderPath, assetIndex, route.path]);

  useLayoutEffect(() => {
    const currentScope = routeController.current;
    let ownedScope = currentScope;
    const refreshRoute = (stopAudio = false) => {
      const currentHash = window.location.hash;
      const nextRoute = resolveAssetRoute(currentHash, assetIndex, resolveWardrobePath);
      ownedRouteHash.current = currentHash;
      if (stopAudio) {
        stopActiveAudio();
        ownedScope?.controller.abort();
      }
      const nextScope = ensureRouteControllerScope(ownedScope, assetIndex);
      ownedScope = nextScope;
      routeController.current = nextScope;
      const signal = nextScope.controller.signal;
      setRouteState(previous => ({
        route: nextRoute,
        signal,
        revision: previous.revision + 1,
      }));
    };
    if (!currentScope || currentScope.assetIndex !== assetIndex || currentScope.controller.signal.aborted) refreshRoute();
    const onHashChange = () => refreshRoute(true);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      if (ownedScope && routeController.current === ownedScope) ownedScope.controller.abort();
    };
  }, [assetIndex]);

  const href = useCallback((path: string) => serializeAssetRouteHash({ path }), []);
  const onSelectSlot = useCallback((slotId: string) => {
    if (
      signal.aborted
      || routeController.current?.controller.signal !== signal
      || window.location.hash !== ownedRouteHash.current
    ) return;

    const hash = replaceAssetRouteParam(window.location.hash, 'slot', slotId);
    const nextRoute = resolveAssetRoute(hash, assetIndex, resolveWardrobePath);
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${window.location.search}${hash}`,
    );
    ownedRouteHash.current = window.location.hash;
    setRouteState(previous => {
      if (previous.revision !== revision || previous.signal !== signal || signal.aborted) return previous;
      return { ...previous, route: nextRoute };
    });
  }, [assetIndex, revision, signal]);
  const routePage: ReactElement = (() => {
    switch (targets.kind) {
      case 'folder':
        return <FolderRoute
          key={revision}
          folder={targets.folder}
          href={href}
          view={folderView}
          onViewChange={setFolderView}
        />;
      case 'asset':
      case 'file':
        return <FileRoute
          key={revision}
          file={targets.detailFile}
          asset={routeAsset}
          slot={route.slot}
          index={assetIndex}
          routeSignal={signal}
          onSelectSlot={onSelectSlot}
        />;
      case 'gallery':
        return <GalleryRoute
          key={revision}
          folder={targets.galleryFolder}
          initialFile={targets.initialGalleryFile}
          asset={route.asset}
          href={href}
          routeSignal={signal}
        />;
      case 'inspector':
        return <InspectorRoute
          key={revision}
          file={targets.detailFile}
          asset={routeAsset}
          owner={route.owner}
          slot={route.slot}
          inspectorMode={targets.inspectorMode}
          index={assetIndex}
          routeSignal={signal}
        />;
    }
  })();

  return (
    <AssetBrowserShell snapshot={snapshot} routeRevision={revision}>
      {routePage}
    </AssetBrowserShell>
  );
}
