import { useEffect, useMemo, useRef } from 'react';
import { Box } from '../../icons.js';
import { modelTypes } from '../../domain/asset-index';
import { LucideIcon } from '../LucideIcon';
import { createViewerLifecycleScope } from './viewer-lifecycle';
import { scopedHref, modelFormatPriority } from './asset-detail-helpers';
import type { AssetDetailIndex } from './asset-detail-types';
import type { BrowserFile } from '../../domain/asset-index';
import type { StructuredAsset } from '../../inventory-types';

interface InspectorEntry {
  asset?: StructuredAsset;
  file: BrowserFile;
  paths?: string[];
  name: string;
}

function preferredModelFile(paths: string[], files: AssetDetailIndex['files']): BrowserFile | undefined {
  const candidates = paths.flatMap(path => {
    const file = files.get(path);
    return file && modelTypes.has(file.type) ? [file] : [];
  });
  return candidates.sort((first, second) => modelFormatPriority.indexOf(first.type)
    - modelFormatPriority.indexOf(second.type))[0];
}

function assetModelEntries(asset: StructuredAsset, files: AssetDetailIndex['files']): InspectorEntry[] {
  return asset.modelVariants.flatMap(variant => {
    const file = preferredModelFile(variant.paths, files);
    if (!file) return [];
    return [{
      asset,
      paths: variant.paths,
      file,
      name: variant.name === asset.name
        ? asset.name
        : variant.name.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()),
    }];
  });
}

function buildInspectorEntries(
  file: BrowserFile,
  asset: StructuredAsset | undefined,
  currentPath: string,
  index: AssetDetailIndex,
): { entries: InspectorEntry[]; label: string } | undefined {
  const parentPath = file.path.split('/').slice(0, -1).join('/');
  const parent = index.folders.get(parentPath);
  const currentFile = index.files.get(currentPath);
  const isModelRoute = modelTypes.has(currentFile?.type || '');
  const entries: InspectorEntry[] = [];

  if (asset) {
    const modelFolder = asset.folder === parent?.path;
    const ownModels = assetModelEntries(asset, index.files);
    if (modelFolder || isModelRoute || ownModels.length > 1) {
      entries.push(...ownModels.filter(model => !model.paths?.includes(currentPath)));
    }
    if (asset.family) {
      for (const relatedAsset of index.assetsByFamily.get(asset.family) || []) {
        if (relatedAsset !== asset) entries.push(...assetModelEntries(relatedAsset, index.files));
      }
    }
  } else {
    const siblings = parent?.files.filter(candidate => modelTypes.has(candidate.type)) || [];
    if (siblings.length < 2) return undefined;
    entries.push(...siblings.map(member => ({ file: member, name: member.name })));
  }

  if (!entries.length) return undefined;
  return {
    entries,
    label: asset?.folder === parent?.path ? 'Models' : 'Related models',
  };
}

export interface RelatedModelStripProps {
  file: BrowserFile;
  asset?: StructuredAsset;
  currentPath: string;
  index: AssetDetailIndex;
  routeSignal: AbortSignal;
}

export function RelatedModelStrip({ file, asset, currentPath, index, routeSignal }: RelatedModelStripProps) {
  const stripRef = useRef<HTMLElement>(null);
  const content = useMemo(
    () => buildInspectorEntries(file, asset, currentPath, index),
    [file, asset, currentPath, index],
  );
  const visibleEntries = content?.entries || [];

  useEffect(() => {
    const scope = createViewerLifecycleScope(routeSignal);
    const strip = stripRef.current;
    if (!strip || !content || !scope.isActive()) {
      scope.dispose();
      return undefined;
    }

    import('../../threejs/model-thumbnails.js').then(({ mountRelatedModelPreviews }) => {
      if (!scope.isActive() || !strip.isConnected) return;
      const cleanup = mountRelatedModelPreviews(strip);
      if (cleanup) scope.registerCleanup(cleanup);
    }).catch(() => {
      // Keep the format icon in place if the optional preview module is unavailable.
    });
    return scope.dispose;
  }, [content, routeSignal]);

  if (!content || !visibleEntries.length) return null;
  return (
    <nav ref={stripRef} className="asset-strip" aria-label={content.label}>
      <h2 className="asset-strip__title">{content.label}</h2>
      <div className="asset-strip__groups">
        <div className="asset-strip__group">
          <ul className="asset-strip__files">
            {visibleEntries.map((entry, entryIndex) => {
              const member = entry.file;
              const path = member.path;
              const needsAssetQuery = Boolean(entry.asset && index.uniqueAssetByFile.get(path) !== entry.asset);
              const href = scopedHref(path, { asset: needsAssetQuery ? entry.asset?.id : undefined });
              return (
                <li key={`${path}:${entryIndex}`}>
                  <a
                    className="asset-strip__link"
                    data-route-focus="related-model"
                    href={href}
                    aria-current={path === currentPath ? 'location' : undefined}
                    title={entry.name !== member.filename ? member.filename : undefined}
                  >
                    <span
                      className="asset-strip__art"
                      data-model-preview-path={path}
                      data-model-preview-type={member.type}
                    >
                      <LucideIcon definition={Box} />
                    </span>
                    <span className="asset-strip__text">
                      <strong className="asset-strip__name">{entry.name}</strong>
                      <span className="asset-strip__format">{member.type.toUpperCase()}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </nav>
  );
}
