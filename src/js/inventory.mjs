import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { resolve, relative, join, dirname, basename, extname, isAbsolute, sep } from 'node:path';
import { load as parseYaml } from 'js-yaml';

const metadataFields = new Set(['title', 'icon', 'heading_image', 'cover_image', 'entries', 'hidden']);
const entryFields = new Set(['title', 'description', 'tags']);
const icons = new Set([
  'folder', 'trees', 'audio', 'characters', 'concepts', 'environment', 'gear', 'items',
  'flower', 'leaf', 'mountain', 'map', 'square-menu', 'dice-6',
]);
const imageExtensions = new Set(['.avif', '.gif', '.jpeg', '.jpg', '.png', '.svg', '.webp']);
const modelExtensions = new Set(['.fbx', '.glb', '.gltf', '.obj']);

export function isCollectionMetadata(path) {
  return /^metainfo\.ya?ml$/.test(basename(path));
}

export function isFinderMetadata(path) {
  return basename(path) === '.DS_Store';
}

function isWithin(parent, child) {
  const path = relative(parent, child);
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

async function discoverResourceFiles(root) {
  const paths = [];
  const directories = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (isFinderMetadata(path)) continue;
      if (entry.isDirectory()) {
        directories.push(path);
        await walk(path);
      } else if (entry.isFile()) paths.push(path);
    }
  }
  await walk(root);
  return { paths, directories };
}

function groupModelVariants(assetName, previewModels, modelVariants) {
  const formatKeys = new Set(modelExtensions);
  const variantsAreFormats = modelVariants.every(model => formatKeys.has(`.${model.key.toLowerCase()}`));
  if (variantsAreFormats) return [{ name: assetName, paths: previewModels }];

  const entriesByKey = new Map(modelVariants.map(model => [model.key, model]));
  const groups = new Map();
  for (const model of modelVariants) {
    const suffix = model.key.match(/^(.*)_(glb|gltf|fbx|obj)$/i);
    const base = suffix && entriesByKey.get(suffix[1]);
    const format = suffix && `.${suffix[2].toLowerCase()}`;
    const baseKey = suffix && base && extname(base.path).toLowerCase() !== format
      && extname(model.path).toLowerCase() === format
      ? suffix[1]
      : model.key;
    if (!groups.has(baseKey)) groups.set(baseKey, { name: baseKey, paths: [] });
    groups.get(baseKey).paths.push(model.path);
  }
  return [...groups.values()];
}

async function readAssetRecords(root, paths, directories) {
  const records = await Promise.all(paths.filter(path => !isCollectionMetadata(path)).map(async path => ({
    path: relative(root, path).replaceAll('\\', '/'),
    size: (await stat(path)).size,
  })));
  const byPath = new Map(records.map(record => [record.path, record]));

  const children = new Map();
  const addChild = path => {
    const parent = dirname(path) === '.' ? '' : dirname(path).replaceAll('\\', '/');
    if (!children.has(parent)) children.set(parent, new Set());
    children.get(parent).add(path.slice(parent ? parent.length + 1 : 0).split('/')[0]);
  };
  for (const path of records.map(record => record.path)) addChild(path);
  for (const path of directories.map(path => relative(root, path).replaceAll('\\', '/'))) addChild(path);

  const structuredAssets = [];
  for (const path of paths.filter(path => path.endsWith('.asset.json'))) {
    try {
      const metadata = JSON.parse(await readFile(path, 'utf8'));
      const assetId = typeof metadata?.id === 'string' && metadata.id.trim() ? metadata.id : undefined;
      const displayName = typeof metadata?.display_name === 'string' && metadata.display_name.trim()
        ? metadata.display_name
        : undefined;
      const assetName = displayName || basename(path, '.asset.json')
        || relative(root, path).replaceAll('\\', '/');
      if (metadata?.id !== undefined && !assetId) console.warn(`Ignoring invalid id in asset metadata ${path}`);
      if (metadata?.display_name !== undefined && !displayName) {
        console.warn(`Ignoring invalid display_name in asset metadata ${path}`);
      }
      const assetPath = value => relative(root, resolve(dirname(path), value)).replaceAll('\\', '/');
      const filePaths = values => Array.isArray(values)
        ? [...new Set(values.filter(value => typeof value === 'string').map(assetPath).filter(path => byPath.has(path)))]
        : [];
      const modelEntries = Object.entries(metadata?.models || {})
        .filter(([, value]) => typeof value === 'string')
        .map(([key, value]) => ({ key, path: assetPath(value) }))
        .filter(model => byPath.has(model.path));
      const models = [...new Set(modelEntries.map(model => model.path))];
      for (const modelPath of models) {
        const record = byPath.get(modelPath);
        if (displayName) record.name = displayName;
        else delete record.name;
        if (assetId) record.id = assetId;
        else delete record.id;
      }
      if (metadata?.contents && models.length && assetId) {
        const previewModels = models.filter(model => modelExtensions.has(extname(model).toLowerCase()));
        if (!previewModels.length) continue;
        const previewModelSet = new Set(previewModels);
        const modelVariants = modelEntries.filter(model => previewModelSet.has(model.path));
        const groupedModelVariants = groupModelVariants(assetName, previewModels, modelVariants);
        const folder = typeof metadata.contents.folder === 'string' ? assetPath(metadata.contents.folder) : undefined;
        structuredAssets.push({
          id: assetId,
          name: assetName,
          family: typeof metadata.family === 'string' && metadata.family.trim() ? metadata.family.trim() : undefined,
          folder: folder && children.has(folder) ? folder : undefined,
          models: previewModels,
          modelVariants: groupedModelVariants,
          textures: filePaths(metadata.contents.textures)
            .filter(texture => imageExtensions.has(extname(texture).toLowerCase())),
          sources: filePaths(metadata.contents.sources),
        });
      }
    } catch (error) {
      console.warn('Could not read asset metadata', path, error.message);
    }
  }
  return { records, byPath, children, structuredAssets };
}

