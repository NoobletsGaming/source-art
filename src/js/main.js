import inventory, { folderMetadata, structuredAssets } from 'virtual:asset-inventory';
import { createElement as createReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createAssetIndex } from './domain/asset-index';
import { AssetBrowserApp } from './components/AssetBrowserApp';
import { mountTheme } from './theme.js';
import '../scss/style.scss';

const assetIndex = createAssetIndex(inventory, folderMetadata, structuredAssets);
const root = createRoot(document.querySelector('#app'));
flushSync(() => root.render(createReactElement(AssetBrowserApp, { assetIndex })));
const themeToggle = document.querySelector('[data-theme-toggle]');
if (themeToggle) mountTheme(themeToggle);
