import { modelTypes, textureTypes } from '../../domain/asset-index';
import { MaterialInspectorDetail } from './MaterialInspectorDetail';
import { StandardAssetDetail } from './StandardAssetDetail';
import type { AssetDetailViewProps } from './asset-detail-types';

export type { AssetDetailIndex, AssetDetailRoute, AssetDetailViewProps } from './asset-detail-types';

export function AssetDetailView(props: AssetDetailViewProps) {
  const isMaterialRoute = props.route.view === 'material' && modelTypes.has(props.file.type);
  const isTextureRoute = props.route.view === 'texture' && textureTypes.has(props.file.type);
  return isMaterialRoute || isTextureRoute
    ? <MaterialInspectorDetail {...props} />
    : <StandardAssetDetail {...props} />;
}
