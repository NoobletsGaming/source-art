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
import type { MaterialInspectorOptions, TextureInspectorOwner } from '../../threejs/material-inspector-types';

interface LoadedTextureMapReference {
  path?: string;
  state: string;
  channel?: string;
}

interface LoadedMaterialSlotReference {
  id: string;
  name?: string;
  maps: LoadedTextureMapReference[];
}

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
    let textureOwners: readonly TextureInspectorOwner[] = [];
    let ownerFallbackStatus: string | undefined;
    let verifyOwnerAgainstLoadedModel = false;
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
    scope.registerCleanup(releaseModel);
    scope.registerCleanup(releaseInspector);

    const resolveOwnerPath = (ownerModelPath?: string) => ownerModelPath || selectedOwnerPath || file.path;
    const inspectorHref = (view: 'material' | undefined, slotId?: string, ownerModelPath?: string) => {
      if (!scope.isActive()) return location.hash;
      const targetPath = resolveOwnerPath(ownerModelPath);
      const ownerAsset = assetForModel(targetPath, asset, index);
      return scopedHref(targetPath, {
        asset: ownerAsset?.models.includes(targetPath) ? ownerAsset.id : undefined,
        view,
        slot: slotId,
      });
    };
    const materialHref = (slotId?: string, ownerModelPath?: string) => inspectorHref('material', slotId, ownerModelPath);
    const modelHref = (slotId?: string, ownerModelPath?: string) => inspectorHref(undefined, slotId, ownerModelPath);
    const textureHref = (path: string, effectiveSlot?: string, ownerModelPath?: string) => {
      if (!scope.isActive()) return location.hash;
      const textureAsset = asset?.textures.includes(path) ? asset : index.uniqueAssetByFile.get(path) || undefined;
      return scopedHref(path, {
        asset: textureAsset?.textures.includes(path) ? textureAsset.id : undefined,
        view: 'texture',
        owner: ownerModelPath || selectedOwnerPath,
        slot: effectiveSlot || selectedSlot,
      });
    };

    const fail = (error: unknown) => {
      if (!scope.isActive()) return;
      setLoading(false);
      setErrorMessage(`${mode === 'material' ? 'Material preview failed.' : 'Texture inspector failed.'} ${error instanceof Error ? error.message : String(error)}`);
      scope.dispose();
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
        let manifestOwner: TextureInspectorOwner | undefined;
        if (mode === 'material') {
          ownerFile = file;
        } else {
          textureOwners = woodlandMaterials.getTextureOwners(file.path).filter(owner => {
            const ownerFile = index.files.get(owner.path);
            return Boolean(ownerFile && modelTypes.has(ownerFile.type));
          });
          if (route.owner) {
            manifestOwner = textureOwners.find(candidate =>
              candidate.path === route.owner && (!route.slot || candidate.slot === route.slot)
            );
            const candidate = index.files.get(route.owner);
            if (candidate && modelTypes.has(candidate.type)) {
              ownerFile = candidate;
              if (manifestOwner) {
                selectedSlot = manifestOwner.slot;
                onHeadingDownloadOwnerChange?.(candidate, assetForModel(candidate.path, asset, index));
              }
              else {
                verifyOwnerAgainstLoadedModel = true;
                selectedSlot = route.slot;
              }
            } else {
              ownerFallbackStatus = 'The requested owner is unavailable; showing the texture by itself.';
              selectedSlot = undefined;
              setSelectedSlotForFallback(undefined);
            }
          }
        }
        if (ownerFile) {
          try {
            model = await modelLoading.loadModel(assetURL(ownerFile.path), ownerFile.type, { signal: scope.signal });
            if (!scope.isActive()) {
              releaseModel();
              return;
            }
            woodlandMaterials.applyWoodlandMaterials(model, ownerFile.path, { signal: scope.signal });
            if (mode === 'texture' && verifyOwnerAgainstLoadedModel) {
              const loadedSlots = woodlandMaterials.getMaterialSlots(model, ownerFile.path) as LoadedMaterialSlotReference[];
              const verifiedSlot = loadedSlots.find(slot =>
                (!route.slot || slot.id === route.slot)
                && slot.maps.some(map => map.path === file.path && (map.state === 'bound' || map.state === 'source-only'))
              );
              if (verifiedSlot) {
                selectedSlot = verifiedSlot.id;
                const verifiedMap = verifiedSlot.maps.find(map =>
                  map.path === file.path && (map.state === 'bound' || map.state === 'source-only')
                );
                if (!textureOwners.some(owner => owner.path === ownerFile.path && owner.slot === verifiedSlot.id)) {
                  textureOwners = [
                    ...textureOwners,
                    {
                      path: ownerFile.path,
                      slot: verifiedSlot.id,
                      name: `${ownerFile.name} · ${verifiedSlot.name || verifiedSlot.id}`,
                      channel: verifiedMap?.channel,
                    },
                  ];
                }
              } else {
                releaseModel();
                ownerFallbackStatus = 'The requested owner does not verify this texture; showing the texture by itself.';
                selectedSlot = undefined;
                setSelectedSlotForFallback(undefined);
                onHeadingDownloadOwnerChange?.();
              }
            }
            if (model) {
              selectedOwnerPath = ownerFile.path;
              const ownerAsset = assetForModel(ownerFile.path, asset, index);
              setOwnerPathForStrip(ownerFile.path);
              setStripAssetForRoute(ownerAsset);
              if (mode === 'texture') {
                setSelectedSlotForFallback(selectedSlot);
                if (verifyOwnerAgainstLoadedModel) {
                  onHeadingDownloadOwnerChange?.(ownerFile, ownerAsset);
                }
              }
            }
          } catch (error) {
            releaseModel();
            if (!scope.isActive()) return;
            if (mode === 'material') throw error;
            ownerFallbackStatus = 'Owner model preview failed; showing the texture by itself.';
            selectedOwnerPath = undefined;
            selectedSlot = undefined;
            setSelectedSlotForFallback(undefined);
            onHeadingDownloadOwnerChange?.();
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
            textureOwners,
            fallbackStatus: ownerFallbackStatus,
          };
        } else {
          inspectorOptions = {
            ...sharedInspectorOptions,
            mode,
            texturePath: file.path,
            textureOwners,
            fallbackStatus: ownerFallbackStatus,
          };
        }
        inspectorCleanup = inspectorModule.showMaterialInspector(inspectorHost, inspectorOptions);
        setLoading(false);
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
    const targetPath = ownerPathForStrip || (mode === 'material' ? file.path : undefined);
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
