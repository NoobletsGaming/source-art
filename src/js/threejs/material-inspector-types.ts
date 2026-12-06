import type { LoadedModel, WoodlandTextureOwner } from './model-types';

export type InspectorHref = (
  slotId?: string,
  ownerModelPath?: string,
) => string;

export type TextureHref = (
  texturePath: string,
  slotId?: string,
  ownerModelPath?: string,
) => string;

type MaterialInspectorSharedOptions = {
  slot?: string;
  materialHref?: InspectorHref;
  modelHref?: InspectorHref;
  textureHref?: TextureHref;
  sourceHref?: string;
  signal?: AbortSignal;
};

type TextureOwnerOptions =
  | { model?: never; path?: never }
  | { model: LoadedModel; path: string };

export type MaterialInspectorOptions = MaterialInspectorSharedOptions & (
  | {
    mode: 'material';
    model: LoadedModel;
    path: string;
    texturePath?: never;
  }
  | ({
    mode: 'texture';
    texturePath: string;
    textureOwners?: readonly WoodlandTextureOwner[];
    fallbackStatus?: string;
  } & TextureOwnerOptions)
);
