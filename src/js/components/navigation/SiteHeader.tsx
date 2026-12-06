import type { Ref } from 'react';
import { Menu, Search } from '../../icons.js';
import { LucideIcon } from '../LucideIcon';

export interface SiteHeaderProps {
  baseUrl?: string;
  searchTriggerRef?: Ref<HTMLButtonElement>;
  foldersTriggerRef?: Ref<HTMLButtonElement>;
  searchLabel?: string;
  searchText?: string;
  searchKeyHint?: string;
  foldersOpen?: boolean;
  foldersControlsId?: string;
  onSearchOpen: () => void;
  onFoldersToggle?: () => void;
  showBrand?: boolean;
  showFolders?: boolean;
  showThemeToggle?: boolean;
  className?: string;
  searchClassName?: string;
  isInert?: boolean;
}

export function SiteHeader({
  baseUrl = import.meta.env.BASE_URL,
  searchTriggerRef,
  foldersTriggerRef,
  searchLabel = 'Find an asset',
  searchText = 'Search',
  searchKeyHint = '/',
  foldersOpen = false,
  foldersControlsId = 'folder-drawer',
  onSearchOpen,
  onFoldersToggle,
  showBrand = true,
  showFolders = true,
  showThemeToggle = true,
  className,
  searchClassName,
  isInert = false,
}: SiteHeaderProps) {
  const classes = ['site-header', className].filter(Boolean).join(' ');
  const searchClasses = ['site-header__search', searchClassName].filter(Boolean).join(' ');

  return (
    <header className={classes} inert={isInert || undefined}>
      {showBrand && (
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
      )}
      <button
        ref={searchTriggerRef}
        className={searchClasses}
        type="button"
        data-open-search
        aria-label={searchLabel}
        aria-haspopup="dialog"
        aria-controls="asset-search"
        aria-keyshortcuts={searchKeyHint || undefined}
        onClick={onSearchOpen}
      >
        <LucideIcon definition={Search} className="site-header__search-icon" />
        <span>{searchText}</span>
        {searchKeyHint && <kbd>{searchKeyHint}</kbd>}
      </button>
      {showFolders && onFoldersToggle && (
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
      )}
      {showThemeToggle && (
        <button
          className="site-header__theme"
          type="button"
          data-theme-toggle
          aria-label="Switch theme"
          title="Switch theme"
        />
      )}
    </header>
  );
}
