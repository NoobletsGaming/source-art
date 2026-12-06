declare module '*.scss';

declare module 'virtual:asset-inventory' {
  import type {
    AssetFolderMetadataByPath,
    AssetInventoryRecord,
    StructuredAsset,
  } from '../js/inventory-types';

  const inventory: AssetInventoryRecord[];
  export const folderMetadata: AssetFolderMetadataByPath;
  export const structuredAssets: StructuredAsset[];
  export default inventory;
}
