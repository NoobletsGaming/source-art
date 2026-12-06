import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { assetURL as defaultAssetURL } from '../asset-url.js';
import { resolveAssetRoute, resolveAssetRouteTargets, serializeAssetRouteHash } from '../asset-route';
import type { ResolvedAssetRoute } from '../asset-route';
import { imageTypes, modelTypes } from '../domain/asset-index';
import type { AssetIndex, BrowserFile, BrowserFolder } from '../domain/asset-index';
import { stopActiveAudio } from '../audio-playback';
import { soundTagKind } from '../audio-tags';
import type { StructuredAsset } from '../inventory-types';
import { FolderControls } from './FolderControls';
import { ConceptGallery } from './gallery/ConceptGallery';
import { FolderListings } from './listings/FolderListings';
import { AssetDownloadLink } from './shared/AssetDownloadLink';
import { TagFilter } from './shared/TagFilter';
import { AssetBrowserShell } from './navigation/AssetBrowserShell';
import type { ShellNavigationSnapshot } from './navigation/AssetBrowserShell';
import { ViewerLifecycleHost } from './viewer/ViewerLifecycleHost';
import type { ViewerLifecycleScope } from './viewer/viewer-lifecycle';
import { resolveWardrobePath } from '../wardrobe-paths.js';

interface RouteState {
  route: ResolvedAssetRoute;
  signal: AbortSignal;
  revision: number;
}

export interface LegacyDetailMountProps {
  file: BrowserFile;
  asset?: StructuredAsset;
  route: ResolvedAssetRoute;
  index: AssetIndex;
  onHeadingDownloadOwnerChange: (owner?: BrowserFile, asset?: StructuredAsset) => void;
}

export type LegacyDetailMount = (
  host: HTMLDivElement,
  props: LegacyDetailMountProps,
  lifecycle: ViewerLifecycleScope,
) => void;

export interface AssetBrowserAppProps {
  assetIndex: AssetIndex;
  mountLegacyDetail: LegacyDetailMount;
  assetURL?: (path: string) => string;
}

interface HeadingDownloadOwner {
  file: BrowserFile;
  asset?: StructuredAsset;
}

interface GallerySelection {
  revision: number;
  file: BrowserFile;
}

const modelFormatPriority = ['glb', 'gltf', 'fbx', 'obj'];

function headingDownloadFiles(
  owner: HeadingDownloadOwner,
  index: AssetIndex,
): BrowserFile[] {
  const { file, asset } = owner;
  const selectedVariant = asset?.modelVariants?.find(variant => variant.paths.includes(file.path));
  const assetModelPaths = selectedVariant?.paths || asset?.models || [];
  const modelPaths = [...new Set([
    ...assetModelPaths,
    ...(modelTypes.has(file.type) ? [file.path] : []),
  ])].filter(path => modelTypes.has(index.files.get(path)?.type || ''));
  const sourcePaths = [...new Set([
    ...(asset?.sources || []).filter(path => index.files.get(path)?.type === 'blend'),
    ...(file.type === 'blend' ? [file.path] : []),
  ])];
  modelPaths.sort((first, second) => modelFormatPriority.indexOf(index.files.get(first)?.type || '')
    - modelFormatPriority.indexOf(index.files.get(second)?.type || ''));
  const paths = [...modelPaths, ...sourcePaths.filter(path => !modelPaths.includes(path))];
  return paths.flatMap(path => {
    const member = index.files.get(path);
    return member ? [member] : [];
  });
}

