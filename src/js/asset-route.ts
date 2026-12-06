export type AssetView = 'material' | 'texture';

export type AssetRouteValue = string | number | null | undefined;

export interface AssetRouteHash {
  path: string;
  hasQuery: boolean;
  params: URLSearchParams;
  assetId?: string;
  view?: string;
  owner?: string;
  slot?: string;
}

export interface AssetRouteHashInput {
  path: string;
  values?: Readonly<Record<string, AssetRouteValue>>;
}

export function serializeAssetRouteHash({ path, values = {} }: AssetRouteHashInput): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const query = params.toString();
  return `#${encodeURIComponent(path)}${query ? `?${query}` : ''}`;
}

export function replaceAssetRouteParam(hash: string, key: string, value: AssetRouteValue): string {
  const fragment = hash.startsWith('#') ? hash.slice(1) : hash;
  const separator = fragment.indexOf('?');
  const rawPath = separator === -1 ? fragment : fragment.slice(0, separator);
  const params = new URLSearchParams(separator === -1 ? '' : fragment.slice(separator + 1));
  if (value === undefined || value === null || value === '') params.delete(key);
  else params.set(key, String(value));
  return `#${rawPath}?${params.toString()}`;
}

function resolveSlot(slot: string | undefined, resolvePath: (path: string) => string): string | undefined {
  if (!slot) return undefined;
  if (!slot.startsWith('slot:')) return slot;

  const lastSeparator = slot.lastIndexOf(':');
  const meshSeparator = slot.lastIndexOf(':', lastSeparator - 1);
  if (meshSeparator <= 5) return slot;
  return `slot:${resolvePath(slot.slice(5, meshSeparator))}${slot.slice(meshSeparator)}`;
}

export function parseAssetRouteHash(
  hash: string,
  resolvePath: (path: string) => string = path => path,
): AssetRouteHash {
  const fragment = hash.startsWith('#') ? hash.slice(1) : hash;
  const separator = fragment.indexOf('?');
  const rawPath = separator === -1 ? fragment : fragment.slice(0, separator);
  const params = new URLSearchParams(separator === -1 ? '' : fragment.slice(separator + 1));

  let path = '';
  try {
    path = resolvePath(decodeURIComponent(rawPath));
  } catch {
    // Invalid percent escapes resolve to the library root.
  }

  const rawOwner = params.get('owner');
  const owner = rawOwner === null ? undefined : resolvePath(rawOwner);
  const slot = resolveSlot(params.get('slot') || undefined, resolvePath);

  return {
    path,
    hasQuery: separator !== -1,
    params,
    assetId: params.get('asset') || undefined,
    view: params.get('view') || undefined,
    owner,
    slot,
  };
}
