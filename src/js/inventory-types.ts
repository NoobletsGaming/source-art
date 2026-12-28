export interface AssetInventoryRecord {
  path: string;
  size: number;
  name?: string;
  id?: string;
}

export interface AssetFolderEntryMetadata {
  title?: string;
  description?: string;
  tags?: string[];
}

export interface AssetFolderMetadata {
  title?: string;
  icon?: string;
  heading_image?: string;
  cover_image?: string;
  hidden?: boolean;
  entries?: Partial<Record<string, AssetFolderEntryMetadata>>;
}

export interface StructuredAssetVariant {
  name: string;
  paths: string[];
}

export interface StructuredAsset {
  id: string;
  name: string;
  family?: string;
  folder?: string;
  models: string[];
  modelVariants: StructuredAssetVariant[];
  textures: string[];
  sources: string[];
}

export type AssetFolderMetadataByPath = Partial<Record<string, AssetFolderMetadata>>;

export interface AssetInventoryData {
  records: AssetInventoryRecord[];
  folderMetadata: AssetFolderMetadataByPath;
  structuredAssets: StructuredAsset[];
}
