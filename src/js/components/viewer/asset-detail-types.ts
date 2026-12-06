import type { AssetIndex, BrowserFile } from '../../domain/asset-index';
import type { ResolvedAssetRoute } from '../../asset-route';
import type { StructuredAsset } from '../../inventory-types';

export type AssetDetailIndex = Pick<AssetIndex, 'files' | 'folders' | 'uniqueAssetByFile' | 'assetsByFamily'>;
export type AssetDetailRoute = Pick<ResolvedAssetRoute, 'path' | 'view' | 'owner' | 'slot'>;

export interface AssetDetailViewProps {
  file: BrowserFile;
  asset?: StructuredAsset;
  route: AssetDetailRoute;
  index: AssetDetailIndex;
  routeSignal: AbortSignal;
  onHeadingDownloadOwnerChange?: (owner?: BrowserFile, asset?: StructuredAsset) => void;
}
