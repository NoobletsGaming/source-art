import { useEffect, useRef, useState } from 'react';
import { modelTypes } from '../../domain/asset-index';
import { assetURL } from '../../asset-url.js';
import { AssetDownloadLink } from '../shared/AssetDownloadLink';
import { RelatedModelStrip } from './RelatedModelStrip';
import { assetForModel, scopedHref } from './asset-detail-helpers';
import { createViewerLifecycleScope } from './viewer-lifecycle';
import type { InspectorAssetDetailProps } from './asset-detail-types';
import type { BrowserFile } from '../../domain/asset-index';
import type { StructuredAsset } from '../../inventory-types';
import type { MaterialInspectorOptions } from '../../threejs/material-inspector-types';

function fallbackModelHref(
  targetPath: string,
  asset: StructuredAsset | undefined,
  index: InspectorAssetDetailProps['index'],
  slot?: string,
) {
  const ownerAsset = assetForModel(targetPath, asset, index);
  return scopedHref(targetPath, {
    asset: ownerAsset?.models.includes(targetPath) ? ownerAsset.id : undefined,
    slot,
  });
}

export function MaterialInspectorDetail({
  file,
  asset,
  route,
  inspectorMode,
  index,
  routeSignal,
  onHeadingDownloadOwnerChange,
}: InspectorAssetDetailProps) {
  const engineHostRef = useRef<HTMLDivElement>(null);
  const [ownerPathForStrip, setOwnerPathForStrip] = useState('');
  const [stripAssetForRoute, setStripAssetForRoute] = useState<StructuredAsset | undefined>();
  const [selectedSlotForFallback, setSelectedSlotForFallback] = useState<string | undefined>(route.slot);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const mode = inspectorMode;

  useEffect(() => {
    const scope = createViewerLifecycleScope(routeSignal);
    const inspectorHost = engineHostRef.current;
    if (!inspectorHost || !scope.isActive()) {
      scope.dispose();
      return undefined;
    }

    let model: object | undefined;
    let disposeModel: ((value: unknown) => void) | undefined;
    let inspectorCleanup: (() => void) | undefined;
    let selectedOwnerPath = mode === 'material' ? file.path : undefined;
    let selectedSlot = route.slot;
    let ownerLoadError: unknown;
    const releaseModel = () => {
      const ownedModel = model;
      model = undefined;
      if (ownedModel) disposeModel?.(ownedModel);
    };
    const releaseInspector = () => {
      const cleanup = inspectorCleanup;
      inspectorCleanup = undefined;
      cleanup?.();
    };
    const disposeWorkspace = () => {
      releaseInspector();
      releaseModel();
    };
    scope.registerCleanup(disposeWorkspace);

    const materialHref = (slotId?: string, ownerModelPath?: string) => {
      if (!scope.isActive()) return location.hash;
      const targetPath = ownerModelPath || selectedOwnerPath || route.owner || file.path;
      const ownerAsset = assetForModel(targetPath, asset, index);
      return scopedHref(targetPath, {
        asset: ownerAsset?.models.includes(targetPath) ? ownerAsset.id : undefined,
        view: 'material',
        slot: slotId,
      });
    };
    const modelHref = (slotId?: string, ownerModelPath?: string) => {
      if (!scope.isActive()) return location.hash;
      const targetPath = ownerModelPath || selectedOwnerPath || route.owner || file.path;
      const ownerAsset = assetForModel(targetPath, asset, index);
      return scopedHref(targetPath, {
        asset: ownerAsset?.models.includes(targetPath) ? ownerAsset.id : undefined,
        slot: slotId,
      });
    };
    const textureHref = (path: string) => {
      if (!scope.isActive()) return location.hash;
      const textureAsset = asset?.textures.includes(path) ? asset : index.uniqueAssetByFile.get(path) || undefined;
      return scopedHref(path, {
        asset: textureAsset?.textures.includes(path) ? textureAsset.id : undefined,
        view: 'texture',
        owner: selectedOwnerPath || route.owner,
        slot: selectedSlot,
      });
    };

    const fail = (error: unknown) => {
      if (!scope.isActive()) return;
      setLoading(false);
      setErrorMessage(`${mode === 'material' ? 'Material preview failed.' : 'Texture inspector failed.'} ${error instanceof Error ? error.message : String(error)}`);
      disposeWorkspace();
    };

    void (async () => {
      try {
        const [inspectorModule, modelLoading, woodlandMaterials] = await Promise.all([
          import('../../threejs/material-inspector.js'),
          import('../../threejs/model-loading.js'),
          import('../../threejs/woodland-materials.js'),
        ]);
        if (!scope.isActive() || !inspectorHost.isConnected) return;
        disposeModel = modelLoading.disposeModel;
        let ownerFile: BrowserFile | undefined;
        if (mode === 'material') {
          ownerFile = file;
        } else if (route.owner) {
          const owner = woodlandMaterials.getTextureOwners(file.path).find(candidate =>
            candidate.path === route.owner && (!route.slot || candidate.slot === route.slot)
          );
          ownerFile = owner && index.files.get(owner.path);
          if (ownerFile) selectedSlot = owner?.slot;
        }
        if (ownerFile) {
          if (mode === 'texture' && scope.isActive()) {
            onHeadingDownloadOwnerChange?.(ownerFile, assetForModel(ownerFile.path, asset, index));
          }
          setSelectedSlotForFallback(selectedSlot);
          try {
            model = await modelLoading.loadModel(assetURL(ownerFile.path), ownerFile.type, { signal: scope.signal });
            if (!scope.isActive()) {
              releaseModel();
              return;
            }
            woodlandMaterials.applyWoodlandMaterials(model, ownerFile.path);
            selectedOwnerPath = ownerFile.path;
            setOwnerPathForStrip(ownerFile.path);
            setStripAssetForRoute(assetForModel(ownerFile.path, asset, index));
          } catch (error) {
            releaseModel();
            if (!scope.isActive()) return;
            if (mode === 'material') throw error;
            ownerLoadError = error;
            selectedOwnerPath = undefined;
            selectedSlot = undefined;
            setSelectedSlotForFallback(undefined);
          }
        }
        if (!scope.isActive() || !inspectorHost.isConnected) {
          releaseModel();
          return;
        }
        const sharedInspectorOptions = {
          slot: selectedSlot,
          materialHref,
          modelHref,
          textureHref,
          sourceHref: assetURL(file.path),
          signal: scope.signal,
        };
        let inspectorOptions: MaterialInspectorOptions;
        if (mode === 'material') {
          if (!model) throw new Error('Model loading completed without a model.');
          inspectorOptions = {
            ...sharedInspectorOptions,
            mode,
            model,
            path: file.path,
          };
        } else if (model && selectedOwnerPath) {
          inspectorOptions = {
            ...sharedInspectorOptions,
            mode,
            model,
            path: selectedOwnerPath,
            texturePath: file.path,
          };
        } else {
          inspectorOptions = {
            ...sharedInspectorOptions,
            mode,
            texturePath: file.path,
          };
        }
        inspectorCleanup = inspectorModule.showMaterialInspector(inspectorHost, inspectorOptions);
        setLoading(false);
        if (ownerLoadError) {
          const status = inspectorHost.querySelector('.material-inspector__status');
          if (status) status.textContent = 'Owner model preview failed; showing the texture by itself.';
        }
      } catch (error) {
        fail(error);
      }
    })();

    return scope.dispose;
  }, [asset, file, index, mode, onHeadingDownloadOwnerChange, route.owner, route.slot, routeSignal]);

  const stripPath = ownerPathForStrip || file.path;
  const stripAsset = stripAssetForRoute || (modelTypes.has(index.files.get(stripPath)?.type || '')
    ? assetForModel(stripPath, asset, index)
    : asset);
  const strip = (path: string, stripAssetForPath?: StructuredAsset) => stripAssetForPath
    ? <RelatedModelStrip file={file} asset={stripAssetForPath} currentPath={path} index={index} routeSignal={routeSignal} />
    : null;

  if (errorMessage) {
    const targetPath = ownerPathForStrip || route.owner || (mode === 'material' ? file.path : undefined);
    const errorStripPath = targetPath || file.path;
    const errorStripAsset = modelTypes.has(index.files.get(errorStripPath)?.type || '')
      ? assetForModel(errorStripPath, asset, index)
      : asset;
    return (
      <div className="material-inspector-host">
        <div className="asset-preview asset-preview--message">{errorMessage}</div>
        <div className="asset-preview__actions">
          {mode === 'texture' && (
            <AssetDownloadLink href={assetURL(file.path)} filename={file.filename} label="Download source map" className="asset-source-link" />
          )}
          {targetPath && (
            <a
              className="asset-source-link"
              href={fallbackModelHref(targetPath, asset, index, selectedSlotForFallback)}
            >
              Back to model
            </a>
          )}
        </div>
        {strip(errorStripPath, errorStripAsset)}
      </div>
    );
  }

  return (
    <div className="material-inspector-host">
      {loading && <p className="model-inspector__gesture-help" role="status">Loading material inspector…</p>}
      <div ref={engineHostRef} />
      {strip(stripPath, stripAsset)}
    </div>
  );
}
