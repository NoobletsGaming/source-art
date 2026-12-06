import { useEffect, useRef, useState } from 'react';
import { audioTypes, imageTypes, modelTypes, textureTypes, videoTypes } from '../../domain/asset-index';
import { replaceAssetRouteParam } from '../../asset-route';
import { assetURL } from '../../asset-url.js';
import { AssetDownloadLink } from '../shared/AssetDownloadLink';
import { RelatedModelStrip } from './RelatedModelStrip';
import { createViewerLifecycleScope } from './viewer-lifecycle';
import { scopedHref } from './asset-detail-helpers';
import type { AssetDetailViewProps } from './asset-detail-types';
import type { BrowserFile } from '../../domain/asset-index';

function NativeAssetPreview({
  file,
  onDimensionsChange,
  routeSignal,
}: {
  file: BrowserFile;
  onDimensionsChange?: (dimensions: string) => void;
  routeSignal: AbortSignal;
}) {
  const url = assetURL(file.path);
  if (imageTypes.has(file.type)) {
    return (
      <div className="asset-preview">
        <img
          src={url}
          alt={file.name}
          onLoad={event => {
            if (onDimensionsChange && !routeSignal.aborted) {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              onDimensionsChange(`${naturalWidth} × ${naturalHeight}`);
            }
          }}
        />
      </div>
    );
  }

  if (audioTypes.has(file.type) || videoTypes.has(file.type)) {
    return (
      <div className="asset-preview">
        {audioTypes.has(file.type)
          ? <audio controls src={url} />
          : <video controls src={url} />}
      </div>
    );
  }

  const message = file.type === 'blend'
    ? 'Open this master in Blender. To preview it here, open a GLB, glTF, FBX, or OBJ export.'
    : 'Open the source file to inspect it.';
  return <div className="asset-preview asset-preview--message">{message}</div>;
}

function FileFacts({ file, dimensions }: { file: BrowserFile; dimensions: string }) {
  return (
    <section className="model-inspector__section">
      <h2 className="model-inspector__section-title">File details</h2>
      <dl className="model-inspector__facts">
        <dt>Format</dt>
        <dd>{file.type.toUpperCase()}</dd>
        {dimensions && <><dt>Dimensions</dt><dd>{dimensions}</dd></>}
      </dl>
    </section>
  );
}

export function StandardAssetDetail({
  file,
  asset,
  route,
  index,
  routeSignal,
  onHeadingDownloadOwnerChange,
}: AssetDetailViewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const railDetailsRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState('');
  const [modelLoading, setModelLoading] = useState(true);
  const [modelError, setModelError] = useState('');
  const isModel = modelTypes.has(file.type);
  const hasHeadingDownload = isModel || file.type === 'blend';
  const hasLayout = isModel || Boolean(asset);
  const sourceLink = hasHeadingDownload
    ? null
    : <AssetDownloadLink href={assetURL(file.path)} filename={file.filename} label="Download source" className="asset-source-link" />;

  useEffect(() => {
    onHeadingDownloadOwnerChange?.(hasHeadingDownload ? file : undefined, hasHeadingDownload ? asset : undefined);
    return () => onHeadingDownloadOwnerChange?.();
  }, [asset, file, hasHeadingDownload, onHeadingDownloadOwnerChange]);

  useEffect(() => {
    if (!isModel) return undefined;
    const scope = createViewerLifecycleScope(routeSignal);
    const stageHost = stageRef.current;
    const railDetails = railDetailsRef.current;
    if (!stageHost || !railDetails || !scope.isActive()) {
      scope.dispose();
      return undefined;
    }

    const url = assetURL(file.path);
    const materialAsset = asset?.models.includes(file.path) ? asset : undefined;
    const materialHref = (slotId: string) => scope.isActive() ? scopedHref(file.path, {
      asset: materialAsset?.id,
      view: 'material',
      slot: slotId,
    }) : location.hash;
    let selectedSlot = route.slot;
    const textureHref = (path: string) => scope.isActive() ? scopedHref(path, {
      asset: materialAsset?.textures.includes(path) ? materialAsset.id : undefined,
      view: 'texture',
      owner: file.path,
      slot: selectedSlot,
    }) : location.hash;

    import('../../threejs/viewer.js').then(({ showModel }) => {
      if (!scope.isActive() || !stageHost.isConnected) return;
      try {
        const cleanup = showModel(stageHost, url, file.type, file.path, {
          inspector: railDetails,
          slot: route.slot,
          materialHref,
          textureHref,
          signal: scope.signal,
          onSelectSlot: (slotId: string) => {
            if (!scope.isActive()) return;
            selectedSlot = slotId;
            const hash = replaceAssetRouteParam(location.hash, 'slot', slotId);
            history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
          },
        });
        scope.registerCleanup(cleanup);
        setModelLoading(false);
      } catch (error) {
        setModelError(error instanceof Error ? error.message : String(error));
        setModelLoading(false);
      }
    }).catch(error => {
      if (!scope.isActive() || !stageHost.isConnected) return;
      setModelError(error instanceof Error ? error.message : String(error));
      setModelLoading(false);
    });

    return scope.dispose;
  }, [asset, file.path, file.type, isModel, route.slot, routeSignal]);

  if (hasLayout) {
    return (
      <div className="model-inspector">
        <div className="model-inspector__stage">
          {isModel ? (
            <>
              {modelLoading && <p className="model-inspector__gesture-help" role="status">Loading preview…</p>}
              {modelError && <p className="model-inspector__gesture-help" role="status">Preview failed. {modelError}</p>}
              <div ref={stageRef} className="workspace__viewer-content" />
            </>
          ) : (
            <NativeAssetPreview file={file} onDimensionsChange={setDimensions} routeSignal={routeSignal} />
          )}
        </div>
        <RelatedModelStrip file={file} asset={asset} currentPath={file.path} index={index} routeSignal={routeSignal} />
        <aside className="model-inspector__rail" aria-label="Asset inspector">
          <div ref={railDetailsRef} className="model-inspector__details">
            {!isModel && <FileFacts file={file} dimensions={dimensions} />}
          </div>
          {sourceLink}
        </aside>
      </div>
    );
  }

  const associatedAsset = index.assetsByFile.get(file.path) || undefined;
  const inspectTexture = textureTypes.has(file.type) ? (
    <a
      className="asset-source-link"
      href={scopedHref(file.path, {
        asset: associatedAsset?.textures.includes(file.path) ? associatedAsset.id : undefined,
        view: 'texture',
      })}
    >
      Inspect texture
    </a>
  ) : null;

  return (
    <>
      <NativeAssetPreview file={file} routeSignal={routeSignal} />
      {sourceLink && (inspectTexture
        ? <div className="asset-preview__actions">{inspectTexture}{sourceLink}</div>
        : sourceLink)}
    </>
  );
}
