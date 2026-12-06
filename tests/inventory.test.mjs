import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assetInventory } from '../src/js/inventory.mjs';

test('collection metadata validates artwork and omits metadata from the inventory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'asset-inventory-'));
  const resources = join(root, 'resources');
  await mkdir(join(resources, 'woodland', 'root'), { recursive: true });
  await writeFile(join(resources, 'woodland', 'root', 'cover.png'), 'image');
  await writeFile(join(resources, 'outside.png'), 'image');
  await writeFile(join(resources, '.DS_Store'), 'Finder metadata');
  await writeFile(join(resources, 'woodland', 'root', '.DS_Store'), 'Finder metadata');
  await writeFile(join(resources, 'woodland', 'metainfo.yaml'), [
    'title: Woodland',
    'cover_image: root/cover.png',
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
    const source = await plugin.load('\0virtual:asset-inventory');
    const data = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    const parent = data.folderMetadata.woodland;
    const child = data.folderMetadata['woodland/root'];
    assert.equal(parent.cover_image, 'woodland/root/cover.png');
    assert.deepEqual(parent.entries.root.tags, ['Movement', 'Playful']);
    assert.equal(parent.heading_image, undefined);
    assert.equal(child.icon, undefined);
    assert.equal(child.hidden, true);
    assert.equal(child.cover_image, undefined);
    assert.equal(({ ...parent.entries.root, ...child }).title, 'Roots');
    assert.ok(data.default.every(record => !/metainfo\.ya?ml$/.test(record.path)));
    assert.ok(data.default.every(record => !record.path.endsWith('.DS_Store')));
    assert.equal(warnings.length, 3);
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
    await writeFile(join(resources, 'Shared Master.blend'), '');
    await writeFile(join(resources, 'arch', 'arch.asset.json'), JSON.stringify({
      id: 'woodland.arch',
      display_name: 'Bellflower Arch',
      family: 'forest_v2',
      models: { glb: 'exports/Bellflower Arch.glb', fbx: 'exports/Bellflower Arch.fbx' },
      contents: {
        folder: '.',
        textures: ['Petals.png', 'Missing.png'],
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
    const moduleSource = await plugin.load('\0virtual:asset-inventory');
    const data = await import('data:text/javascript;base64,' + Buffer.from(moduleSource).toString('base64'));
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
    for (const path of ['Hero.fbx', 'Hero.glb', 'inputs/Hero.blend', 'inputs/skin.png', 'animation/Idle.fbx']) {
      await writeFile(join(character, path), '');
    }
    await writeFile(join(character, 'metainfo.yaml'), 'title: Chibi\n');
    const plugin = assetInventory();
    plugin.configResolved({ root });
    const source = await plugin.load('\0virtual:asset-inventory');
    const data = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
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
