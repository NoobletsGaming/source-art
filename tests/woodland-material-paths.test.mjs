import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createModelRecipeIndex,
  fallbackSlotId,
  getTextureOwnersFromManifest,
  materialSlotIdentity,
  recipeSlotId,
  resolveTexturePath,
} from '../src/js/threejs/material-paths.js';

const file = (path, name) => ({ path, name });

test('manifest source paths win over duplicate texture basenames', () => {
  const inventory = [file('environment/a/T_Bark.png'), file('environment/b/T_Bark.png')];
  assert.deepEqual(
    resolveTexturePath('T_Bark', { source: 'environment/b/T_Bark.png' }, inventory),
    { path: 'environment/b/T_Bark.png', verified: true, candidates: [] },
  );
});

test('fallback texture matches must be unique and preserve explicit extensions', () => {
  assert.deepEqual(
    resolveTexturePath('T_Leaf', null, [file('environment/plants/T_Leaf.png')]),
    { path: 'environment/plants/T_Leaf.png', verified: true, candidates: [] },
  );
  assert.deepEqual(
    resolveTexturePath('T_Leaf.png', null, [file('environment/plants/T_Leaf.jpg'), file('environment/plants/T_Leaf.png')]),
    { path: 'environment/plants/T_Leaf.png', verified: true, candidates: [] },
  );
});

test('ambiguous and missing explicit paths never resolve to a guessed texture', () => {
  const inventory = [file('environment/a/T_Leaf.png'), file('environment/b/T_Leaf.png')];
  assert.deepEqual(resolveTexturePath('T_Leaf', null, inventory), {
    verified: false,
    candidates: ['environment/a/T_Leaf.png', 'environment/b/T_Leaf.png'],
  });
  assert.deepEqual(
    resolveTexturePath('environment/missing/T_Leaf.png', null, [file('environment/a/T_Leaf.png')]),
    { verified: false, candidates: [] },
  );
});

test('a missing explicit texture source does not fall back to a unique basename', () => {
  assert.deepEqual(
    resolveTexturePath('T_Leaf', { source: 'environment/missing/T_Leaf.png' }, [
      file('environment/available/T_Leaf.png'),
    ]),
    { verified: false, candidates: [] },
  );
});

test('texture owners include verified source models and only mapped inventory GLBs', () => {
  const sourcePath = 'environment/woodland/root/SM_RootArch.fbx';
  const glbPath = 'environment/woodland/root/root_arch.glb';
  const barkPath = 'environment/woodland/shared/T_Bark.png';
  const inventory = [file(sourcePath), file(glbPath), file(glbPath.replace(/\.glb$/, '.asset.json')), file(barkPath)];
  const manifest = {
    models: {
      'valley_root/root_arch.glb': {
        source: sourcePath,
        materials: { Woodland_00: { source_slot: 'Bark', albedo: 'T_Bark' } },
      },
    },
    textures: { T_Bark: { source: barkPath } },
  };

  assert.deepEqual(getTextureOwnersFromManifest(barkPath, manifest, inventory), [
    { path: sourcePath, slot: 'Woodland_00', name: 'SM_RootArch.fbx · Bark', channel: 'albedo' },
    { path: glbPath, slot: 'Woodland_00', name: 'root_arch.glb · Bark', channel: 'albedo' },
  ]);

  assert.deepEqual(getTextureOwnersFromManifest('environment/woodland/shared/missing.png', manifest, inventory), []);
});

