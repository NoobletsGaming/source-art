import type { AnchorHTMLAttributes, ReactNode } from 'react';

export interface AssetDownloadLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'download' | 'children'> {
  href: string;
  filename: string;
  label: string;
  iconOnly?: boolean;
  showFormat?: boolean;
  children?: ReactNode;
}

export function AssetDownloadLink({
  href,
  filename,
  label,
  className,
  iconOnly = false,
  showFormat = true,
  children,
  ...attributes
}: AssetDownloadLinkProps) {
  const extension = filename.split('.').at(-1)?.toLowerCase() || '';
  const showBlenderLogo = showFormat && extension === 'blend';
  const showFormatBadge = showFormat && !showBlenderLogo && (iconOnly || extension === 'fbx');
  const hasFormat = showBlenderLogo || showFormatBadge;
  const classes = [className, hasFormat ? 'asset-download' : ''].filter(Boolean).join(' ');

  return (
    <a
      {...attributes}
      className={classes || undefined}
      href={href}
      download={filename}
      aria-label={iconOnly ? label : attributes['aria-label']}
    >
      {showBlenderLogo && (
        <img className="asset-download__blender" src={`${import.meta.env.BASE_URL}format-icons/blender.svg`} alt="" />
      )}
      {showFormatBadge && (
        <span className="asset-download__format" aria-hidden="true">{extension.toUpperCase()}</span>
      )}
      {children ?? (iconOnly ? null : label)}
    </a>
  );
}
