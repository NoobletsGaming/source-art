import { useEffect, useLayoutEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { countValidChildren, isWavFile } from '../../folder-count.js';
import { getFolderIcon } from '../folder-icons';
import { LucideIcon } from '../LucideIcon';
import {
  FileText,
} from '../../icons.js';
import {
  audioTypes,
  collectFolderFiles,
  getVisibleFolderItems,
  imageTypes,
} from './folder-listing-models';
import type { BrowserFile, BrowserFolder, FolderView } from './folder-listing-models';

export type { BrowserFile, BrowserFolder, FolderView } from './folder-listing-models';

export interface FolderListingsProps {
  folder: BrowserFolder;
  view: FolderView;
  filter: string;
  selectedTags: ReadonlySet<string>;
  href: (path: string) => string;
  assetURL: (path: string) => string;
  onVisibleCountChange: (count: number, hasFilter: boolean) => void;
  renderAudioPlayer: (file: BrowserFile, display: 'row' | 'card') => HTMLElement;
}

function AudioPlayerHost({
  file,
  display,
  renderAudioPlayer,
}: {
  file: BrowserFile;
  display: 'row' | 'card';
  renderAudioPlayer: FolderListingsProps['renderAudioPlayer'];
}) {
  const host = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const player = renderAudioPlayer(file, display);
    host.current?.append(player);
    return () => player.remove();
  }, [display, file, renderAudioPlayer]);

  return <div ref={host} className="listing-audio-host" />;
}

function getFolderFileCount(folder: BrowserFolder) {
  const wavOnly = folder.path === 'audio' || folder.path.startsWith('audio/');
  return countValidChildren(folder, wavOnly ? isWavFile : undefined);
}

function CountBadge({
  folder,
  className,
  children,
}: {
  folder: BrowserFolder;
  className: string;
  children?: string;
}) {
  const count = getFolderFileCount(folder);
  const number = count.toLocaleString();

  return (
    <span className={className} aria-hidden="true">
      {number}{children}
    </span>
  );
}

function FolderRouteLink({
  folder,
  href,
  className,
  children,
}: {
  folder: BrowserFolder;
  href: string;
  className: string;
  children?: ReactNode;
}) {
  const count = getFolderFileCount(folder);
  const wavOnly = folder.path === 'audio' || folder.path.startsWith('audio/');
  const unit = wavOnly ? 'WAV file' : 'file';

  return (
    <a
      className={className}
      href={href}
      aria-label={`${folder.name}, ${count.toLocaleString()} ${unit}${count === 1 ? '' : 's'}`}
    >
      {children}
    </a>
  );
}

function PreviewTile({
  file,
  href,
  assetURL,
}: {
  file: BrowserFile;
  href: string;
  assetURL: (path: string) => string;
}) {
  const tile = useRef<HTMLAnchorElement>(null);
  const image = useRef<HTMLImageElement>(null);

  useLayoutEffect(() => {
    const tileElement = tile.current;
    const imageElement = image.current;
    if (!tileElement || !imageElement) return undefined;

    const updateCrop = () => {
      if (!imageElement.naturalWidth || !tileElement.clientWidth || !tileElement.clientHeight) return;
      const imageRatio = imageElement.naturalWidth / imageElement.naturalHeight;
      const tileRatio = tileElement.clientWidth / tileElement.clientHeight;
      tileElement.classList.toggle('folder-card__preview-tile--cropped', Math.abs(imageRatio / tileRatio - 1) > 0.01);
    };

    const observer = new ResizeObserver(updateCrop);
    observer.observe(tileElement);
    imageElement.addEventListener('load', updateCrop);
    updateCrop();

    return () => {
      observer.disconnect();
      imageElement.removeEventListener('load', updateCrop);
    };
  }, [file.path]);

  return (
    <a ref={tile} className="folder-card__preview-tile" href={href} aria-label={`View ${file.name}`}>
      <img ref={image} className="folder-card__preview" src={assetURL(file.path)} alt="" loading="lazy" />
    </a>
  );
}