test('texture owners follow structured variants when the exported GLB is renamed', () => {
  const sourcePath = 'environment/woodland/root/SM_RootArch.fbx';
  const renamedGlb = 'environment/woodland/exports/root-arch-preview.glb';
  const barkPath = 'environment/woodland/shared/T_Bark.png';
  const inventory = [file(sourcePath), file(renamedGlb), file(barkPath)];
  const modelKey = 'woodland_root/legacy_root_arch.glb';
  const model = {
    source: sourcePath,
    materials: { Woodland_00: { source_slot: 'Bark', albedo: 'T_Bark' } },
  };
  const manifest = {
    models: { [modelKey]: model },
    textures: { T_Bark: { source: barkPath } },
  };
  const structuredAssets = [{
    models: [sourcePath, renamedGlb],
    modelVariants: [{ name: 'Root Arch', paths: [sourcePath, renamedGlb] }],
  }];
  const modelRecipeIndex = createModelRecipeIndex(manifest, structuredAssets, inventory);

  assert.equal(modelRecipeIndex.get(sourcePath)?.[0], modelKey);
  assert.equal(modelRecipeIndex.get(renamedGlb)?.[0], modelKey);
  assert.deepEqual(getTextureOwnersFromManifest(barkPath, manifest, inventory, structuredAssets, modelRecipeIndex), [
    { path: sourcePath, slot: 'Woodland_00', name: 'SM_RootArch.fbx · Bark', channel: 'albedo' },
    { path: renamedGlb, slot: 'Woodland_00', name: 'root-arch-preview.glb · Bark', channel: 'albedo' },
  ]);
});

test('ambiguous structured variants do not guess an exported model owner', () => {
  const sourcePath = 'environment/woodland/root/SM_RootArch.fbx';
  const firstGlb = 'environment/woodland/exports/root-arch-a.glb';
  const secondGlb = 'environment/woodland/exports/root-arch-b.glb';
  const barkPath = 'environment/woodland/shared/T_Bark.png';
  const inventory = [file(sourcePath), file(firstGlb), file(secondGlb), file(barkPath)];
  const modelKey = 'woodland_root/legacy_root_arch.glb';
  const model = {
    source: sourcePath,
    materials: { Woodland_00: { source_slot: 'Bark', albedo: 'T_Bark' } },
  };
  const manifest = {
    models: { [modelKey]: model },
    textures: { T_Bark: { source: barkPath } },
  };
  const structuredAssets = [firstGlb, secondGlb].map(path => ({
    models: [sourcePath, path],
    modelVariants: [{ name: path, paths: [sourcePath, path] }],
  }));
  const modelRecipeIndex = createModelRecipeIndex(manifest, structuredAssets, inventory);

  assert.equal(modelRecipeIndex.get(sourcePath)?.[0], modelKey);
  assert.equal(modelRecipeIndex.has(firstGlb), false);
  assert.equal(modelRecipeIndex.has(secondGlb), false);
  assert.deepEqual(getTextureOwnersFromManifest(barkPath, manifest, inventory, structuredAssets, modelRecipeIndex), [
    { path: sourcePath, slot: 'Woodland_00', name: 'SM_RootArch.fbx · Bark', channel: 'albedo' },
  ]);
});

test('current variant metadata suppresses the legacy basename and sidecar guess', () => {
  const sourcePath = 'environment/woodland/root/SM_RootArch.fbx';
  const guessedGlb = 'environment/woodland/root/legacy_root_arch.glb';
  const sidecar = guessedGlb.replace(/\.glb$/, '.asset.json');
  const inventory = [file(sourcePath), file(guessedGlb), file(sidecar)];
  const model = { source: sourcePath };
  const manifest = { models: { 'legacy_root_arch.glb': model } };
  const modelRecipeIndex = createModelRecipeIndex(manifest, [{
    models: [sourcePath],
    modelVariants: [],
  }], inventory);

  assert.deepEqual(modelRecipeIndex.get(sourcePath), ['legacy_root_arch.glb', model]);
  assert.equal(modelRecipeIndex.has(guessedGlb), false);
});

