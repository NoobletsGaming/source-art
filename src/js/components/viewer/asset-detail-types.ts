import type { AssetIndex, BrowserFile } from '../../domain/asset-index';
import type { AssetView, ResolvedAssetRoute } from '../../asset-route';
import type { StructuredAsset } from '../../inventory-types';

export type AssetDetailIndex = Pick<AssetIndex, 'files' | 'folders' | 'uniqueAssetByFile' | 'assetsByFamily'>;
export type AssetDetailRoute = Pick<ResolvedAssetRoute, 'path' | 'view' | 'owner' | 'slot'>;

export interface AssetDetailProps {
  file: BrowserFile;
  asset?: StructuredAsset;
  route: AssetDetailRoute;
  index: AssetDetailIndex;
  routeSignal: AbortSignal;
}

export interface StandardAssetDetailProps extends AssetDetailProps {
  onSelectSlot?: (slotId: string) => void;
}

export interface InspectorAssetDetailProps extends AssetDetailProps {
  inspectorMode: AssetView;
  onHeadingDownloadOwnerChange?: (owner?: BrowserFile, asset?: StructuredAsset) => void;
}
