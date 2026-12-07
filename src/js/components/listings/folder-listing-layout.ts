import { audioTypes, imageTypes } from '../../domain/asset-index.ts';
import { isSoundEffectsRoot } from '../../domain/collection-paths.ts';
import type { BrowserFile, BrowserFolder } from '../../domain/asset-index.ts';
import { getFilteredFolderItems } from './folder-listing-models.ts';
import type { FolderView } from '../FolderControls';

interface FolderListingPlanBase {
  count: number;
  hasFilter: boolean;
}

export type FolderListingSection =
  | { type: 'folders'; items: BrowserFolder[] }
  | { type: 'audio'; items: BrowserFile[] }
  | { type: 'images'; items: BrowserFile[] }
  | { type: 'files'; items: BrowserFile[] };

export type FolderListingPlan =
  | (FolderListingPlanBase & {
    layout: 'empty';
  })
  | (FolderListingPlanBase & {
    layout: 'list';
    soundEffects: boolean;
    sections: FolderListingSection[];
  })
  | (FolderListingPlanBase & {
    layout: 'sound-effects' | 'grid';
    sections: FolderListingSection[];
  });

function sectionsOf(...sections: FolderListingSection[]): FolderListingSection[] {
  return sections.filter(section => section.items.length > 0);
}

export function planFolderListing(
  folder: BrowserFolder,
  view: FolderView,
  filter: string,
  selectedTags: ReadonlySet<string>,
): FolderListingPlan {
  const { folders, files } = getFilteredFolderItems(folder, filter, selectedTags);
  const count = folders.length + files.length;
  const hasFilter = Boolean(filter.trim() || selectedTags.size);

  if (hasFilter && !count) return { layout: 'empty', count, hasFilter };

  if (view === 'list') {
    return {
      layout: 'list',
      count,
      hasFilter,
      soundEffects: isSoundEffectsRoot(folder.path),
      sections: sectionsOf(
        { type: 'folders', items: folders },
        { type: 'files', items: files },
      ),
    };
  }

  if (isSoundEffectsRoot(folder.path)) {
    const audioFiles = files.filter(file => audioTypes.has(file.type));
    const otherFiles = files.filter(file => !audioTypes.has(file.type));
    return {
      layout: 'sound-effects',
      count,
      hasFilter,
      sections: sectionsOf(
        { type: 'folders', items: folders },
        { type: 'audio', items: audioFiles },
        { type: 'files', items: otherFiles },
      ),
    };
  }

  const imageFiles = files.filter(file => imageTypes.has(file.type));
  const otherFiles = files.filter(file => !imageTypes.has(file.type));
  return {
    layout: 'grid',
    count,
    hasFilter,
    sections: sectionsOf(
      { type: 'folders', items: folders },
      { type: 'images', items: imageFiles },
      { type: 'files', items: otherFiles },
    ),
  };
}

export function folderListingStatus(plan: Pick<FolderListingPlan, 'count' | 'hasFilter'>): string {
  return plan.hasFilter ? `${plan.count} ${plan.count === 1 ? 'result' : 'results'} in this folder` : '';
}
