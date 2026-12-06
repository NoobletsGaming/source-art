import { useLayoutEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { StructuredAsset } from '../../inventory-types';
import { ChevronRight } from '../../icons.js';
import { LucideIcon } from '../LucideIcon';
import { getFolderIcon } from '../folder-icons';
import type { BrowserFolder } from '../listings/folder-listing-models';

export interface FolderTreeProps {
  root: BrowserFolder;
  folders: ReadonlyMap<string, BrowserFolder>;
  files: ReadonlyMap<string, unknown>;
  assetsByFolder: ReadonlyMap<string, StructuredAsset>;
  currentPath: string;
  activeFolderPath: string;
  href: (path: string) => string;
}

interface FolderLinkProps {
  folder: BrowserFolder;
  currentPath: string;
  activeFolderPath: string;
  href: (path: string) => string;
}

interface FolderBranchProps {
  folder: BrowserFolder;
  assetsByFolder: ReadonlyMap<string, StructuredAsset>;
  currentPath: string;
  activeFolderPath: string;
  href: (path: string) => string;
  expandedPaths: ReadonlySet<string>;
  setExpandedPaths: Dispatch<SetStateAction<Set<string>>>;
}

function FolderLink({ folder, currentPath, activeFolderPath, href }: FolderLinkProps) {
  return (
    <a
      className="folder-tree__link"
      href={href(folder.path)}
      aria-current={folder.path === currentPath ? 'location' : undefined}
      data-active-folder={folder.path === activeFolderPath ? 'true' : undefined}
    >
      <LucideIcon definition={getFolderIcon(folder)} className="folder-tree__icon" />
      <span className="folder-tree__name">{folder.name}</span>
    </a>
  );
}

function FolderBranch({
  folder,
  assetsByFolder,
  currentPath,
  activeFolderPath,
  href,
  expandedPaths,
  setExpandedPaths,
}: FolderBranchProps) {
  const asset = assetsByFolder.get(folder.path);
  if (folder.path.startsWith('characters/') && asset?.id === folder.path) {
    const activePath = activeFolderPath.startsWith(folder.path + '/') ? folder.path : activeFolderPath;
    return (
      <div className="folder-tree__label folder-tree__label--entity">
        <FolderLink folder={folder} currentPath={currentPath} activeFolderPath={activePath} href={href} />
      </div>
    );
  }

  const isOpen = expandedPaths.has(folder.path);
  const toggleExpanded = (open: boolean) => {
    setExpandedPaths(previous => {
      const next = new Set(previous);
      if (open) next.add(folder.path);
      else next.delete(folder.path);
      return next;
    });
  };

  return (
    <details
      className="folder-tree__branch"
      data-path={folder.path}
      open={isOpen}
      onToggle={event => toggleExpanded(event.currentTarget.open)}
    >
      <summary className="folder-tree__label">
        <LucideIcon definition={ChevronRight} className="folder-tree__disclosure" />
        <FolderLink folder={folder} currentPath={currentPath} activeFolderPath={activeFolderPath} href={href} />
      </summary>
      <div className="folder-tree__children">
        {folder.folders.map(child => (
          <FolderBranch
            key={child.path}
            folder={child}
            assetsByFolder={assetsByFolder}
            currentPath={currentPath}
            activeFolderPath={activeFolderPath}
            href={href}
            expandedPaths={expandedPaths}
            setExpandedPaths={setExpandedPaths}
          />
        ))}
      </div>
    </details>
  );
}

function currentBranchPaths(path: string, isFile: boolean): string[] {
  const parts = path.split('/').filter(Boolean);
  if (isFile) parts.pop();
  return parts.map((_, index) => parts.slice(0, index + 1).join('/'));
}

export function FolderTree({
  root,
  folders,
  files,
  assetsByFolder,
  currentPath,
  activeFolderPath,
  href,
}: FolderTreeProps) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set());
  const isCurrentFile = files.has(currentPath);

  useLayoutEffect(() => {
    const currentBranches = currentBranchPaths(currentPath, isCurrentFile);
    if (!currentBranches.length) return;
    setExpandedPaths(previous => new Set([...previous, ...currentBranches]));
  }, [currentPath, isCurrentFile]);

  return (
    <nav id="tree" className="folder-tree" aria-label="Source folders">
      <a
        className="folder-tree__root-link"
        href={href('')}
        aria-current={currentPath === '' ? 'location' : undefined}
        data-active-folder={activeFolderPath === '' ? 'true' : undefined}
      >
        <span>{root.name}</span>
        <img className="folder-tree__brandmark" src={`${import.meta.env.BASE_URL}strawberry.svg`} alt="" aria-hidden="true" />
      </a>
      {root.folders.map(folder => (
        <FolderBranch
          key={folder.path}
          folder={folder}
          assetsByFolder={assetsByFolder}
          currentPath={currentPath}
          activeFolderPath={activeFolderPath}
          href={href}
          expandedPaths={expandedPaths}
          setExpandedPaths={setExpandedPaths}
        />
      ))}
    </nav>
  );
}
