import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssetIndex, extensionOf, imageTypes, isHiddenAssetPath, textureTypes } from '../src/js/domain/asset-index.ts';
import {
  parseAssetRouteHash,
  replaceAssetRouteParam,
  resolveAssetRoute,
  resolveAssetRouteContext,
  resolveAssetRouteTargets,
  serializeAssetRouteHash,
} from '../src/js/asset-route.ts';
import { ensureRouteControllerScope } from '../src/js/route-lifecycle.ts';
import type { AssetFolderMetadataByPath, AssetInventoryRecord, StructuredAsset } from '../src/js/inventory-types.ts';

const records: AssetInventoryRecord[] = [
  { path: 'characters/visible/visible.glb', size: 3 },
  { path: 'characters/hidden/secret.glb', size: 5 },
  { path: 'asset/one.glb', size: 7 },
  { path: 'asset/shared.png', size: 11 },
  { path: 'asset/source.blend', size: 13 },
  { path: 'concepts/mood/rose.png', size: 17 },
  { path: 'concepts/mood/diagram.svg', size: 18 },
  { path: 'concepts/mood/readme.md', size: 19 },
];

const structuredAssets: StructuredAsset[] = [
  {
    id: 'asset-a',
    name: 'Asset A',
    family: 'test-family',
    folder: 'asset',
    models: ['asset/one.glb'],
    modelVariants: [{ name: 'Asset A', paths: ['asset/one.glb'] }],
    textures: ['asset/shared.png'],
    sources: ['asset/source.blend'],
  },
  {
    id: 'asset-b',
    name: 'Asset B',
    models: ['characters/visible/visible.glb'],
    modelVariants: [{ name: 'Asset B', paths: ['characters/visible/visible.glb'] }],
    textures: ['asset/shared.png'],
    sources: [],
  },
  {
    id: 'concept-image',
    name: 'Rose Study',
    models: [],
    modelVariants: [],
    textures: ['concepts/mood/rose.png'],
    sources: [],
  },
];

const folderMetadata: AssetFolderMetadataByPath = {
  characters: {
    entries: { visible: { title: 'Visible Set' }, hidden: { title: 'Hidden Set' } },
  },
  'characters/visible': {
    title: 'Visible Character',
    entries: { 'visible.glb': { title: 'Visible Model' } },
  },
  'characters/hidden': { title: 'Secret Character', hidden: true },
  concepts: { entries: { mood: { title: 'Moodboard' } } },
};

function makeIndex() {
  return createAssetIndex(records, folderMetadata, structuredAssets);
}

test('asset index preserves metadata precedence and hidden path indexing', () => {
  const index = makeIndex();

  assert.equal(index.folders.get('characters/visible')?.name, 'Visible Character');
  assert.equal(index.folders.get('characters/hidden')?.name, 'Secret Character');
  assert.equal(index.folders.get('characters/visible')?.files[0]?.name, 'Visible Model');
  assert.equal(index.folders.get('characters')?.folders.some(folder => folder.path === 'characters/hidden'), false);
  assert.equal(isHiddenAssetPath('characters/hidden/secret.glb', index.folders), true);
  assert.equal(isHiddenAssetPath('characters/visible/visible.glb', index.folders), false);

  const file = index.files.get('asset/one.glb');
  assert.deepEqual(
    { filename: file?.filename, name: file?.name, type: file?.type },
    { filename: 'one.glb', name: 'one.glb', type: 'glb' },
  );
});

test('asset associations retain ambiguity while explicit asset routes remain usable', () => {
  const index = makeIndex();

  assert.equal(index.uniqueAssetByFile.get('asset/one.glb')?.id, 'asset-a');
  assert.equal(index.uniqueAssetByFile.get('asset/shared.png'), null);
  assert.equal(index.uniqueAssetByFile.get('asset/source.blend'), undefined);
  assert.deepEqual(index.assetsByFamily.get('test-family')?.map(asset => asset.id), ['asset-a']);

  const route = resolveAssetRoute('#asset%2Fshared.png?asset=asset-a', index);
  assert.equal(route.asset?.id, 'asset-a');
  assert.deepEqual(Object.keys(route), ['path', 'asset', 'view', 'owner', 'slot']);

  const sourceRoute = resolveAssetRoute('#asset%2Fsource.blend?asset=asset-a', index);
  assert.equal(sourceRoute.asset?.id, 'asset-a');
});

