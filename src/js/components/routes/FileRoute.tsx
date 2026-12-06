import { modelTypes } from '../../domain/asset-index';
import { AssetHeadingDownloads } from '../viewer/AssetHeadingDownloads';
import { StandardAssetDetail } from '../viewer/StandardAssetDetail';
import type { StandardAssetDetailProps } from '../viewer/asset-detail-types';
import { AssetRouteLayout, fileDetails } from './AssetRouteLayout';

export function FileRoute({ file, asset, slot, index, routeSignal, onSelectSlot }: StandardAssetDetailProps) {
  const downloads = modelTypes.has(file.type) || file.type === 'blend'
    ? <AssetHeadingDownloads file={file} asset={asset} files={index.files} />
    : null;
  const viewer = (
    <StandardAssetDetail
      file={file}
      asset={asset}
      slot={slot}
      index={index}
      routeSignal={routeSignal}
      onSelectSlot={onSelectSlot}
    />
  );

  return (
    <AssetRouteLayout
      title={asset?.name || file.name}
      details={fileDetails(file, asset)}
      downloads={downloads}
      viewer={viewer}
      listing={null}
    />
  );
}
