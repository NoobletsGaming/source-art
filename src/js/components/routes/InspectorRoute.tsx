import { useCallback, useState } from 'react';
import type { BrowserFile } from '../../domain/asset-index';
import type { StructuredAsset } from '../../inventory-types';
import { MaterialInspectorDetail } from '../viewer/MaterialInspectorDetail';
import { AssetHeadingDownloads } from '../viewer/AssetHeadingDownloads';
import type { InspectorAssetDetailProps } from '../viewer/asset-detail-types';
import { AssetRouteLayout } from './AssetRouteLayout';

export type InspectorRouteProps = Omit<InspectorAssetDetailProps, 'onHeadingDownloadOwnerChange'>;

interface HeadingDownloadOwner {
  file: BrowserFile;
  asset?: StructuredAsset;
}

interface InspectorRouteContentProps extends InspectorRouteProps {
  headingOwner?: HeadingDownloadOwner;
  onHeadingDownloadOwnerChange?: (owner?: BrowserFile, asset?: StructuredAsset) => void;
}

function InspectorRouteContent({
  file,
  asset,
  owner,
  slot,
  inspectorMode,
  index,
  routeSignal,
  headingOwner,
  onHeadingDownloadOwnerChange,
}: InspectorRouteContentProps) {
  const effectiveHeadingOwner = inspectorMode === 'material' ? { file, asset } : headingOwner;
  const downloads = effectiveHeadingOwner
    ? <AssetHeadingDownloads file={effectiveHeadingOwner.file} asset={effectiveHeadingOwner.asset} files={index.files} />
    : null;
  const details = inspectorMode === 'material'
    ? [asset?.name, file.type.toUpperCase(), file.filename].filter(Boolean).join(' · ')
    : ['Texture', asset?.name, file.filename].filter(Boolean).join(' · ');
  const viewer = (
    <MaterialInspectorDetail
      file={file}
      asset={asset}
      owner={owner}
      slot={slot}
      inspectorMode={inspectorMode}
      index={index}
      routeSignal={routeSignal}
      onHeadingDownloadOwnerChange={onHeadingDownloadOwnerChange}
    />
  );

  return <AssetRouteLayout title={file.name} details={details} downloads={downloads} viewer={viewer} listing={null} />;
}

function TextureInspectorRoute(props: InspectorRouteProps) {
  const [headingOwner, setHeadingOwner] = useState<HeadingDownloadOwner>();
  const onHeadingDownloadOwnerChange = useCallback((file?: BrowserFile, asset?: StructuredAsset) => {
    if (props.routeSignal.aborted) return;
    setHeadingOwner(file ? { file, asset } : undefined);
  }, [props.routeSignal]);

  return (
    <InspectorRouteContent
      {...props}
      headingOwner={headingOwner}
      onHeadingDownloadOwnerChange={onHeadingDownloadOwnerChange}
    />
  );
}

export function InspectorRoute(props: InspectorRouteProps) {
  return props.inspectorMode === 'texture'
    ? <TextureInspectorRoute {...props} />
    : <InspectorRouteContent {...props} />;
}