test('extension parsing requires a suffix on the path filename', () => {
  assert.equal(extensionOf('glb'), '');
  assert.equal(extensionOf('README'), '');
  assert.equal(extensionOf('.env'), '');
  assert.equal(extensionOf('README.'), '');
  assert.equal(extensionOf('folder.with.dots/README'), '');
  assert.equal(extensionOf('folder.with.dots/model.GLTF'), 'gltf');
  assert.equal(extensionOf('folder.with.dots\\model.OBJ'), 'obj');
});

test('route resolution preserves direct gallery and inspector precedence', () => {
  const index = makeIndex();
  const directGallery = resolveAssetRoute('#concepts%2Fmood%2Frose.png', index);
  const directGalleryTargets = resolveAssetRouteTargets(directGallery, index);
  assert.equal(directGalleryTargets.kind, 'gallery');
  assert.equal(directGalleryTargets.requestedFile?.path, 'concepts/mood/rose.png');
  assert.equal(directGalleryTargets.initialGalleryFile?.path, 'concepts/mood/rose.png');
  assert.equal(directGalleryTargets.galleryFolder?.path, 'concepts/mood');

  const scopedGallery = resolveAssetRoute('#concepts%2Fmood%2Frose.png?asset=concept-image', index);
  const scopedGalleryTargets = resolveAssetRouteTargets(scopedGallery, index);
  assert.equal(scopedGalleryTargets.kind, 'gallery');
  assert.equal(scopedGallery.asset?.id, 'concept-image');
  assert.equal(scopedGalleryTargets.initialGalleryFile?.path, 'concepts/mood/rose.png');

  const textureInspector = resolveAssetRoute(
    '#concepts%2Fmood%2Frose.png?asset=concept-image&view=texture',
    index,
  );
  const textureInspectorTargets = resolveAssetRouteTargets(textureInspector, index);
  assert.equal(textureInspector.view, 'texture');
  assert.equal(textureInspectorTargets.kind, 'inspector');
  assert.equal(textureInspectorTargets.inspectorMode, 'texture');
  assert.equal(textureInspectorTargets.detailFile.path, 'concepts/mood/rose.png');

  const materialInspector = resolveAssetRoute('#asset%2Fone.glb?view=material', index);
  const materialInspectorTargets = resolveAssetRouteTargets(materialInspector, index);
  assert.equal(materialInspectorTargets.kind, 'inspector');
  assert.equal(materialInspectorTargets.inspectorMode, 'material');

  const invalidInspectorMode = resolveAssetRoute('#concepts%2Fmood%2Frose.png?view=material', index);
  assert.equal(resolveAssetRouteTargets(invalidInspectorMode, index).kind, 'gallery');
  assert.equal(Object.hasOwn(textureInspectorTargets, 'galleryFolder'), false);

  assert.equal(imageTypes.has('svg'), true);
  assert.equal(textureTypes.has('svg'), false);
  const svgImage = resolveAssetRoute('#concepts%2Fmood%2Fdiagram.svg', index);
  assert.equal(resolveAssetRouteTargets(svgImage, index).kind, 'gallery');
  const svgTextureRequest = resolveAssetRoute('#concepts%2Fmood%2Fdiagram.svg?view=texture', index);
  assert.equal(svgTextureRequest.view, undefined);
  assert.equal(resolveAssetRouteTargets(svgTextureRequest, index).kind, 'gallery');

  const folderRoute = resolveAssetRoute('#asset', index);
  const folderTargets = resolveAssetRouteTargets(folderRoute, index);
  assert.equal(folderTargets.kind, 'asset');
  assert.equal(folderTargets.folderAsset?.id, 'asset-a');
  assert.equal(folderTargets.detailFile.path, 'asset/one.glb');
  assert.equal(folderTargets.folder.path, 'asset');

  const collectionRoute = resolveAssetRoute('#characters', index);
  const collectionTargets = resolveAssetRouteTargets(collectionRoute, index);
  assert.equal(collectionTargets.kind, 'folder');
  assert.equal(collectionTargets.folder.path, 'characters');

  const fileRoute = resolveAssetRoute('#characters%2Fvisible%2Fvisible.glb', index);
  const fileTargets = resolveAssetRouteTargets(fileRoute, index);
  assert.equal(fileTargets.kind, 'file');
  assert.equal(fileTargets.requestedFile.path, 'characters/visible/visible.glb');
  assert.equal(fileTargets.detailFile.path, 'characters/visible/visible.glb');
});