async function readCollectionMetadata(root, paths, children, byPath) {
  const folderMetadata = Object.create(null);
  const metadataPaths = new Set(paths.filter(isCollectionMetadata));
  for (const path of metadataPaths) {
    const folder = dirname(path);
    if (basename(path) === 'metainfo.yml' && metadataPaths.has(join(folder, 'metainfo.yaml'))) continue;
    const folderPath = relative(root, folder).replaceAll('\\', '/');
    const folderLabel = folderPath || '.';
    let source;
    try {
      source = parseYaml(await readFile(path, 'utf8'));
    } catch (error) {
      console.warn(`Could not read collection metadata ${folderLabel}: ${error.message}`);
      continue;
    }
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      console.warn(`Ignoring collection metadata ${folderLabel}: expected a YAML mapping`);
      continue;
    }

    const metadata = {};
    for (const key of Object.keys(source)) {
      if (!metadataFields.has(key)) console.warn(`Ignoring unknown collection metadata field ${key} in ${folderLabel}`);
    }
    if (source.title !== undefined) {
      if (typeof source.title === 'string' && source.title.trim()) metadata.title = source.title.trim();
      else console.warn(`Ignoring invalid title in collection metadata ${folderLabel}`);
    }
    if (source.icon !== undefined) {
      if (typeof source.icon === 'string' && icons.has(source.icon)) metadata.icon = source.icon;
      else console.warn(`Ignoring invalid icon in collection metadata ${folderLabel}`);
    }
    if (source.hidden !== undefined) {
      if (typeof source.hidden === 'boolean') metadata.hidden = source.hidden;
      else console.warn(`Ignoring invalid hidden value in collection metadata ${folderLabel}`);
    }

    for (const field of ['heading_image', 'cover_image']) {
      const value = source[field];
      if (value === undefined) continue;
      if (typeof value !== 'string' || !value.trim() || value.includes('\\') || isAbsolute(value)) {
        console.warn(`Ignoring invalid ${field} in collection metadata ${folderLabel}`);
        continue;
      }
      const image = resolve(folder, value);
      if (!isWithin(folder, image) || !imageExtensions.has(extname(image).toLowerCase())) {
        console.warn(`Ignoring invalid ${field} path in collection metadata ${folderLabel}`);
        continue;
      }
      try {
        const [imageStat, realFolder, realImage] = await Promise.all([stat(image), realpath(folder), realpath(image)]);
        if (!imageStat.isFile() || !isWithin(realFolder, realImage)) {
          console.warn(`Ignoring out-of-collection ${field} in collection metadata ${folderLabel}`);
          continue;
        }
        const imagePath = relative(root, image).replaceAll('\\', '/');
        if (!byPath.has(imagePath)) {
          console.warn(`Ignoring missing ${field} in collection metadata ${folderLabel}`);
          continue;
        }
        metadata[field] = imagePath;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
          console.warn(`Ignoring missing ${field} in collection metadata ${folderLabel}`);
        } else {
          console.warn(`Could not validate ${field} in collection metadata ${folderLabel}: ${message}`);
        }
      }
    }

    if (source.entries !== undefined) {
      if (!source.entries || typeof source.entries !== 'object' || Array.isArray(source.entries)) {
        console.warn(`Ignoring invalid entries in collection metadata ${folderLabel}`);
      } else {
        const entries = Object.create(null);
        const childNames = children.get(folderPath) || new Set();
        for (const [name, label] of Object.entries(source.entries)) {
          if (!childNames.has(name)) {
            console.warn(`Ignoring unknown collection entry ${name} in ${folderLabel}`);
            continue;
          }
          const entry = typeof label === 'string' ? { title: label } : label;
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            console.warn(`Ignoring invalid collection entry ${name} in ${folderLabel}`);
            continue;
          }
          const entryMetadata = {};
          for (const key of Object.keys(entry)) {
            if (!entryFields.has(key)) console.warn(`Ignoring unknown metadata field ${key} for ${name} in ${folderLabel}`);
          }
          if (entry.title !== undefined) {
            if (typeof entry.title === 'string' && entry.title.trim()) entryMetadata.title = entry.title.trim();
            else console.warn(`Ignoring invalid title for ${name} in collection metadata ${folderLabel}`);
          }
          if (entry.description !== undefined) {
            if (typeof entry.description === 'string' && entry.description.trim()) {
              entryMetadata.description = entry.description.trim();
            } else console.warn(`Ignoring invalid description for ${name} in collection metadata ${folderLabel}`);
          }
          if (entry.tags !== undefined) {
            if (Array.isArray(entry.tags) && entry.tags.every(tag => typeof tag === 'string' && tag.trim())) {
              entryMetadata.tags = entry.tags.map(tag => tag.trim());
            } else console.warn(`Ignoring invalid tags for ${name} in collection metadata ${folderLabel}`);
          }
          if (Object.keys(entryMetadata).length) entries[name] = entryMetadata;
        }
        if (Object.keys(entries).length) metadata.entries = entries;
      }
    }
    folderMetadata[folderPath] = metadata;
  }
  return folderMetadata;
}

