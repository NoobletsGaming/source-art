export type InspectorHref = (
  slotId?: string,
  ownerModelPath?: string,
) => string;

export type TextureHref = (
  texturePath: string,
  slotId?: string,
  ownerModelPath?: string,
) => string;

export type TextureInspectorOwner = {
  path: string;
  slot: string;
  name?: string;
  channel?: string;
};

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
  | { model: object; path: string };

export type MaterialInspectorOptions = MaterialInspectorSharedOptions & (
  | {
    mode: 'material';
    model: object;
    path: string;
    texturePath?: never;
  }
  | ({
    mode: 'texture';
    texturePath: string;
    textureOwners?: readonly TextureInspectorOwner[];
    fallbackStatus?: string;
  } & TextureOwnerOptions)
);
