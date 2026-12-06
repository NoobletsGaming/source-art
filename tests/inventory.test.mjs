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
  await writeFile(join(resources, 'woodland', 'metainfo.yaml'), [
    'title: Woodland',
    'cover_image: root/cover.png',
    'heading_image: ../outside.png',
    'entries:',
    '  root:',
    '    title: Parent Label',
  ].join('\n'));
  await writeFile(join(resources, 'woodland', 'root', 'metainfo.yml'), [
    'title: Roots',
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
    assert.equal(parent.heading_image, undefined);
    assert.equal(child.icon, undefined);
    assert.equal(child.cover_image, undefined);
    assert.equal(({ ...parent.entries.root, ...child }).title, 'Roots');
    assert.ok(data.default.every(record => !/metainfo\.ya?ml$/.test(record.path)));
    assert.equal(warnings.length, 3);
  } finally {
    console.warn = originalWarn;
    await rm(root, { recursive: true, force: true });
  }
});
