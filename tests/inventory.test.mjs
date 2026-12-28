import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assetInventory } from '../src/js/inventory.mjs';

async function loadInventory(plugin) {
  const resolvedId = plugin.resolveId('virtual:asset-inventory');
  assert.ok(resolvedId, 'virtual inventory module should resolve');
  const source = await plugin.load(resolvedId);
  return import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
}

test('collection metadata validates artwork and omits metadata from the inventory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'asset-inventory-'));
  const resources = join(root, 'resources');
  await mkdir(join(resources, 'woodland', 'root'), { recursive: true });
  await writeFile(join(resources, 'woodland', 'root', 'cover.png'), 'image');
  await writeFile(join(resources, 'woodland', 'root', 'cover.svg'), '<svg/>');
  await writeFile(join(resources, 'outside.png'), 'image');
  await writeFile(join(resources, '.DS_Store'), 'Finder metadata');
  await writeFile(join(resources, 'woodland', 'root', '.DS_Store'), 'Finder metadata');
  await writeFile(join(resources, 'woodland', 'metainfo.yaml'), [
    'title: Woodland',
    'cover_image: root/cover.svg',
    'heading_image: ../outside.png',
    'entries:',
    '  root:',
    '    title: Parent Label',
    '    tags: [Movement, Playful]',
  ].join('\n'));
  await writeFile(join(resources, 'woodland', 'root', 'metainfo.yml'), [
    'title: Roots',
    'hidden: true',
    'icon: not-an-icon',
    'cover_image: missing.png',
  ].join('\n'));
  const warnings = [];
  const originalWarn = console.warn;
  try {
    console.warn = (...message) => warnings.push(message.join(' '));
    const plugin = assetInventory();
    plugin.configResolved({ root });
    const data = await loadInventory(plugin);
    const parent = data.folderMetadata.woodland;
    const child = data.folderMetadata['woodland/root'];
    assert.equal(parent.cover_image, 'woodland/root/cover.svg');
    assert.deepEqual(parent.entries.root.tags, ['Movement', 'Playful']);
    assert.equal(parent.heading_image, undefined);
    assert.equal(child.icon, undefined);
    assert.equal(child.hidden, true);
    assert.equal(child.cover_image, undefined);
    assert.equal(({ ...parent.entries.root, ...child }).title, 'Roots');
    assert.ok(data.default.every(record => !/metainfo\.ya?ml$/.test(record.path)));
    assert.ok(data.default.every(record => !record.path.endsWith('.DS_Store')));
    assert.ok(warnings.some(message => message.includes(
      'Ignoring invalid heading_image path in collection metadata woodland',
    )));
    assert.ok(warnings.some(message => message.includes(
      'Ignoring invalid icon in collection metadata woodland/root',
    )));
    assert.ok(warnings.some(message => message.includes(
      'Ignoring missing cover_image in collection metadata woodland/root',
    )));
  } finally {
    console.warn = originalWarn;
    await rm(root, { recursive: true, force: true });
  }
});