function addCharacterFallbackAssets(children, records, folderMetadata, structuredAssets) {
  // A character's top-level FBX makes its folder an inspectable entity.
  // Animation and input folders remain collections even when they contain FBX files.
  for (const folder of children.get('characters') || []) {
    const folderPath = `characters/${folder}`;
    const members = records.filter(record => record.path.startsWith(`${folderPath}/`));
    const rootModels = members.filter(record => dirname(record.path) === folderPath
      && modelExtensions.has(extname(record.path).toLowerCase()));
    if (!rootModels.some(record => extname(record.path).toLowerCase() === '.fbx')
      || structuredAssets.some(asset => asset.folder === folderPath)) continue;
    const name = folderMetadata[folderPath]?.title || folderMetadata.characters?.entries?.[folder]?.title || folder;
    const variants = new Map();
    for (const model of rootModels) {
      const key = basename(model.path, extname(model.path)).toLowerCase();
      if (!variants.has(key)) variants.set(key, []);
      variants.get(key).push(model.path);
    }
    const models = rootModels.map(record => record.path);
    structuredAssets.push({
      id: folderPath,
      name,
      folder: folderPath,
      models,
      modelVariants: [...variants.values()].map(paths => ({ name, paths })),
      textures: members.filter(record => imageExtensions.has(extname(record.path).toLowerCase())).map(record => record.path),
      sources: members.filter(record => extname(record.path).toLowerCase() === '.blend').map(record => record.path),
    });
  }
}

export function assetInventory() {
  const id = 'virtual:asset-inventory';
  const resolved = '\0' + id;
  let root;
  async function inventory() {
    const { paths, directories } = await discoverResourceFiles(root);
    const assetData = await readAssetRecords(root, paths, directories);
    const folderMetadata = await readCollectionMetadata(root, paths, assetData.children, assetData.byPath);
    addCharacterFallbackAssets(assetData.children, assetData.records, folderMetadata, assetData.structuredAssets);
    return {
      records: assetData.records,
      folderMetadata,
      structuredAssets: assetData.structuredAssets,
    };
  }
  return {
    name: 'asset-inventory',
    configResolved(config) { root = resolve(config.root, 'resources'); },
    resolveId(source) { if (source === id) return resolved; },
    async load(source) {
      if (source === resolved) {
        const data = await inventory();
        return `export const folderMetadata = ${JSON.stringify(data.folderMetadata)};
export const structuredAssets = ${JSON.stringify(data.structuredAssets)};
export default ${JSON.stringify(data.records)};`;
      }
    },
    configureServer(server) {
      const refresh = path => {
        if (relative(root, path).split(/[\\/]/)[0] === '..') return;
        const module = server.moduleGraph.getModuleById(resolved);
        if (module) server.moduleGraph.invalidateModule(module);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', refresh).on('unlink', refresh).on('change', path => {
        if (isCollectionMetadata(path) || path.endsWith('.asset.json')) refresh(path);
      });
    },
  };
}
