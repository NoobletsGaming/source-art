declare module '*.scss';

declare module 'virtual:asset-inventory' {
  import type { AssetInventoryData } from '../js/inventory-types';

  const inventory: AssetInventoryData['records'];
  export const folderMetadata: AssetInventoryData['folderMetadata'];
  export const structuredAssets: AssetInventoryData['structuredAssets'];
  export default inventory;
}