function HeadingDownload({ file, assetURL }: { file: BrowserFile; assetURL: (path: string) => string }) {
  const descriptionId = useId();
  const format = file.type.toUpperCase();
  const label = file.type === 'blend' ? 'Download Blender source file' : `Download ${format} model`;
  return (
    <span
      className="content-heading__download"
      onPointerLeave={event => event.currentTarget.removeAttribute('data-tooltip-dismissed')}
      onBlur={event => event.currentTarget.removeAttribute('data-tooltip-dismissed')}
      onKeyDown={event => {
        if (event.key === 'Escape' && event.currentTarget.matches(':hover, :focus-within')) {
          event.currentTarget.setAttribute('data-tooltip-dismissed', '');
        }
      }}
    >
      <AssetDownloadLink
        href={assetURL(file.path)}
        filename={file.filename}
        label={label}
        className="asset-source-link"
        iconOnly
        aria-describedby={descriptionId}
        title={label}
      >
        {''}
      </AssetDownloadLink>
      <span className="content-heading__download-tooltip" role="tooltip">
        <strong>{label}</strong>
        <span className="content-heading__download-filename" id={descriptionId}>{file.filename}</span>
      </span>
    </span>
  );
}

function HeadingDownloads({ files, assetURL }: { files: BrowserFile[]; assetURL: (path: string) => string }) {
  if (!files.length) return null;
  return (
    <>
      <span className="content-heading__download-label">Download:</span>
      {files.map(file => <HeadingDownload key={file.path} file={file} assetURL={assetURL} />)}
    </>
  );
}

function folderHeading(folder: BrowserFolder, assetURL: (path: string) => string): ReactNode {
  return (
    <>
      {folder.metadata?.heading_image && (
        <img className="asset-title__illustration" src={assetURL(folder.metadata.heading_image)} alt="" />
      )}
      {folder.name}
    </>
  );
}

function folderDetails(folder: BrowserFolder): ReactNode {
  const count = folder.folders.length;
  return (
    <>
      {count} {count === 1 ? 'folder' : 'folders'} · {folder.files.length} files
      {folder.path === 'characters/wardrobe' && (
        <>
          {' · '}
          <a className="asset-source-link" href={`${import.meta.env.BASE_URL}wardrobe-demo.html`}>
            Open the interactive 3D wardrobe demo
          </a>
        </>
      )}
    </>
  );
}

function fileDetails(file: BrowserFile, asset: StructuredAsset | undefined): string {
  const title = asset?.name || file.name;
  return [file.type.toUpperCase(), asset?.id || file.id, title !== file.filename ? file.filename : '']
    .filter(Boolean)
    .join(' · ');
}

