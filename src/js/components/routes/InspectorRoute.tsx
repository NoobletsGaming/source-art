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
  owner?: HeadingDownloadOwner;
  onHeadingDownloadOwnerChange?: (owner?: BrowserFile, asset?: StructuredAsset) => void;
}

function InspectorRouteContent({
  file,
  asset,
  route,
  inspectorMode,
  index,
  routeSignal,
  owner,
  onHeadingDownloadOwnerChange,
}: InspectorRouteContentProps) {
  const effectiveHeadingOwner = inspectorMode === 'material' ? { file, asset } : owner;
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
      route={route}
      inspectorMode={inspectorMode}
      index={index}
      routeSignal={routeSignal}
      onHeadingDownloadOwnerChange={onHeadingDownloadOwnerChange}
    />
  );

  return <AssetRouteLayout title={file.name} details={details} downloads={downloads} viewer={viewer} listing={null} />;
}

function TextureInspectorRoute(props: InspectorRouteProps) {
  const [owner, setOwner] = useState<HeadingDownloadOwner>();
  const onHeadingDownloadOwnerChange = useCallback((file?: BrowserFile, asset?: StructuredAsset) => {
    if (props.routeSignal.aborted) return;
    setOwner(file ? { file, asset } : undefined);
  }, [props.routeSignal]);

  return <InspectorRouteContent {...props} owner={owner} onHeadingDownloadOwnerChange={onHeadingDownloadOwnerChange} />;
}

function MaterialInspectorRoute(props: InspectorRouteProps) {
  return <InspectorRouteContent {...props} owner={{ file: props.file, asset: props.asset }} />;
}

export function InspectorRoute(props: InspectorRouteProps) {
  return props.inspectorMode === 'texture'
    ? <TextureInspectorRoute {...props} />
    : <MaterialInspectorRoute {...props} />;
}