function FolderCard({
  folder,
  href,
  assetURL,
  contactSheet = false,
}: {
  folder: BrowserFolder;
  href: (path: string) => string;
  assetURL: (path: string) => string;
  contactSheet?: boolean;
}) {
  const conceptFiles = folder.path.startsWith('concepts/') ? collectFolderFiles(folder) : [];
  const previews = conceptFiles.filter(file => imageTypes.has(file.type)).slice(0, 3);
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

function AssetCard({
  file,
  href,
  assetURL,
}: {
  file: BrowserFile;
  href: (path: string) => string;
  assetURL: (path: string) => string;
}) {
  return (
    <a className="asset-card" href={href(file.path)}>
      <span className="asset-card__thumb">
        {imageTypes.has(file.type)
          ? <img src={assetURL(file.path)} alt="" loading="lazy" />
          : <span className="asset-card__format">{file.type.toUpperCase()}</span>}
      </span>
      <strong className="asset-card__name">{file.name}</strong>
      {file.name !== file.filename && <small className="asset-card__filename">{file.filename}</small>}
    </a>
  );
}

function FileRow({
  file,
  href,
  assetURL,
  renderAudioPlayer,
}: {
  file: BrowserFile;
  href: (path: string) => string;
  assetURL: (path: string) => string;
  renderAudioPlayer: FolderListingsProps['renderAudioPlayer'];
}) {
  if (audioTypes.has(file.type)) {
    return <AudioPlayerHost file={file} display="row" renderAudioPlayer={renderAudioPlayer} />;
  }

  return (
    <a className="file-row" href={href(file.path)}>
      {file.path.startsWith('concepts/') && imageTypes.has(file.type)
        ? <img className="file-row__preview" src={assetURL(file.path)} alt="" loading="lazy" />
        : <LucideIcon definition={FileText} className="file-row__icon" />}
      <span className="file-row__text">
        <strong className="file-row__name">{file.name}</strong>
        {file.name !== file.filename && <small className="file-row__filename">{file.filename}</small>}
      </span>
      <span className="file-row__format">{file.type.toUpperCase()}</span>
    </a>
  );
}

function FolderRow({
  folder,
  href,
  assetURL,
}: {
  folder: BrowserFolder;
  href: (path: string) => string;
  assetURL: (path: string) => string;
}) {
  if (folder.path.startsWith('concepts/')) {
    return <FolderCard folder={folder} href={href} assetURL={assetURL} contactSheet />;
  }

  return (
    <FolderRouteLink folder={folder} href={href(folder.path)} className="file-row">
      <LucideIcon definition={getFolderIcon(folder)} className="file-row__icon" />
      <strong className="file-row__name">{folder.name}</strong>
      <CountBadge folder={folder} className="file-row__format" />
    </FolderRouteLink>
  );
}

export function FolderListings({
  folder,
  view,
  filter,
  selectedTags,
  href,
  assetURL,
  onVisibleCountChange,
  renderAudioPlayer,
}: FolderListingsProps) {
  const { folders, files } = getVisibleFolderItems(folder, filter, selectedTags);
  const count = folders.length + files.length;
  const hasFilter = Boolean(filter.trim() || selectedTags.size);
  const audioFolder = folder.path === 'audio/sfx';

  useEffect(() => {
    onVisibleCountChange(count, hasFilter);
  }, [count, hasFilter, onVisibleCountChange]);

  if (hasFilter && !count) {
    return <p className="folder-empty">No items match this filter.</p>;
  }

  if (view === 'list') {
    if (!count) return null;
    return (
      <div className={audioFolder ? 'file-list file-list--sfx' : 'file-list'}>
        {folders.map(child => (
          <FolderRow key={child.path} folder={child} href={href} assetURL={assetURL} />
        ))}
        {files.map(file => (
          <FileRow key={file.path} file={file} href={href} assetURL={assetURL} renderAudioPlayer={renderAudioPlayer} />
        ))}
      </div>
    );
  }

  if (audioFolder) {
    const audioFiles = files.filter(file => audioTypes.has(file.type));
    const otherFiles = files.filter(file => !audioTypes.has(file.type));
    return (
      <>
        {audioFiles.length > 0 && (
          <div className="audio-grid">
            {audioFiles.map(file => (
              <AudioPlayerHost key={file.path} file={file} display="card" renderAudioPlayer={renderAudioPlayer} />
            ))}
          </div>
        )}
        {otherFiles.length > 0 && (
          <div className="file-list file-list--sfx">
            {otherFiles.map(file => (
              <FileRow key={file.path} file={file} href={href} assetURL={assetURL} renderAudioPlayer={renderAudioPlayer} />
            ))}
          </div>
        )}
      </>
    );
  }

  const imageFiles = files.filter(file => imageTypes.has(file.type));
  const otherFiles = files.filter(file => !imageTypes.has(file.type));

  return (
    <>
      {folders.length > 0 && (
        <div className="folder-list">
          {folders.map(child => (
            <FolderCard key={child.path} folder={child} href={href} assetURL={assetURL} />
          ))}
        </div>
      )}
      {imageFiles.length > 0 && (
        <div className="asset-grid">
          {imageFiles.map(file => (
            <AssetCard key={file.path} file={file} href={href} assetURL={assetURL} />
          ))}
        </div>
      )}
      {otherFiles.length > 0 && (
        <div className="file-list">
          {otherFiles.map(file => (
            <FileRow key={file.path} file={file} href={href} assetURL={assetURL} renderAudioPlayer={renderAudioPlayer} />
          ))}
        </div>
      )}
    </>
  );
}