export function AssetBrowserApp({
  assetIndex,
  mountLegacyDetail,
  assetURL = defaultAssetURL,
}: AssetBrowserAppProps) {
  const routeController = useRef<AbortController | null>(null);
  const restoreStripFocus = useRef(false);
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
  const [filter, setFilter] = useState('');
  const [selectedTags, setSelectedTags] = useState<Set<string>>(() => new Set());
  const [filterStatus, setFilterStatus] = useState('');
  const [headingOwner, setHeadingOwner] = useState<HeadingDownloadOwner>();
  const [gallerySelection, setGallerySelection] = useState<GallerySelection>();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);

  const { route, signal, revision } = routeState;
  const targets = resolveAssetRouteTargets(route, assetIndex);
  const {
    path: current,
    asset: scopedAsset,
  } = route;
  const {
    requestedFile,
    file,
    folderAsset,
    isInspectorRoute,
    directGalleryFile,
    galleryFolder,
    currentFolderRoute,
  } = targets;
  const fileAsset = file && modelTypes.has(file.type)
    ? assetIndex.assetsByFile.get(file.path) || undefined
    : undefined;
  const asset = scopedAsset || folderAsset || fileAsset;
  const currentFolder = currentFolderRoute || assetIndex.folders.get(current) || assetIndex.root;
  const activeFolderPath = requestedFile ? current.split('/').slice(0, -1).join('/') : current;

  const snapshot = useMemo<ShellNavigationSnapshot>(() => ({
    root: assetIndex.root,
    folders: assetIndex.folders,
    files: assetIndex.files,
    assetsByFolder: assetIndex.assetsByFolder,
    currentPath: current,
    activeFolderPath,
  }), [activeFolderPath, assetIndex, current]);

  useLayoutEffect(() => {
    const onHashChange = () => {
      restoreStripFocus.current = document.activeElement instanceof HTMLElement
        && document.activeElement.matches('.asset-strip__link');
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
      setFilter('');
      setSelectedTags(new Set());
      setFilterStatus('');
      setHeadingOwner(undefined);
      setGallerySelection(undefined);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      routeController.current?.abort();
    };
  }, [assetIndex]);

  useLayoutEffect(() => {
    if (!restoreStripFocus.current) return;
    restoreStripFocus.current = false;
    const title = headingRef.current;
    if (galleryFolder) {
      title?.setAttribute('tabindex', '-1');
      title?.focus({ preventScroll: true });
      return;
    }
    const selected = viewerRef.current?.querySelector<HTMLAnchorElement>('.asset-strip__link[aria-current="location"]');
    if (selected) {
      selected.focus({ preventScroll: true });
      selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      title?.setAttribute('tabindex', '-1');
      title?.focus({ preventScroll: true });
    }
  }, [galleryFolder, routeState.revision]);

  useLayoutEffect(() => {
    stopActiveAudio();
  }, [folderView, filter, selectedTags]);

  const href = useCallback((path: string) => serializeAssetRouteHash({ path }), []);
  const reportVisibleCount = useCallback((count: number, hasFilter: boolean) => {
    setFilterStatus(hasFilter ? `${count} ${count === 1 ? 'result' : 'results'} in this folder` : '');
  }, []);
  const onHeadingDownloadOwnerChange = useCallback((owner?: BrowserFile, ownerAsset?: StructuredAsset) => {
    if (signal.aborted) return;
    setHeadingOwner(owner ? { file: owner, asset: ownerAsset } : undefined);
  }, [signal]);

  const mount = useCallback((host: HTMLDivElement, lifecycle: ViewerLifecycleScope) => {
    if (!file || !lifecycle.isActive()) return;
    mountLegacyDetail(host, {
      file,
      asset,
      route,
      index: assetIndex,
      onHeadingDownloadOwnerChange,
    }, lifecycle);
  }, [asset, assetIndex, file, mountLegacyDetail, onHeadingDownloadOwnerChange, route]);

  const showFolderControls = !file && !galleryFolder;
  const controls = showFolderControls ? (
    <div className="folder-controls" data-folder-controls>
      <div className="folder-controls__react" data-folder-controls-react>
        <FolderControls
          view={folderView}
          filter={filter}
          onViewChange={setFolderView}
          onFilterChange={setFilter}
        />
      </div>
      <div className="folder-controls__tag-filter" data-tag-filter-host>
        <TagFilter
          labels={currentFolder.files.flatMap(candidate => candidate.tags || [])}
          selectedTags={selectedTags}
          getKind={currentFolder.path === 'audio/sfx' ? soundTagKind : undefined}
          onChange={setSelectedTags}
        />
      </div>
    </div>
  ) : undefined;

  const selectedGalleryFile = gallerySelection?.revision === revision ? gallerySelection.file : undefined;
  const onGallerySelectionChange = useCallback((selected: BrowserFile) => {
    if (signal.aborted) return;
    setGallerySelection(previous => previous?.revision === revision && previous.file.path === selected.path
      ? previous
      : { revision, file: selected });
  }, [revision, signal]);
  const gallerySelectionChange = directGalleryFile ? onGallerySelectionChange : undefined;
  const galleryViewer = galleryFolder ? (
    <ConceptGallery
      key={`${revision}:${galleryFolder.path}`}
      folder={galleryFolder}
      initialFile={directGalleryFile}
      assetURL={assetURL}
      routeSignal={signal}
      onSelectionChange={gallerySelectionChange}
    />
  ) : undefined;
  const galleryOtherFiles = galleryFolder?.files.filter(candidate => !imageTypes.has(candidate.type)) || [];
  const galleryListingFolder = galleryFolder ? { ...galleryFolder, files: galleryOtherFiles } : undefined;
  const galleryListing = galleryFolder && (galleryOtherFiles.length || galleryFolder.folders.length) ? (
    <FolderListings
      key={`gallery-listing:${revision}`}
      folder={galleryListingFolder as BrowserFolder}
      view="list"
      filter=""
      selectedTags={new Set()}
      href={href}
      assetURL={assetURL}
      onVisibleCountChange={reportVisibleCount}
    />
  ) : undefined;
  const folderListing = !file && !galleryFolder ? (
    <FolderListings
      key={`folder-listing:${current}:${revision}`}
      folder={currentFolder}
      view={folderView}
      filter={filter}
      selectedTags={selectedTags}
      href={href}
      assetURL={assetURL}
      onVisibleCountChange={reportVisibleCount}
    />
  ) : undefined;
  const detailsMount = file && !galleryFolder ? (
    <ViewerLifecycleHost routeSignal={signal} mount={mount} />
  ) : undefined;

  const inspectorMode = isInspectorRoute ? route.view : undefined;
  let headingTitle: ReactNode;
  let details: ReactNode;
  let effectiveHeadingOwner: HeadingDownloadOwner | undefined;
  if (galleryFolder) {
    if (directGalleryFile) {
      const displayTitle = selectedGalleryFile?.name || asset?.name || directGalleryFile.name;
      headingTitle = displayTitle;
      details = selectedGalleryFile
        ? [
          selectedGalleryFile.type.toUpperCase(),
          selectedGalleryFile.id,
          selectedGalleryFile.name !== selectedGalleryFile.filename ? selectedGalleryFile.filename : '',
        ].filter(Boolean).join(' · ')
        : fileDetails(directGalleryFile, scopedAsset || folderAsset);
    } else {
      headingTitle = folderHeading(galleryFolder, assetURL);
      details = folderDetails(galleryFolder);
    }
  } else if (file && inspectorMode) {
    headingTitle = file.name;
    details = inspectorMode === 'material'
      ? [asset?.name, file.type.toUpperCase(), file.filename].filter(Boolean).join(' · ')
      : ['Texture', asset?.name, file.filename].filter(Boolean).join(' · ');
    effectiveHeadingOwner = inspectorMode === 'material'
      ? { file, asset }
      : headingOwner;
  } else if (file) {
    headingTitle = asset?.name || file.name;
    details = fileDetails(file, asset);
    if (modelTypes.has(file.type) || file.type === 'blend') effectiveHeadingOwner = { file, asset };
  } else {
    headingTitle = folderHeading(currentFolder, assetURL);
    details = folderDetails(currentFolder);
  }

  const downloads = effectiveHeadingOwner
    ? headingDownloadFiles(effectiveHeadingOwner, assetIndex)
    : [];
  const headingDownloads = downloads.length ? (
    <HeadingDownloads files={downloads} assetURL={assetURL} />
  ) : undefined;

  const showViewer = Boolean(galleryViewer || detailsMount);
  const showListing = Boolean(galleryListing || folderListing);
  const viewer = galleryViewer || detailsMount;
  const listing = galleryListing || folderListing;
  const titleText = directGalleryFile && selectedGalleryFile
    ? selectedGalleryFile.name
    : file && !inspectorMode
      ? asset?.name || file.name
      : undefined;
  const currentHeadingTitle = titleText || headingTitle;

  return (
    <AssetBrowserShell
      snapshot={snapshot}
      headingTitle={currentHeadingTitle}
      headingDownloads={headingDownloads}
      headingControls={controls}
      headingRef={headingRef}
      details={details}
      filterStatus={filterStatus}
      showViewer={showViewer}
      showListing={showListing}
      viewer={viewer}
      listing={listing}
      viewerRef={viewerRef}
    />
  );
}
