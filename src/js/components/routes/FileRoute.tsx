import { modelTypes } from '../../domain/asset-index';
import { AssetHeadingDownloads } from '../viewer/AssetHeadingDownloads';
import { StandardAssetDetail } from '../viewer/StandardAssetDetail';
import type { StandardAssetDetailProps } from '../viewer/asset-detail-types';
import { AssetRouteLayout, fileDetails } from './AssetRouteLayout';

export type FileRouteProps = StandardAssetDetailProps;

export function FileRoute({ file, asset, route, index, routeSignal, onSelectSlot }: FileRouteProps) {
  const downloads = modelTypes.has(file.type) || file.type === 'blend'
    ? <AssetHeadingDownloads file={file} asset={asset} files={index.files} />
    : null;
  const viewer = (
    <StandardAssetDetail
      file={file}
      asset={asset}
      route={route}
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