test('multiple recipes claiming one export leave the shared GLB ambiguous', () => {
  const firstSource = 'environment/woodland/root/SM_RootArch_A.fbx';
  const secondSource = 'environment/woodland/root/SM_RootArch_B.fbx';
  const sharedGlb = 'environment/woodland/exports/root-arch.glb';
  const barkPath = 'environment/woodland/shared/T_Bark.png';
  const inventory = [file(firstSource), file(secondSource), file(sharedGlb), file(barkPath)];
  const manifest = {
    models: {
      'roots/root_arch_a.glb': {
        source: firstSource,
        materials: { First: { source_slot: 'First', albedo: 'T_Bark' } },
      },
      'roots/root_arch_b.glb': {
        source: secondSource,
        materials: { Second: { source_slot: 'Second', albedo: 'T_Bark' } },
      },
    },
    textures: { T_Bark: { source: barkPath } },
  };
  const structuredAssets = [firstSource, secondSource].map(sourcePath => ({
    models: [sourcePath, sharedGlb],
    modelVariants: [{ name: sourcePath, paths: [sourcePath, sharedGlb] }],
  }));
  const modelRecipeIndex = createModelRecipeIndex(manifest, structuredAssets, inventory);

  assert.equal(modelRecipeIndex.get(sharedGlb), null);
  assert.equal(modelRecipeIndex.get(firstSource)?.[0], 'roots/root_arch_a.glb');
  assert.equal(modelRecipeIndex.get(secondSource)?.[0], 'roots/root_arch_b.glb');
  assert.deepEqual(getTextureOwnersFromManifest(barkPath, manifest, inventory, structuredAssets, modelRecipeIndex)
    .map(owner => owner.path), [firstSource, secondSource]);
});

test('only GLB model variants become recipe aliases', () => {
  const sourcePath = 'environment/woodland/root/SM_RootArch.fbx';
  const glbPath = 'environment/woodland/exports/root-arch.glb';
  const objPath = 'environment/woodland/exports/root-arch.obj';
  const gltfPath = 'environment/woodland/exports/root-arch.gltf';
  const inventory = [file(sourcePath), file(glbPath), file(objPath), file(gltfPath)];
  const manifest = {
    models: {
      'roots/root_arch.glb': { source: sourcePath },
    },
  };
  const structuredAssets = [{
    models: [sourcePath, glbPath, objPath, gltfPath],
    modelVariants: [{ name: 'Root Arch', paths: [sourcePath, glbPath, objPath, gltfPath] }],
  }];
  const modelRecipeIndex = createModelRecipeIndex(manifest, structuredAssets, inventory);

  assert.ok(modelRecipeIndex.has(sourcePath));
  assert.ok(modelRecipeIndex.has(glbPath));
  assert.equal(modelRecipeIndex.has(objPath), false);
  assert.equal(modelRecipeIndex.has(gltfPath), false);
});

test('a unique exact source takes precedence over another recipe alias', () => {
  const sourceGlb = 'environment/woodland/exports/shared.glb';
  const aliasSource = 'environment/woodland/root/SM_RootArch.fbx';
  const texturePath = 'environment/woodland/shared/T_Bark.png';
  const inventory = [file(sourceGlb), file(aliasSource), file(texturePath)];
  const manifest = {
    models: {
      'roots/direct_source.glb': {
        source: sourceGlb,
        materials: { Direct: { source_slot: 'Direct source', albedo: 'T_Bark' } },
      },
      'roots/alias_recipe.glb': {
        source: aliasSource,
        materials: { Alias: { source_slot: 'Alias', albedo: 'T_Bark' } },
      },
    },
    textures: { T_Bark: { source: texturePath } },
  };
  const structuredAssets = [{
    models: [aliasSource, sourceGlb],
    modelVariants: [{ name: 'Root Arch', paths: [aliasSource, sourceGlb] }],
  }];
  const modelRecipeIndex = createModelRecipeIndex(manifest, structuredAssets, inventory);

  assert.equal(modelRecipeIndex.get(sourceGlb)?.[0], 'roots/direct_source.glb');
  assert.deepEqual(getTextureOwnersFromManifest(texturePath, manifest, inventory, structuredAssets, modelRecipeIndex)
    .filter(owner => owner.path === sourceGlb), [
    { path: sourceGlb, slot: 'Direct', name: 'shared.glb · Direct source', channel: 'albedo' },
  ]);
});

