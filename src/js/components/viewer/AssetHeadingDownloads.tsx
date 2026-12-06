import { useEffect, useMemo, useRef, useId } from 'react';
import { modelTypes, type BrowserFile } from '../../domain/asset-index';
import type { StructuredAsset } from '../../inventory-types';
import { assetURL } from '../../asset-url.js';
import { AssetDownloadLink } from '../shared/AssetDownloadLink';
import { modelFormatPriority } from './asset-detail-helpers';

export interface AssetHeadingDownloadsProps {
  file?: BrowserFile;
  asset?: StructuredAsset;
  files: ReadonlyMap<string, BrowserFile>;
}

function HeadingDownload({ file }: { file: BrowserFile }) {
  const id = useId().replaceAll(':', '');
  const format = file.type.toUpperCase();
  const label = file.type === 'blend' ? 'Download Blender source file' : `Download ${format} model`;
  const descriptionId = `heading-download-filename-${id}`;

  return (
    <span className="content-heading__download" onPointerLeave={event => event.currentTarget.removeAttribute('data-tooltip-dismissed')}>
      <AssetDownloadLink
        href={assetURL(file.path)}
        filename={file.filename}
        label={label}
        className="asset-source-link"
        iconOnly
        aria-describedby={descriptionId}
        onBlur={event => event.currentTarget.parentElement?.removeAttribute('data-tooltip-dismissed')}
      />
      <span className="content-heading__download-tooltip" role="tooltip">
        <strong>{label}</strong>
        <span className="content-heading__download-filename" id={descriptionId}>{file.filename}</span>
      </span>
    </span>
  );
}

export function AssetHeadingDownloads({ file, asset, files }: AssetHeadingDownloadsProps) {
  const labelRef = useRef<HTMLSpanElement>(null);
  const downloadPaths = useMemo(() => {
    if (!file) return [];
    const selectedVariant = asset?.modelVariants?.find(variant => variant.paths.includes(file.path));
    const assetModelPaths = selectedVariant?.paths || asset?.models || [];
    const modelPaths = [...new Set([...assetModelPaths, ...(modelTypes.has(file.type) ? [file.path] : [])])];
    const sourcePaths = [...new Set([
      ...(asset?.sources || []).filter(path => files.get(path)?.type === 'blend'),
      ...(file.type === 'blend' ? [file.path] : []),
    ])];
    const sortedModels = [...modelPaths].sort((first, second) =>
      modelFormatPriority.indexOf(files.get(first)?.type || '')
      - modelFormatPriority.indexOf(files.get(second)?.type || ''));
    return [...sortedModels, ...sourcePaths.filter(path => !modelPaths.includes(path))];
  }, [asset, file, files]);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const host = labelRef.current?.parentElement;
      host?.querySelectorAll('.content-heading__download:is(:hover, :focus-within)').forEach(item => {
        item.setAttribute('data-tooltip-dismissed', '');
      });
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, []);

  const downloads = downloadPaths.flatMap(path => {
    const member = files.get(path);
    return member ? [{ path, member }] : [];
  });
  if (!downloads.length) return null;

  return (
    <>
      <span ref={labelRef} className="content-heading__download-label">Download:</span>
      {downloads.map(({ path, member }) => <HeadingDownload key={path} file={member} />)}
    </>
  );
}