test('folder routes fall back when a structured asset has no indexed detail model', () => {
  const missingModelAssets: StructuredAsset[] = [
    {
      id: 'missing-concept-model',
      name: 'Concepts Without Model',
      folder: 'concepts/mood',
      models: ['concepts/mood/missing.glb'],
      modelVariants: [{ name: 'Missing Model', paths: ['concepts/mood/missing.glb'] }],
      textures: [],
      sources: [],
    },
    {
      id: 'missing-folder-model',
      name: 'Folder Without Model',
      folder: 'unmodeled',
      models: ['unmodeled/missing.glb'],
      modelVariants: [{ name: 'Missing Model', paths: ['unmodeled/missing.glb'] }],
      textures: [],
      sources: [],
    },
  ];
  const index = createAssetIndex(
    [...records, { path: 'unmodeled/notes.txt', size: 23 }],
    folderMetadata,
    [...structuredAssets, ...missingModelAssets],
  );

  const conceptTargets = resolveAssetRouteTargets(resolveAssetRoute('#concepts%2Fmood', index), index);
  assert.equal(conceptTargets.kind, 'gallery');
  assert.equal(conceptTargets.galleryFolder.path, 'concepts/mood');

  const plainTargets = resolveAssetRouteTargets(resolveAssetRoute('#unmodeled', index), index);
  assert.equal(plainTargets.kind, 'folder');
  assert.equal(plainTargets.folder.path, 'unmodeled');
});

test('route context resolves effective assets and active folders with route policy', () => {
  const index = makeIndex();

  const folderContext = resolveAssetRouteContext(resolveAssetRoute('#asset', index), index);
  assert.equal(folderContext.targets.kind, 'asset');
  assert.equal(folderContext.asset?.id, 'asset-a');
  assert.equal(folderContext.activeFolderPath, 'asset');

  const fileContext = resolveAssetRouteContext(resolveAssetRoute('#asset%2Fone.glb', index), index);
  assert.equal(fileContext.targets.kind, 'file');
  assert.equal(fileContext.asset?.id, 'asset-a');
  assert.equal(fileContext.activeFolderPath, 'asset');

  const inspectorContext = resolveAssetRouteContext(
    resolveAssetRoute('#asset%2Fone.glb?view=material', index),
    index,
  );
  assert.equal(inspectorContext.targets.kind, 'inspector');
  assert.equal(inspectorContext.asset?.id, 'asset-a');
  assert.equal(inspectorContext.activeFolderPath, 'asset');

  const galleryContext = resolveAssetRouteContext(resolveAssetRoute('#concepts%2Fmood%2Frose.png', index), index);
  assert.equal(galleryContext.targets.kind, 'gallery');
  assert.equal(galleryContext.asset, undefined);
  assert.equal(galleryContext.activeFolderPath, 'concepts/mood');

  const scopedGalleryContext = resolveAssetRouteContext(
    resolveAssetRoute('#concepts%2Fmood%2Frose.png?asset=concept-image', index),
    index,
  );
  assert.equal(scopedGalleryContext.asset?.id, 'concept-image');
  assert.equal(scopedGalleryContext.activeFolderPath, 'concepts/mood');

  const ambiguousIndex = createAssetIndex(records, {}, [
    ...structuredAssets,
    {
      id: 'asset-c',
      name: 'Asset C',
      models: ['characters/visible/visible.glb'],
      modelVariants: [{ name: 'Asset C', paths: ['characters/visible/visible.glb'] }],
      textures: [],
      sources: [],
    },
  ]);
  const ambiguousContext = resolveAssetRouteContext(
    resolveAssetRoute('#characters%2Fvisible%2Fvisible.glb', ambiguousIndex),
    ambiguousIndex,
  );
  assert.equal(ambiguousContext.asset, undefined);
  assert.equal(ambiguousContext.activeFolderPath, 'characters/visible');
});

test('route resolution keeps query key shape and applies aliases to paths and slots', () => {
  const index = makeIndex();
  const aliases = new Map([
    ['old/visible.glb', 'characters/visible/visible.glb'],
    ['old/owner.glb', 'asset/one.glb'],
  ]);
  const resolvePath = (path: string): string => aliases.get(path) || path;

  const plain = resolveAssetRoute('#characters%2Fvisible%2Fvisible.glb', index, resolvePath);
  assert.deepEqual(plain, { path: 'characters/visible/visible.glb' });
  assert.deepEqual(Object.keys(plain), ['path']);

  const aliased = resolveAssetRoute(
    '#old%2Fvisible.glb?owner=old%2Fowner.glb&slot=slot%3Aold%2Fowner.glb%3Amesh%3A0',
    index,
    resolvePath,
  );
  assert.equal(aliased.path, 'characters/visible/visible.glb');
  assert.equal(aliased.owner, 'asset/one.glb');
  assert.equal(aliased.slot, 'slot:asset/one.glb:mesh:0');

  const invalid = resolveAssetRoute('#does-not-exist?view=material', index);
  assert.deepEqual(invalid, { path: '' });
});

