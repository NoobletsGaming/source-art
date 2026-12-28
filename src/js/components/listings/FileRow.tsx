import { FileText } from '../../icons.js';
import { audioTypes, imageTypes } from '../../domain/asset-index';
import { isConceptsDescendant } from '../../domain/collection-paths';
import type { BrowserFile } from '../../domain/asset-index';
import { AudioPlayer } from '../audio/AudioPlayer';
import { LucideIcon } from '../LucideIcon';

export interface FileRowProps {
  file: BrowserFile;
  href: (path: string) => string;
  assetURL: (path: string) => string;
}

export function FileRow({ file, href, assetURL }: FileRowProps) {
  if (audioTypes.has(file.type)) {
    return <AudioPlayer key={file.path} file={file} display="row" assetURL={assetURL} />;
  }

  return (
    <a className="file-row" href={href(file.path)}>
      {isConceptsDescendant(file.path) && imageTypes.has(file.type)
        ? <img className="file-row__preview" src={assetURL(file.path)} alt="" loading="lazy" />
        : <LucideIcon definition={FileText} className="file-row__icon" />}
      <span className="file-row__text">
        <strong className="file-row__name">{file.name}</strong>
        {file.name !== file.filename && <small className="file-row__filename">{file.filename}</small>}
      </span>
      <span className="file-row__format">{file.type.toUpperCase()}</span>
    </a>
  );
}
