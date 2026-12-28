import type { Material, Object3D, Texture } from 'three';

export type LoadedModel = Object3D;

export type WoodlandTextureMapState = 'bound' | 'source-only' | 'ambiguous' | 'unverified' | 'missing';

export interface WoodlandMaterialMap {
  channel: string;
  label: string;
  state: WoodlandTextureMapState;
  path?: string;
  texture?: Texture;
  candidates?: string[];
  component?: string | number;
}

export interface WoodlandMaterialSlot {
  id: string;
  recipeKey?: string;
  name: string;
  material: Material;
  maps: WoodlandMaterialMap[];
}

export interface WoodlandTextureOwner {
  path: string;
  slot: string;
  name?: string;
  channel?: string;
}
