import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fallbackSlotId,
  getTextureOwnersFromManifest,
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
