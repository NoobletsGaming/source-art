import { useEffect, useRef, useState } from 'react';
import { audioTypes, imageTypes, modelTypes, textureTypes, videoTypes } from '../../domain/asset-index';
import { replaceAssetRouteParam } from '../../asset-route';
import { assetURL } from '../../asset-url.js';
import { AssetDownloadLink } from '../shared/AssetDownloadLink';
import { RelatedModelStrip } from './RelatedModelStrip';
import { createViewerLifecycleScope } from './viewer-lifecycle';
import { scopedHref } from './asset-detail-helpers';
import type { StandardAssetDetailProps } from './asset-detail-types';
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
  const [imagePreviewFailed, setImagePreviewFailed] = useState(false);
  const url = assetURL(file.path);
  if (imageTypes.has(file.type)) {
    return (
      <div className={`asset-preview${imagePreviewFailed ? ' asset-preview--message' : ''}`}>
        {imagePreviewFailed ? (
          <p role="status">Image preview unavailable for this file.</p>
        ) : (
          <img
            src={url}
            alt={file.name}
            onLoad={event => {
              if (onDimensionsChange && !routeSignal.aborted) {
                const { naturalWidth, naturalHeight } = event.currentTarget;
                onDimensionsChange(`${naturalWidth} × ${naturalHeight}`);
              }
            }}
            onError={() => {
              if (!routeSignal.aborted) setImagePreviewFailed(true);
            }}
          />
        )}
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
}: StandardAssetDetailProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const railDetailsRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState('');
  const [viewerMountLoading, setViewerMountLoading] = useState(true);
  const [viewerMountError, setViewerMountError] = useState('');
  const isModel = modelTypes.has(file.type);
  const hasLayout = isModel || Boolean(asset);
  const sourceLink = isModel || file.type === 'blend'
    ? null
    : <AssetDownloadLink href={assetURL(file.path)} filename={file.filename} label="Download source" className="asset-source-link" />;

  useEffect(() => {
    if (!isModel) return undefined;
    setViewerMountLoading(true);
    setViewerMountError('');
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
    const textureHref = (path: string, slotId?: string) => scope.isActive() ? scopedHref(path, {
      asset: materialAsset?.textures.includes(path) ? materialAsset.id : undefined,
      view: 'texture',
      owner: file.path,
      slot: slotId,
    }) : location.hash;
    const settleViewerLoading = () => {
      if (scope.isActive()) setViewerMountLoading(false);
    };

    import('../../threejs/viewer.js').then(({ showModel }) => {
      if (!scope.isActive() || !stageHost.isConnected) return;
      try {
        const cleanup = showModel(stageHost, {
          url,
          type: file.type,
          path: file.path,
          inspector: railDetails,
          slot: route.slot,
          materialHref,
          textureHref,
          signal: scope.signal,
          onSelectSlot: (slotId: string) => {
            if (!scope.isActive()) return;
            const hash = replaceAssetRouteParam(location.hash, 'slot', slotId);
            history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
          },
          // The viewer renders any failure; React ends loading on either outcome.
          onSettled: settleViewerLoading,
        });
        scope.registerCleanup(cleanup);
      } catch (error) {
        setViewerMountError(error instanceof Error ? error.message : String(error));
        setViewerMountLoading(false);
      }
    }).catch(error => {
      if (!scope.isActive() || !stageHost.isConnected) return;
      setViewerMountError(error instanceof Error ? error.message : String(error));
      setViewerMountLoading(false);
    });

    return scope.dispose;
  }, [asset, file.path, file.type, isModel, route.slot, routeSignal]);

  if (hasLayout) {
    return (
      <div className="model-inspector">
        <div className="model-inspector__stage">
          {isModel ? (
            <>
              {viewerMountLoading && <p className="model-inspector__gesture-help" role="status">Loading preview…</p>}
              {viewerMountError && <p className="model-inspector__gesture-help" role="status">Preview failed. {viewerMountError}</p>}
              <div ref={stageRef} className="workspace__viewer-content" />
            </>
          ) : (
            <NativeAssetPreview key={file.path} file={file} onDimensionsChange={setDimensions} routeSignal={routeSignal} />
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

  const associatedAsset = index.uniqueAssetByFile.get(file.path) || undefined;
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
      <NativeAssetPreview key={file.path} file={file} routeSignal={routeSignal} />
      {sourceLink && (inspectTexture
        ? <div className="asset-preview__actions">{inspectTexture}{sourceLink}</div>
        : sourceLink)}
    </>
  );
}