test('structured asset contents resolve existing members without changing file paths', async () => {
  const root = await mkdtemp(join(tmpdir(), 'asset-contents-'));
  const resources = join(root, 'resources');
  try {
    await mkdir(join(resources, 'arch', 'exports'), { recursive: true });
    await mkdir(join(resources, 'roots', 'exports'), { recursive: true });
    await writeFile(join(resources, 'arch', 'exports', 'Bellflower Arch.fbx'), '');
    await writeFile(join(resources, 'arch', 'exports', 'Bellflower Arch.glb'), '');
    await writeFile(join(resources, 'arch', 'exports', 'Neighbor.fbx'), '');
    await writeFile(join(resources, 'roots', 'exports', 'Moss Root Arch.fbx'), '');
    await writeFile(join(resources, 'roots', 'exports', 'Moss Root Arch.glb'), '');
    await writeFile(join(resources, 'roots', 'exports', 'Root Walk Shell.fbx'), '');
    await writeFile(join(resources, 'roots', 'exports', 'Root Walk Shell.glb'), '');
    await writeFile(join(resources, 'arch', 'Petals.png'), '');
    await writeFile(join(resources, 'arch', 'Sketch.svg'), '<svg/>');
    await writeFile(join(resources, 'Shared Master.blend'), '');
    await writeFile(join(resources, 'arch', 'arch.asset.json'), JSON.stringify({
      id: 'woodland.arch',
      display_name: 'Bellflower Arch',
      family: 'forest_v2',
      models: { glb: 'exports/Bellflower Arch.glb', fbx: 'exports/Bellflower Arch.fbx' },
      contents: {
        folder: '.',
        textures: ['Petals.png', 'Sketch.svg', 'Missing.png'],
        sources: ['../Shared Master.blend', '../Shared Master.blend'],
      },
    }));
    await writeFile(join(resources, 'roots', 'roots.asset.json'), JSON.stringify({
      id: 'woodland.roots',
      display_name: 'Roots',
      models: {
        moss_root_arch: 'exports/Moss Root Arch.fbx',
        moss_root_arch_glb: 'exports/Moss Root Arch.glb',
        root_walk_shell: 'exports/Root Walk Shell.fbx',
        root_walk_shell_glb: 'exports/Root Walk Shell.glb',
      },
      contents: {
        folder: '.',
        sources: ['../Shared Master.blend'],
      },
    }));
    const plugin = assetInventory();
    plugin.configResolved({ root });
    const data = await loadInventory(plugin);
    assert.deepEqual(data.structuredAssets.find(asset => asset.id === 'woodland.arch'), {
      id: 'woodland.arch',
      name: 'Bellflower Arch',
      family: 'forest_v2',
      folder: 'arch',
      models: ['arch/exports/Bellflower Arch.glb', 'arch/exports/Bellflower Arch.fbx'],
      modelVariants: [{
        name: 'Bellflower Arch',
        paths: ['arch/exports/Bellflower Arch.glb', 'arch/exports/Bellflower Arch.fbx'],
      }],
      textures: ['arch/Petals.png'],
      sources: ['Shared Master.blend'],
    });
    assert.deepEqual(data.structuredAssets.find(asset => asset.id === 'woodland.roots'), {
      id: 'woodland.roots',
      name: 'Roots',
      folder: 'roots',
      models: [
        'roots/exports/Moss Root Arch.fbx',
        'roots/exports/Moss Root Arch.glb',
        'roots/exports/Root Walk Shell.fbx',
        'roots/exports/Root Walk Shell.glb',
      ],
      modelVariants: [
        {
          name: 'moss_root_arch',
          paths: ['roots/exports/Moss Root Arch.fbx', 'roots/exports/Moss Root Arch.glb'],
        },
        {
          name: 'root_walk_shell',
          paths: ['roots/exports/Root Walk Shell.fbx', 'roots/exports/Root Walk Shell.glb'],
        },
      ],
      textures: [],
      sources: ['Shared Master.blend'],
    });
    assert.deepEqual(data.default.find(record => record.path === 'arch/exports/Bellflower Arch.fbx'), {
      id: 'woodland.arch', name: 'Bellflower Arch', path: 'arch/exports/Bellflower Arch.fbx', size: 0,
    });
    assert.ok(data.default.some(record => record.path === 'arch/exports/Neighbor.fbx'));
    assert.ok(data.default.some(record => record.path === 'arch/Sketch.svg'));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('root character FBX creates an entity with its own files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'character-inventory-'));
  const character = join(root, 'resources', 'characters', 'chibi');
  try {
    await mkdir(join(character, 'inputs'), { recursive: true });
    await mkdir(join(character, 'animation'), { recursive: true });
    for (const path of [
      'Hero.fbx', 'Hero.glb', 'inputs/Hero.blend', 'inputs/skin.png', 'inputs/mark.svg', 'animation/Idle.fbx',
    ]) {
      await writeFile(join(character, path), '');
    }
    await writeFile(join(character, 'metainfo.yaml'), 'title: Chibi\n');
    const plugin = assetInventory();
    plugin.configResolved({ root });
    const data = await loadInventory(plugin);
    const asset = data.structuredAssets.find(item => item.folder === 'characters/chibi');
    assert.equal(asset.name, 'Chibi');
    assert.deepEqual(new Set(asset.models), new Set(['characters/chibi/Hero.fbx', 'characters/chibi/Hero.glb']));
    assert.deepEqual(new Set(asset.modelVariants[0].paths), new Set(asset.models));
    assert.deepEqual(asset.textures, ['characters/chibi/inputs/skin.png']);
    assert.deepEqual(asset.sources, ['characters/chibi/inputs/Hero.blend']);
    assert.equal(data.structuredAssets.some(item => item.folder === 'characters/chibi/animation'), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('collection image validation distinguishes missing paths from other filesystem errors', async () => {
  const root = await mkdtemp(join(tmpdir(), 'collection-image-errors-'));
  const resources = join(root, 'resources');
  const warnings = [];
  const originalWarn = console.warn;
  try {
    await mkdir(join(resources, 'group', 'child'), { recursive: true });
    await mkdir(join(resources, 'blocker'), { recursive: true });
    await writeFile(join(resources, 'group', 'fallback.png'), 'image');
    await symlink('loop.png', join(resources, 'group', 'child', 'loop.png'));
    await writeFile(join(resources, 'blocker', 'not-a-directory'), 'file');
    await writeFile(join(resources, 'group', 'metainfo.yaml'), 'cover_image: fallback.png\n');
    await writeFile(join(resources, 'group', 'child', 'metainfo.yaml'), [
      'cover_image: loop.png',
      'heading_image: missing.png',
    ].join('\n'));
    await writeFile(join(resources, 'blocker', 'metainfo.yaml'), 'heading_image: not-a-directory/child.png\n');

    console.warn = (...message) => warnings.push(message.join(' '));
    const plugin = assetInventory();
    plugin.configResolved({ root });
    const data = await loadInventory(plugin);

    assert.equal(data.folderMetadata.group.cover_image, 'group/fallback.png');
    assert.equal(data.folderMetadata['group/child'].cover_image, undefined);
    assert.equal(data.folderMetadata['group/child'].heading_image, undefined);
    assert.equal(data.folderMetadata.blocker.heading_image, undefined);
    assert.ok(warnings.some(message => message.includes(
      'Could not validate cover_image in collection metadata group/child: ELOOP',
    )));
    assert.ok(warnings.some(message => message.includes(
      'Ignoring missing heading_image in collection metadata group/child',
    )));
    assert.ok(warnings.some(message => message.includes(
      'Ignoring missing heading_image in collection metadata blocker',
    )));
  } finally {
    console.warn = originalWarn;
    await rm(root, { recursive: true, force: true });
  }
});

test('asset metadata keeps valid labels and falls back for invalid labels', async () => {
  const root = await mkdtemp(join(tmpdir(), 'asset-labels-'));
  const resources = join(root, 'resources');
  const warnings = [];
  const originalWarn = console.warn;
  try {
    await mkdir(join(resources, 'models'), { recursive: true });
    await writeFile(join(resources, 'models', 'unknown.glb'), '');
    await writeFile(join(resources, 'models', 'invalid-id.glb'), '');
    await writeFile(join(resources, 'unknown-label.asset.json'), JSON.stringify({
      id: 'valid.asset-id',
      display_name: { unknown: 'object' },
      models: { glb: 'models/unknown.glb' },
      contents: { folder: 'models' },
    }));
    await writeFile(join(resources, 'invalid-id.asset.json'), JSON.stringify({
      id: { invalid: true },
      display_name: 'Kept Display Name',
      models: { glb: 'models/invalid-id.glb' },
      contents: { folder: 'models' },
    }));

    console.warn = (...message) => warnings.push(message.join(' '));
    const plugin = assetInventory();
    plugin.configResolved({ root });
    const data = await loadInventory(plugin);

    const fallbackAsset = data.structuredAssets.find(asset => asset.id === 'valid.asset-id');
    assert.equal(fallbackAsset.name, 'unknown-label');
    assert.deepEqual(fallbackAsset.modelVariants, [{
      name: 'unknown-label',
      paths: ['models/unknown.glb'],
    }]);
    const fallbackRecord = data.default.find(record => record.path === 'models/unknown.glb');
    assert.equal(Object.hasOwn(fallbackRecord, 'name'), false);
    assert.equal(fallbackRecord.path, 'models/unknown.glb');
    assert.equal(fallbackRecord.id, 'valid.asset-id');

    const validNameRecord = data.default.find(record => record.path === 'models/invalid-id.glb');
    assert.equal(validNameRecord.name, 'Kept Display Name');
    assert.equal(Object.hasOwn(validNameRecord, 'id'), false);
    assert.equal(data.structuredAssets.some(asset => asset.name === 'Kept Display Name'), false);
    assert.ok(warnings.some(message => message.includes(
      `Ignoring invalid display_name in asset metadata ${join(resources, 'unknown-label.asset.json')}`,
    )));
    assert.ok(warnings.some(message => message.includes(
      `Ignoring invalid id in asset metadata ${join(resources, 'invalid-id.asset.json')}`,
    )));
  } finally {
    console.warn = originalWarn;
    await rm(root, { recursive: true, force: true });
  }
});

test('malformed asset metadata is recoverable and legacy labels apply without contents', async () => {
  const root = await mkdtemp(join(tmpdir(), 'asset-json-recovery-'));
  const resources = join(root, 'resources');
  const warnings = [];
  const originalWarn = console.warn;
  try {
    await mkdir(join(resources, 'models'), { recursive: true });
    await writeFile(join(resources, 'models', 'broken.glb'), '');
    await writeFile(join(resources, 'models', 'legacy.glb'), '');
    await writeFile(join(resources, 'broken.asset.json'), '{"id":');
    await writeFile(join(resources, 'legacy.asset.json'), JSON.stringify({
      id: 'legacy.asset',
      display_name: 'Legacy Model',
      models: { glb: 'models/legacy.glb' },
    }));

    console.warn = (...message) => warnings.push(message.join(' '));
    const plugin = assetInventory();
    plugin.configResolved({ root });
    const data = await loadInventory(plugin);

    const legacyRecord = data.default.find(record => record.path === 'models/legacy.glb');
    assert.deepEqual(legacyRecord, {
      path: 'models/legacy.glb', size: 0, name: 'Legacy Model', id: 'legacy.asset',
    });
    const brokenRecord = data.default.find(record => record.path === 'models/broken.glb');
    assert.equal(Object.hasOwn(brokenRecord, 'name'), false);
    assert.equal(Object.hasOwn(brokenRecord, 'id'), false);
    assert.deepEqual(data.structuredAssets, []);
    assert.ok(warnings.some(message => message.includes(
      `Could not read asset metadata ${join(resources, 'broken.asset.json')}`,
    )));
  } finally {
    console.warn = originalWarn;
    await rm(root, { recursive: true, force: true });
  }
});
