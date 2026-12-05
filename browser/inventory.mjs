import { readdir, readFile, stat } from 'node:fs/promises';
import { resolve, relative, join, dirname } from 'node:path';

const roots = ['archive', 'audio', 'characters', 'concepts', 'environment', 'gear', 'items', 'reviews'];

export function assetInventory() {
  const id = 'virtual:asset-inventory';
  const resolved = '\0' + id;
  let root;
  async function inventory() {
    const paths = [];
    async function walk(dir) {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) await walk(path);
        else if (entry.isFile()) paths.push(path);
      }
    }
    for (const folder of roots) await walk(resolve(root, folder));
    const records = await Promise.all(paths.map(async path => ({
      path: relative(root, path).replaceAll('\\', '/'),
      size: (await stat(path)).size,
    })));
    const byPath = new Map(records.map(record => [record.path, record]));
    for (const path of paths.filter(path => path.endsWith('.asset.json'))) {
      try {
        const metadata = JSON.parse(await readFile(path, 'utf8'));
        for (const model of Object.values(metadata.models || {})) {
          const modelPath = relative(root, resolve(dirname(path), model)).replaceAll('\\', '/');
          const record = byPath.get(modelPath);
          if (record) {
            record.name = metadata.display_name;
            record.id = metadata.id;
          }
        }
      } catch (error) {
        console.warn('Could not read asset metadata', path, error.message);
      }
    }
    return records;
  }
  return {
    name: 'asset-inventory',
    configResolved(config) { root = config.root; },
    resolveId(source) { if (source === id) return resolved; },
    async load(source) {
      if (source === resolved) return 'export default ' + JSON.stringify(await inventory());
    },
    configureServer(server) {
      const refresh = path => {
        if (!roots.some(folder => path.startsWith(resolve(root, folder)))) return;
        const module = server.moduleGraph.getModuleById(resolved);
        if (module) server.moduleGraph.invalidateModule(module);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', refresh).on('unlink', refresh);
    },
  };
}