test('multiple exact source recipes remain ambiguous', () => {
  const sourcePath = 'environment/woodland/root/SM_RootArch.fbx';
  const glbPath = 'environment/woodland/exports/root-arch.glb';
  const barkPath = 'environment/woodland/shared/T_Bark.png';
  const inventory = [file(sourcePath), file(glbPath), file(barkPath)];
  const manifest = {
    models: {
      'roots/first.glb': {
        source: sourcePath,
        materials: { First: { source_slot: 'First', albedo: 'T_Bark' } },
      },
      'roots/second.glb': {
        source: sourcePath,
        materials: { Second: { source_slot: 'Second', albedo: 'T_Bark' } },
      },
    },
    textures: { T_Bark: { source: barkPath } },
  };
  const structuredAssets = [{
    models: [sourcePath, glbPath],
    modelVariants: [{ name: 'Root Arch', paths: [sourcePath, glbPath] }],
  }];
  const modelRecipeIndex = createModelRecipeIndex(manifest, structuredAssets, inventory);

  assert.equal(modelRecipeIndex.get(sourcePath), null);
  assert.equal(modelRecipeIndex.get(glbPath), null);
  assert.deepEqual(getTextureOwnersFromManifest(barkPath, manifest, inventory, structuredAssets, modelRecipeIndex), []);
});

test('texture owner names keep models distinct when their asset names match', () => {
  const firstPath = 'environment/woodland/root/SM_Valley_MossRootArch.fbx';
  const secondPath = 'environment/woodland/root/SM_Valley_RootWalkShell.fbx';
  const barkPath = 'environment/woodland/root/Textures/T_VaultBark.png';
  const inventory = [file(firstPath, 'Roots'), file(secondPath, 'Roots'), file(barkPath)];
  const manifest = {
    models: {
      'valley_root/moss_root_arch.glb': {
        source: firstPath,
        materials: { Woodland_00: { source_slot: 'Bark', albedo: 'T_VaultBark' } },
      },
      'valley_root/root_walk_shell.glb': {
        source: secondPath,
        materials: { Woodland_00: { source_slot: 'Bark', albedo: 'T_VaultBark' } },
      },
    },
    textures: { T_VaultBark: { source: barkPath } },
  };

  const owners = getTextureOwnersFromManifest(barkPath, manifest, inventory);
  assert.equal(owners.length, 2);
  assert.match(owners[0].name, /SM_Valley_MossRootArch\.fbx/);
  assert.match(owners[1].name, /SM_Valley_RootWalkShell\.fbx/);
  assert.notEqual(owners[0].name, owners[1].name);
});

test('recipe and fallback slot IDs remain stable', () => {
  assert.equal(recipeSlotId('Woodland_00'), 'Woodland_00');
  assert.equal(fallbackSlotId('environment/props/rock.fbx', [1, 0, 3], 2), 'slot:environment/props/rock.fbx:1.0.3:2');
});

test('recipe slot identity keeps its first route ID and gives later instances unique IDs', () => {
  const path = 'environment/woodland/root/SM_RootArch.fbx';
  const first = materialSlotIdentity(path, [0], 0, 'Woodland_00', true);
  const repeatFirst = materialSlotIdentity(path, [0], 0, 'Woodland_00', true);
  const second = materialSlotIdentity(path, [1], 1, 'Woodland_00', false);
  const unconfigured = materialSlotIdentity(path, [2], 0, undefined, false);

  assert.deepEqual(first, { id: 'Woodland_00', recipeKey: 'Woodland_00' });
  assert.deepEqual(repeatFirst, first);
  assert.deepEqual(second, {
    id: fallbackSlotId(path, [1], 1),
    recipeKey: 'Woodland_00',
  });
  assert.deepEqual(unconfigured, { id: fallbackSlotId(path, [2], 0) });
  assert.notEqual(first.id, second.id);
});
