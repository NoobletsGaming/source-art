import { Fragment } from 'react';
import type { BrowserFile, BrowserFolder } from '../listings/folder-listing-models';

export interface BreadcrumbsProps {
  path: string;
  rootName: string;
  folders: ReadonlyMap<string, BrowserFolder>;
  files: ReadonlyMap<string, BrowserFile>;
  href: (path: string) => string;
  id?: string;
}

export function Breadcrumbs({ path, rootName, folders, files, href, id = 'breadcrumbs' }: BreadcrumbsProps) {
  const parts = path ? path.split('/') : [];
  const crumbs = parts.map((part, index) => {
    const partial = parts.slice(0, index + 1).join('/');
    const item = files.get(partial) || folders.get(partial);
    return { path: partial, name: item?.name || part };
  });

  return (
    <nav id={id} className="breadcrumbs" aria-label="Current location">
      <a href={href('')} aria-current={path === '' ? 'location' : undefined}>{rootName}</a>
      {crumbs.map(crumb => (
        <Fragment key={crumb.path}>
          <span className="breadcrumbs__separator" aria-hidden="true">/</span>
          <a href={href(crumb.path)} aria-current={crumb.path === path ? 'location' : undefined}>
            {crumb.name}
          </a>
        </Fragment>
      ))}
    </nav>
  );
}
