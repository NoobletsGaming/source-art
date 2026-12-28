import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { isAudioCollectionPath } from '../../domain/collection-paths';
import { countValidChildren, isWavFile } from './folder-count';
import type { BrowserFile, BrowserFolder } from '../../domain/asset-index';

function getFolderFileCount(folder: BrowserFolder) {
  const wavOnly = isAudioCollectionPath(folder.path);
  return countValidChildren(folder, wavOnly ? isWavFile : undefined);
}

export function CountBadge({
  folder,
  className,
  children,
}: {
  folder: BrowserFolder;
  className: string;
  children?: string;
}) {
  const count = getFolderFileCount(folder);

  return (
    <span className={className} aria-hidden="true">
      {count.toLocaleString()}{children}
    </span>
  );
}

export function FolderRouteLink({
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
  const wavOnly = isAudioCollectionPath(folder.path);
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

export function PreviewTile({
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
