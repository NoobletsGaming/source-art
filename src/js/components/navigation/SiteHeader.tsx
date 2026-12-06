import type { Ref } from 'react';
import { Menu, Search } from '../../icons.js';
import { LucideIcon } from '../LucideIcon';

export interface SiteHeaderProps {
  searchTriggerRef?: Ref<HTMLButtonElement>;
  foldersTriggerRef?: Ref<HTMLButtonElement>;
  searchLabel?: string;
  searchText?: string;
  foldersOpen?: boolean;
  foldersControlsId?: string;
  onSearchOpen: () => void;
  onFoldersToggle: () => void;
  className?: string;
  isInert?: boolean;
}

export function SiteHeader({
  searchTriggerRef,
  foldersTriggerRef,
  searchLabel = 'Find an asset',
  searchText = 'Search',
  foldersOpen = false,
  foldersControlsId = 'folder-drawer',
  onSearchOpen,
  onFoldersToggle,
  className,
  isInert = false,
}: SiteHeaderProps) {
  const baseUrl = import.meta.env.BASE_URL;
  const classes = ['site-header', className].filter(Boolean).join(' ');

  return (
    <header className={classes} inert={isInert || undefined}>
      <a className="site-header__brand" href={baseUrl} aria-label="Strawberry Hollow home">
        <img
          className="site-header__wordmark site-header__wordmark--dark"
          src={`${baseUrl}branding/strawberry-hollow-wordmark-dark.svg`}
          alt=""
        />
        <img
          className="site-header__wordmark site-header__wordmark--light"
          src={`${baseUrl}branding/strawberry-hollow-wordmark-light.svg`}
          alt=""
        />
      </a>
      <button
        ref={searchTriggerRef}
        className="site-header__search"
        type="button"
        data-open-search
        aria-label={searchLabel}
        aria-haspopup="dialog"
        aria-controls="asset-search"
        aria-keyshortcuts="/"
        onClick={onSearchOpen}
      >
        <LucideIcon definition={Search} className="site-header__search-icon" />
        <span>{searchText}</span>
        <kbd>/</kbd>
      </button>
      <button
        className="site-header__folders"
        type="button"
        data-open-folders
        aria-label="Folders"
        aria-controls={foldersControlsId}
        aria-expanded={foldersOpen}
        ref={foldersTriggerRef}
        onClick={onFoldersToggle}
      >
        <LucideIcon definition={Menu} className="site-header__folders-icon" />
        <span>Folders</span>
      </button>
      <button
        className="site-header__theme"
        type="button"
        data-theme-toggle
        aria-label="Switch theme"
        title="Switch theme"
      />
    </header>
  );
}
