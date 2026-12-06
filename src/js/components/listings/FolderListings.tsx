import { useEffect } from 'react';
import { AudioPlayer } from '../audio/AudioPlayer';
import { AssetCard } from './AssetCard';
import { FileRow } from './FileRow';
import { FolderCard } from './FolderCard';
import { FolderRow } from './FolderRow';
import { planFolderListing } from './folder-listing-layout';
import type { BrowserFolder, FolderView } from './folder-listing-models';

export type { BrowserFile, BrowserFolder, FolderView } from './folder-listing-models';

export interface FolderListingsProps {
  folder: BrowserFolder;
  view: FolderView;
  filter: string;
  selectedTags: ReadonlySet<string>;
  href: (path: string) => string;
  assetURL: (path: string) => string;
  onVisibleCountChange: (count: number, hasFilter: boolean) => void;
}

export function FolderListings({
  folder,
  view,
  filter,
  selectedTags,
  href,
  assetURL,
  onVisibleCountChange,
}: FolderListingsProps) {
  const plan = planFolderListing(folder, view, filter, selectedTags);

  useEffect(() => {
    onVisibleCountChange(plan.count, plan.hasFilter);
  }, [onVisibleCountChange, plan.count, plan.hasFilter]);

  if (plan.layout === 'empty') {
    return <p className="folder-empty">No items match this filter.</p>;
  }

  if (plan.layout === 'list') {
    if (!plan.count) return null;
    return (
      <div className={plan.soundEffects ? 'file-list file-list--sfx' : 'file-list'}>
        {plan.sections.flatMap(section => section.type === 'folders'
          ? section.items.map(child => (
            <FolderRow key={child.path} folder={child} href={href} assetURL={assetURL} />
          ))
          : section.items.map(file => (
            <FileRow key={file.path} file={file} href={href} assetURL={assetURL} />
          )))}
      </div>
    );
  }

  return (
    <>
      {plan.sections.map(section => {
        if (section.type === 'folders') {
          return (
            <div className="folder-list" key={section.type}>
              {section.items.map(child => (
                <FolderCard key={child.path} folder={child} href={href} assetURL={assetURL} />
              ))}
            </div>
          );
        }
        if (section.type === 'audio') {
          return (
            <div className="audio-grid" key={section.type}>
              {section.items.map(file => (
                <AudioPlayer key={file.path} file={file} display="card" assetURL={assetURL} />
              ))}
            </div>
          );
        }
        if (section.type === 'images') {
          return (
            <div className="asset-grid" key={section.type}>
              {section.items.map(file => (
                <AssetCard key={file.path} file={file} href={href} assetURL={assetURL} />
              ))}
            </div>
          );
        }
        return (
          <div className={plan.layout === 'sound-effects' ? 'file-list file-list--sfx' : 'file-list'} key={section.type}>
            {section.items.map(file => (
              <FileRow key={file.path} file={file} href={href} assetURL={assetURL} />
            ))}
          </div>
        );
      })}
    </>
  );
}