test('route hash parsing and edits preserve legacy raw paths and query serialization', () => {
  const legacyHash = '#characters/visible/visible.glb?asset=asset-b&view=material';
  const parsed = parseAssetRouteHash(legacyHash);

  assert.equal(parsed.path, 'characters/visible/visible.glb');
  assert.equal(parsed.hasQuery, true);
  assert.equal(parsed.params.get('asset'), 'asset-b');
  assert.equal(parsed.params.get('view'), 'material');
  assert.equal(
    replaceAssetRouteParam(legacyHash, 'owner', 'asset/one.glb'),
    '#characters/visible/visible.glb?asset=asset-b&view=material&owner=asset%2Fone.glb',
  );
  assert.equal(
    serializeAssetRouteHash({ path: 'characters/visible/visible.glb', values: { asset: 'asset-b', view: 'material' } }),
    '#characters%2Fvisible%2Fvisible.glb?asset=asset-b&view=material',
  );
});

test('route hash parsing keeps malformed path fallback while editing its raw fragment', () => {
  const malformedHash = '#characters/visible/%E0%A4%A?asset=asset-b';
  const parsed = parseAssetRouteHash(malformedHash);

  assert.equal(parsed.path, '');
  assert.equal(parsed.hasQuery, true);
  assert.equal(parsed.params.get('asset'), 'asset-b');
  assert.equal(
    replaceAssetRouteParam(malformedHash, 'view', 'material'),
    '#characters/visible/%E0%A4%A?asset=asset-b&view=material',
  );
});

test('route hash parsing catches malformed decoding without swallowing path, owner, or slot resolver errors', () => {
  let malformedPathResolved = false;
  const malformed = parseAssetRouteHash('#bad%ZZ', (): string => {
    malformedPathResolved = true;
    throw new Error('resolver should not be called for malformed path encoding');
  });
  assert.equal(malformed.path, '');
  assert.equal(malformedPathResolved, false);

  const pathFailure = new Error('path resolver failed');
  assert.throws(
    () => parseAssetRouteHash('#asset/one.glb', (): string => { throw pathFailure; }),
    (error: unknown) => error === pathFailure,
  );

  const ownerFailure = new Error('owner resolver failed');
  assert.throws(
    () => parseAssetRouteHash('#asset/one.glb?owner=bad', path => {
      if (path === 'bad') throw ownerFailure;
      return path;
    }),
    (error: unknown) => error === ownerFailure,
  );

  const slotFailure = new Error('slot resolver failed');
  assert.throws(
    () => parseAssetRouteHash('#asset/one.glb?slot=slot%3Abad%3Amesh%3A0', path => {
      if (path === 'bad') throw slotFailure;
      return path;
    }),
    (error: unknown) => error === slotFailure,
  );
});

test('route controller scope keeps the initial signal and replaces stale or changed-index scopes', () => {
  const firstIndex = makeIndex();
  const secondIndex = makeIndex();
  const initial = ensureRouteControllerScope(null, firstIndex);
  assert.equal(initial.assetIndex, firstIndex);
  assert.equal(initial.controller.signal.aborted, false);
  assert.equal(ensureRouteControllerScope(initial, firstIndex), initial);

  const changedIndexScope = ensureRouteControllerScope(initial, secondIndex);
  assert.notEqual(changedIndexScope, initial);
  assert.equal(initial.controller.signal.aborted, true);
  assert.equal(changedIndexScope.assetIndex, secondIndex);
  assert.equal(changedIndexScope.controller.signal.aborted, false);
  assert.equal(ensureRouteControllerScope(changedIndexScope, secondIndex), changedIndexScope);

  changedIndexScope.controller.abort();
  const replayedScope = ensureRouteControllerScope(changedIndexScope, secondIndex);
  assert.notEqual(replayedScope, changedIndexScope);
  assert.equal(replayedScope.assetIndex, secondIndex);
  assert.equal(replayedScope.controller.signal.aborted, false);
});
