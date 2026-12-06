import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { stopActiveAudio } from '../audio-playback';
import { resolveAssetRoute, resolveAssetRouteTargets, serializeAssetRouteHash } from '../asset-route';
import type { ResolvedAssetRoute } from '../asset-route';
import { modelTypes } from '../domain/asset-index';
import type { AssetIndex } from '../domain/asset-index';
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
  const routeController = useRef<AbortController | null>(null);
  const [routeState, setRouteState] = useState<RouteState>(() => {
    const controller = new AbortController();
    routeController.current = controller;
    return {
      route: resolveAssetRoute(window.location.hash, assetIndex, resolveWardrobePath),
      signal: controller.signal,
      revision: 0,
    };
  });
  const [folderView, setFolderView] = useState<'grid' | 'list'>('grid');
  const { route, signal, revision } = routeState;
  const targets = resolveAssetRouteTargets(route, assetIndex);
  const requestedFile = 'requestedFile' in targets ? targets.requestedFile : undefined;
  const detailFile = 'detailFile' in targets
    ? targets.detailFile
    : targets.kind === 'gallery' ? targets.initialGalleryFile || targets.requestedFile : undefined;
  const fileAsset = detailFile && modelTypes.has(detailFile.type)
    ? assetIndex.uniqueAssetByFile.get(detailFile.path) || undefined
    : undefined;
  const routeAsset = route.asset || (targets.kind === 'asset' ? targets.folderAsset : fileAsset);
  const activeFolderPath = requestedFile ? route.path.split('/').slice(0, -1).join('/') : route.path;

  const snapshot = useMemo<ShellNavigationSnapshot>(() => ({
    root: assetIndex.root,
    folders: assetIndex.folders,
    files: assetIndex.files,
    assetsByFolder: assetIndex.assetsByFolder,
    currentPath: route.path,
    activeFolderPath,
  }), [activeFolderPath, assetIndex, route.path]);

  useLayoutEffect(() => {
    const onHashChange = () => {
      routeController.current?.abort();
      stopActiveAudio();
      const controller = new AbortController();
      routeController.current = controller;
      const nextRoute = resolveAssetRoute(window.location.hash, assetIndex, resolveWardrobePath);
      setRouteState(previous => ({
        route: nextRoute,
        signal: controller.signal,
        revision: previous.revision + 1,
      }));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      routeController.current?.abort();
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
