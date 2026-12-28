import { serializeAssetRouteHash } from '../../asset-route';
import type { StructuredAsset } from '../../inventory-types';
import type { AssetDetailIndex } from './asset-detail-types';

export const modelFormatPriority = ['glb', 'gltf', 'fbx', 'obj'];

export type ScopedHrefValues = Partial<Record<'asset' | 'view' | 'owner' | 'slot', string>>;

export function scopedHref(path: string, values: ScopedHrefValues = {}): string {
  return serializeAssetRouteHash({ path, values });
}

export function assetForModel(
  ownerModelPath: string,
  asset: StructuredAsset | undefined,
  index: AssetDetailIndex,
): StructuredAsset | undefined {
  if (asset?.models.includes(ownerModelPath)) return asset;
  return index.uniqueAssetByFile.get(ownerModelPath) || undefined;
}
