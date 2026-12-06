import { useCallback, useState } from 'react';
import { assetURL } from '../../asset-url.js';
import { imageTypes } from '../../domain/asset-index';
import type { BrowserFile, BrowserFolder } from '../../domain/asset-index';
import type { StructuredAsset } from '../../inventory-types';
import { ConceptGallery } from '../gallery/ConceptGallery';
import { FolderListings } from '../listings/FolderListings';
import { AssetRouteLayout, fileDetails, folderDetails, folderHeading } from './AssetRouteLayout';

export interface GalleryRouteProps {
  folder: BrowserFolder;
  initialFile?: BrowserFile;
  asset?: StructuredAsset;
  href: (path: string) => string;
  routeSignal: AbortSignal;
}

export function GalleryRoute({ folder, initialFile, asset, href, routeSignal }: GalleryRouteProps) {
  const [selectedFile, setSelectedFile] = useState<BrowserFile>();
  const [filterStatus, setFilterStatus] = useState('');
  const onSelectionChange = useCallback((file: BrowserFile) => setSelectedFile(file), []);
  const reportVisibleCount = useCallback((count: number, hasFilter: boolean) => {
    setFilterStatus(hasFilter ? `${count} ${count === 1 ? 'result' : 'results'} in this folder` : '');
  }, []);
  const gallery = (
    <ConceptGallery
      folder={folder}
      initialFile={initialFile}
      assetURL={assetURL}
      routeSignal={routeSignal}
      onUserSelectionChange={onSelectionChange}
    />
  );
  const otherFiles = folder.files.filter(candidate => !imageTypes.has(candidate.type));
  const listingFolder = { ...folder, files: otherFiles };
  const listing = otherFiles.length || folder.folders.length ? (
    <FolderListings
      folder={listingFolder}
      view="list"
      filter=""
      selectedTags={new Set()}
      href={href}
      assetURL={assetURL}
      onVisibleCountChange={reportVisibleCount}
    />
  ) : null;
  const title = initialFile
    ? selectedFile?.name || asset?.name || initialFile.name
    : folderHeading(folder);
  const details = initialFile
    ? selectedFile
      ? [selectedFile.type.toUpperCase(), selectedFile.id,
        selectedFile.name !== selectedFile.filename ? selectedFile.filename : ''].filter(Boolean).join(' · ')
      : fileDetails(initialFile, asset)
    : folderDetails(folder);

  return (
    <AssetRouteLayout
      title={title}
      details={details}
      filterStatus={filterStatus}
      viewer={gallery}
      listing={listing}
    />
  );
}
