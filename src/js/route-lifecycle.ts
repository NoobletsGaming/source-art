import type { AssetIndex } from './domain/asset-index.ts';

export interface RouteControllerScope {
  controller: AbortController;
  assetIndex: AssetIndex;
}

export function ensureRouteControllerScope(
  current: RouteControllerScope | null,
  assetIndex: AssetIndex,
): RouteControllerScope {
  if (current && current.assetIndex === assetIndex && !current.controller.signal.aborted) return current;
  current?.controller.abort();
  return { controller: new AbortController(), assetIndex };
}
