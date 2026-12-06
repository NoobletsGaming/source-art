import type { IconNode } from 'lucide';
import type { AssetFolderMetadata } from '../inventory-types';
import {
  AudioLines,
  BriefcaseBusiness,
  Dice6,
  Flower2,
  Folder,
  Leaf,
  Lightbulb,
  Map,
  Mountain,
  Package,
  SquareMenu,
  Trees,
  UsersRound,
} from '../icons.js';

export interface FolderIconSource {
  path: string;
  metadata?: Pick<AssetFolderMetadata, 'icon'>;
}

const categoryIcons: Record<string, IconNode> = {
  audio: AudioLines,
  characters: UsersRound,
  concepts: Lightbulb,
  environment: Trees,
  gear: BriefcaseBusiness,
  items: Package,
};

const metadataIcons: Record<string, IconNode> = {
  folder: Folder,
  trees: Trees,
  audio: AudioLines,
  characters: UsersRound,
  concepts: Lightbulb,
  environment: Trees,
  gear: BriefcaseBusiness,
  items: Package,
  flower: Flower2,
  leaf: Leaf,
  mountain: Mountain,
  map: Map,
  'square-menu': SquareMenu,
  'dice-6': Dice6,
};

export function getFolderIcon(folder: FolderIconSource): IconNode {
  const icon = folder.metadata?.icon;
  if (icon && metadataIcons[icon]) return metadataIcons[icon];
  const category = folder.path.split('/')[0];
  return !folder.path.includes('/') ? categoryIcons[category] ?? Folder : Folder;
}
