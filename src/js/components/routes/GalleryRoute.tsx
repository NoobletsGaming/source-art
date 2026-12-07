import { useState } from 'react';
import { assetURL } from '../../asset-url.js';
import { imageTypes } from '../../domain/asset-index';
import type { BrowserFile, BrowserFolder } from '../../domain/asset-index';
import type { StructuredAsset } from '../../inventory-types';
import { ConceptGallery } from '../gallery/ConceptGallery';
import { FolderListings } from '../listings/FolderListings';
import { folderListingStatus, planFolderListing } from '../listings/folder-listing-layout';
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
  const gallery = (
    <ConceptGallery
      folder={folder}
      initialFile={initialFile}
      assetURL={assetURL}
      routeSignal={routeSignal}
      onUserSelectionChange={setSelectedFile}
    />
  );
  const otherFiles = folder.files.filter(candidate => !imageTypes.has(candidate.type));
  const listingFolder = { ...folder, files: otherFiles };
  const listingPlan = otherFiles.length || folder.folders.length
    ? planFolderListing(listingFolder, 'list', '', new Set())
    : null;
  const listing = listingPlan ? (
    <FolderListings
      plan={listingPlan}
      href={href}
      assetURL={assetURL}
    />
  ) : null;
  const currentFile = initialFile && (selectedFile ?? initialFile);
  const currentAsset = currentFile && currentFile.path === initialFile?.path ? asset : undefined;
  const title = currentFile ? currentAsset?.name || currentFile.name : folderHeading(folder);
  const details = currentFile ? fileDetails(currentFile, currentAsset) : folderDetails(folder);

  return (
    <AssetRouteLayout
      title={title}
      details={details}
      filterStatus={listingPlan ? folderListingStatus(listingPlan) : ''}
      viewer={gallery}
      listing={listing}
    />
  );
}
