import { imageTypes } from '../../domain/asset-index';
import type { BrowserFile } from '../../domain/asset-index';

export interface AssetCardProps {
  file: BrowserFile;
  href: (path: string) => string;
  assetURL: (path: string) => string;
}

export function AssetCard({ file, href, assetURL }: AssetCardProps) {
  return (
    <a className="asset-card" href={href(file.path)}>
      <span className="asset-card__thumb">
        {imageTypes.has(file.type)
          ? <img src={assetURL(file.path)} alt="" loading="lazy" />
          : <span className="asset-card__format">{file.type.toUpperCase()}</span>}
      </span>
      <strong className="asset-card__name">{file.name}</strong>
      {file.name !== file.filename && <small className="asset-card__filename">{file.filename}</small>}
    </a>
  );
}
