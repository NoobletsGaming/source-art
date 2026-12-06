import type { AssetIndex, BrowserFile } from '../../domain/asset-index';
import type { AssetView } from '../../asset-route';
import type { StructuredAsset } from '../../inventory-types';

export type AssetDetailIndex = Pick<AssetIndex, 'files' | 'folders' | 'uniqueAssetByFile' | 'assetsByFamily'>;

export interface AssetDetailProps {
  file: BrowserFile;
  asset?: StructuredAsset;
  index: AssetDetailIndex;
  routeSignal: AbortSignal;
}

export interface StandardAssetDetailProps extends AssetDetailProps {
  slot?: string;
  onSelectSlot?: (slotId: string) => void;
}

export interface InspectorAssetDetailProps extends AssetDetailProps {
  inspectorMode: AssetView;
  owner?: string;
  slot?: string;
  onHeadingDownloadOwnerChange?: (owner?: BrowserFile, asset?: StructuredAsset) => void;
}
