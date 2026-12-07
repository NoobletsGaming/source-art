import type { BrowserFolder } from '../../domain/asset-index';
import { isConceptsDescendant } from '../../domain/collection-paths';
import { getFolderIcon } from '../folder-icons';
import { LucideIcon } from '../LucideIcon';
import { FolderContactSheet } from './FolderCard';
import { CountBadge, FolderRouteLink } from './folder-listing-shared';

export interface FolderRowProps {
  folder: BrowserFolder;
  href: (path: string) => string;
  assetURL: (path: string) => string;
}
export function FolderRow({ folder, href, assetURL }: FolderRowProps) {
  if (isConceptsDescendant(folder.path)) {
    return <FolderContactSheet folder={folder} href={href} assetURL={assetURL} />;
  }

  return (
    <FolderRouteLink folder={folder} href={href(folder.path)} className="file-row">
      <LucideIcon definition={getFolderIcon(folder)} className="file-row__icon" />
      <strong className="file-row__name">{folder.name}</strong>
      <CountBadge folder={folder} className="file-row__format" />
    </FolderRouteLink>
  );
}
