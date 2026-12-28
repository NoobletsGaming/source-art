import inventory, { folderMetadata, structuredAssets } from 'virtual:asset-inventory';
import { createElement as createReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { createAssetIndex } from './domain/asset-index';
import { AssetBrowserApp } from './components/AssetBrowserApp';
import '../scss/style.scss';

const assetIndex = createAssetIndex(inventory, folderMetadata, structuredAssets);
const root = createRoot(document.querySelector('#app'));
root.render(createReactElement(AssetBrowserApp, { assetIndex }));
