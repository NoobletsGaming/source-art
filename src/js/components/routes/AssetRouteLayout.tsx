import type { ReactElement, ReactNode } from 'react';
import { assetURL } from '../../asset-url.js';
import type { BrowserFile, BrowserFolder } from '../../domain/asset-index';
import type { StructuredAsset } from '../../inventory-types';
import { AssetHeading } from '../shared/AssetHeading';

interface AssetRouteLayoutProps {
  title: ReactNode;
  details: ReactNode;
  downloads?: ReactNode;
  controls?: ReactNode;
  filterStatus?: string;
  viewer: ReactElement | null;
  listing: ReactElement | null;
}

export function AssetRouteLayout({
  title,
  details,
  downloads,
  controls,
  filterStatus = '',
  viewer,
  listing,
}: AssetRouteLayoutProps) {
  return (
    <>
      <AssetHeading title={title} downloads={downloads} controls={controls} />
      <p id="details" className="asset-details">{details}</p>
      <p className="folder-controls__status" data-filter-status role="status">{filterStatus}</p>
      <div id="panel">
        <div className="workspace__viewer" data-viewer-root hidden={viewer === null}>{viewer}</div>
        <div className="workspace__listing" data-listing-root hidden={listing === null}>{listing}</div>
      </div>
    </>
  );
}

export function folderHeading(folder: BrowserFolder): ReactNode {
  return (
    <>
      {folder.metadata?.heading_image && (
        <img className="asset-title__illustration" src={assetURL(folder.metadata.heading_image)} alt="" />
      )}
      {folder.name}
    </>
  );
}

export function folderDetails(folder: BrowserFolder): ReactNode {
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

export function fileDetails(file: BrowserFile, asset: StructuredAsset | undefined): string {
  const title = asset?.name || file.name;
  return [file.type.toUpperCase(), asset?.id || file.id, title !== file.filename ? file.filename : '']
    .filter(Boolean)
    .join(' · ');
}
