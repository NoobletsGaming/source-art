export type ModelViewerFailureKind = 'webgl-unavailable' | 'model-load' | 'stage-setup';

export type ModelViewerOutcome =
  | { status: 'ready' }
  | {
    status: 'failure';
    kind: ModelViewerFailureKind;
    message: string;
    error: unknown;
  };

export interface ModelViewerOptions {
  url: string;
  type: string;
  path: string;
  inspector?: HTMLElement;
  slot?: string;
  materialHref?: (slotId: string) => string;
  textureHref?: (texturePath: string, slotId?: string) => string;
  onSelectSlot?: (slotId: string) => void;
  onSettled?: (outcome: ModelViewerOutcome) => void;
  signal?: AbortSignal;
}
