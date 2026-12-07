import type { CSSProperties } from 'react';
import { imageTypes } from '../../domain/asset-index';
import { isConceptsDescendant } from '../../domain/collection-paths';
import type { BrowserFile, BrowserFolder } from '../../domain/asset-index';
import { getFolderIcon } from '../folder-icons';
import { LucideIcon } from '../LucideIcon';
import { CountBadge, FolderRouteLink, PreviewTile } from './folder-listing-shared';

export interface FolderCardProps {
  folder: BrowserFolder;
  href: (path: string) => string;
  assetURL: (path: string) => string;
}

interface FolderCardPresentationProps extends FolderCardProps {
  contactSheet: boolean;
}

function collectFolderFiles(folder: BrowserFolder): BrowserFile[] {
  return [...folder.files, ...folder.folders.flatMap(collectFolderFiles)];
}

function FolderCardPresentation({
  folder,
  href,
  assetURL,
  contactSheet,
}: FolderCardPresentationProps) {
  const conceptFiles = isConceptsDescendant(folder.path) ? collectFolderFiles(folder) : [];
  const previews: BrowserFile[] = conceptFiles.filter(file => imageTypes.has(file.type)).slice(0, 3);
  const coverImage = folder.metadata?.cover_image;
  const hasPreviews = previews.length > 0;
  const cardClassName = [
    'folder-card',
    hasPreviews ? 'folder-card--interactive' : '',
    contactSheet ? 'folder-card--contact-sheet' : '',
  ].filter(Boolean).join(' ');
  const folderLink = (
    <FolderRouteLink
      folder={folder}
      href={href(folder.path)}
      className={hasPreviews ? 'folder-card__folder-link' : 'folder-card'}
    />
  );
  const icon = getFolderIcon(folder);
  const countClass = contactSheet ? 'file-row__format' : 'folder-card__count';
  const badgeText = contactSheet ? ` ${conceptFiles.length === 1 ? 'file' : 'files'}` : undefined;
  const artContents = hasPreviews ? (
    <span className="folder-card__previews">
      {previews.map(file => (
        <PreviewTile key={file.path} file={file} href={href(file.path)} assetURL={assetURL} />
      ))}
      {conceptFiles.length > previews.length && (
        <span className="folder-card__more">
          <span className="folder-card__more-count">+{(conceptFiles.length - previews.length).toLocaleString()}</span>
          <span className="folder-card__more-dots">…</span>
        </span>
      )}
    </span>
  ) : coverImage ? (
    <img className="folder-card__image" src={assetURL(coverImage)} alt="" loading="lazy" />
  ) : (
    <LucideIcon definition={icon} className="folder-card__icon" />
  );
  const tileCount = previews.length
    ? previews.length + Number(conceptFiles.length > previews.length)
    : 1;
  const artStyle = { '--preview-tile-count': tileCount } as CSSProperties;
  const art = (
    <span className="folder-card__art" style={contactSheet ? artStyle : undefined}>
      {artContents}
      {!hasPreviews && !contactSheet && (
        <CountBadge folder={folder} className={countClass}>
          {badgeText}
        </CountBadge>
      )}
    </span>
  );

  if (contactSheet) {
    const contents = (
      <>
        {hasPreviews && folderLink}
        <span className="folder-card__heading">
          <LucideIcon definition={icon} className="folder-card__heading-icon" />
          <span className="folder-card__name">{folder.name}</span>
          <CountBadge folder={folder} className={countClass}>{badgeText}</CountBadge>
        </span>
        {(hasPreviews || coverImage) && art}
      </>
    );
    return hasPreviews
      ? <div className={cardClassName}>{contents}</div>
      : <FolderRouteLink folder={folder} href={href(folder.path)} className={cardClassName}>{contents}</FolderRouteLink>;
  }

  if (hasPreviews) {
    return (
      <div className={cardClassName}>
        {folderLink}
        {art}
        <span className="folder-card__name">{folder.name}</span>
      </div>
    );
  }

  return (
    <FolderRouteLink folder={folder} href={href(folder.path)} className={cardClassName}>
      {art}
      <span className="folder-card__name">{folder.name}</span>
    </FolderRouteLink>
  );
}

export function FolderCard(props: FolderCardProps) {
  return <FolderCardPresentation {...props} contactSheet={false} />;
}

export function FolderContactSheet(props: FolderCardProps) {
  return <FolderCardPresentation {...props} contactSheet />;
}
