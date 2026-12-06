import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { stopActiveAudio } from './audio/audio-playback';
import { resolveAssetRoute, resolveAssetRouteContext, serializeAssetRouteHash } from '../asset-route';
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
      const nextRoute = resolveAssetRoute(window.location.hash, assetIndex, resolveWardrobePath);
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
  const routePage: ReactElement = (() => {
    switch (targets.kind) {
      case 'folder':
        return <FolderRoute
          key={revision}
          folder={targets.currentFolderRoute}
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
          route={route}
          index={assetIndex}
          routeSignal={signal}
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
          route={route}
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
