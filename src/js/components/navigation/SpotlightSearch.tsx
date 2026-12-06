import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject, SyntheticEvent } from 'react';
import { X } from '../../icons.js';
import { LucideIcon } from '../LucideIcon';
import type { BrowserFile, BrowserFolder } from '../listings/folder-listing-models';

type SearchableItem = BrowserFolder | BrowserFile;

export interface SpotlightSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: ReadonlyMap<string, BrowserFolder>;
  files: ReadonlyMap<string, BrowserFile>;
  href: (path: string) => string;
  isHidden: (item: SearchableItem) => boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  openerRef: RefObject<HTMLElement | null>;
}

export function SpotlightSearch({
  open,
  onOpenChange,
  folders,
  files,
  href,
  isHidden,
  triggerRef,
  openerRef,
}: SpotlightSearchProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!normalizedQuery) return [];
    const entries = [...folders.values(), ...files.values()].filter(item => item.path && !isHidden(item));
    return entries.filter(item => {
      const id = 'id' in item ? item.id : undefined;
      return [item.path, item.name, id]
        .some(value => String(value ?? '').toLowerCase().includes(normalizedQuery));
    }).sort((first, second) => {
      const firstPrefix = first.name.toLowerCase().startsWith(normalizedQuery);
      const secondPrefix = second.name.toLowerCase().startsWith(normalizedQuery);
      return Number(secondPrefix) - Number(firstPrefix)
        || first.path.localeCompare(second.path, undefined, { numeric: true });
    });
  }, [files, folders, isHidden, normalizedQuery]);

  useLayoutEffect(() => {
    const dialogElement = dialog.current;
    if (!dialogElement) return;
    if (open && !dialogElement.open) {
      setQuery('');
      dialogElement.showModal();
      input.current?.focus();
    } else if (!open && dialogElement.open) {
      dialogElement.close();
    }
  }, [open]);

  const status = !normalizedQuery
    ? 'Type a name, path or asset ID.'
    : results.length > 40
      ? `Showing 40 of ${results.length} matches. Refine your search.`
      : results.length
        ? `${results.length}${results.length === 1 ? ' match' : ' matches'}`
        : 'No matches. Try a shorter name or path.';

  function restoreFocus() {
    if (dialog.current?.open) return;
    onOpenChange(false);
    const opener = openerRef.current;
    const target = opener?.isConnected && opener !== document.body ? opener : triggerRef.current;
    target?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.nativeEvent.isComposing || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const links = [...(list.current?.querySelectorAll<HTMLAnchorElement>('a') || [])];
    if (!links.length) return;
    const activeIndex = links.findIndex(link => link === document.activeElement);
    if (document.activeElement !== input.current && activeIndex < 0) return;

    event.preventDefault();
    if (document.activeElement === input.current) {
      (event.key === 'ArrowDown' ? links[0] : links.at(-1))?.focus();
    } else if (event.key === 'ArrowDown') {
      if (activeIndex < links.length - 1) links[activeIndex + 1].focus();
    } else if (activeIndex === 0) {
      input.current?.focus();
    } else {
      links[activeIndex - 1].focus();
    }
  }

  function handleEnter(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.nativeEvent.isComposing || event.key !== 'Enter' || document.activeElement !== input.current) return;
    const first = list.current?.querySelector('a');
    if (!first) return;
    event.preventDefault();
    first.click();
  }

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onOpenChange(false);
  }

  return (
    <dialog
      ref={dialog}
      className="spotlight"
      id="asset-search"
      aria-labelledby="asset-search-title"
      onClose={restoreFocus}
      onCancel={handleCancel}
      onKeyDown={event => {
        handleKeyDown(event);
        handleEnter(event);
      }}
    >
      <div className="spotlight__heading">
        <h2 id="asset-search-title">Find an asset</h2>
        <button
          className="spotlight__close"
          type="button"
          data-close
          aria-label="Close search"
          onClick={() => onOpenChange(false)}
        >
          <LucideIcon definition={X} className="spotlight__close-icon" />
        </button>
      </div>
      <label className="spotlight__label" htmlFor="asset-query">Search by name, path or asset ID</label>
      <input
        ref={input}
        className="spotlight__input"
        id="asset-query"
        type="search"
        autoComplete="off"
        placeholder="Try woodland, mushrooms or an asset ID"
        value={query}
        onChange={event => setQuery(event.currentTarget.value)}
      />
      <p className="spotlight__status" role="status">{status}</p>
      <ul ref={list} className="spotlight__results" aria-label="Matching assets">
        {results.slice(0, 40).map(item => (
          <li key={item.path}>
            <a href={href(item.path)} onClick={() => onOpenChange(false)}>
              {item.name}
              <small>{item.path}</small>
            </a>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
