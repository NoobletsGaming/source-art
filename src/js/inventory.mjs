// @ts-check
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { resolve, relative, join, dirname, basename, extname, isAbsolute, sep } from 'node:path';
import { load as parseYaml } from 'js-yaml';
import {
  imageExtensions,
  modelExtensions,
  modelTypes,
  textureExtensions,
} from './domain/asset-formats.js';

/** @typedef {import('./inventory-types.ts').AssetFolderEntryMetadata} AssetFolderEntryMetadata */
/** @typedef {import('./inventory-types.ts').AssetFolderMetadata} AssetFolderMetadata */
/** @typedef {import('./inventory-types.ts').AssetFolderMetadataByPath} AssetFolderMetadataByPath */
/** @typedef {import('./inventory-types.ts').AssetInventoryData} AssetInventoryData */
/** @typedef {import('./inventory-types.ts').AssetInventoryRecord} AssetInventoryRecord */
/** @typedef {import('./inventory-types.ts').StructuredAsset} StructuredAsset */
/** @typedef {import('./inventory-types.ts').StructuredAssetVariant} StructuredAssetVariant */

const metadataFields = new Set(['title', 'icon', 'heading_image', 'cover_image', 'entries', 'hidden']);
const entryFields = new Set(['title', 'description', 'tags']);
const icons = new Set([
  'folder', 'trees', 'audio', 'characters', 'concepts', 'environment', 'gear', 'items',
  'flower', 'leaf', 'mountain', 'map', 'square-menu', 'dice-6',
]);
const modelSuffixPattern = new RegExp(`^(.*)_(${[...modelTypes].join('|')})$`, 'i');
/** @type {Array<'heading_image' | 'cover_image'>} */
const artworkFields = ['heading_image', 'cover_image'];

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** @param {unknown} value @returns {value is string} */
function isString(value) {
  return typeof value === 'string';
}

/** @param {unknown} value @returns {value is string[]} */
function isArrayOfNonBlankStrings(value) {
  return Array.isArray(value) && value.every(tag => typeof tag === 'string' && tag.trim());
}

/** @param {unknown} value @returns {Array<[string, unknown]>} */
function entriesOf(value) {
  if (typeof value === 'string' || (typeof value === 'object' && value !== null)) {
    return Object.entries(value);
  }
  return [];
}

/** @param {unknown} error @returns {string} */
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

/** @param {unknown} error @returns {boolean} */
function isMissingPathError(error) {
  return error instanceof Error && 'code' in error
    && (error.code === 'ENOENT' || error.code === 'ENOTDIR');
}

/** @param {string} path @returns {boolean} */
export function isCollectionMetadata(path) {
  return /^metainfo\.ya?ml$/.test(basename(path));
}

/** @param {string} path @returns {boolean} */
export function isFinderMetadata(path) {
  return basename(path) === '.DS_Store';
}

/** @param {string} parent @param {string} child @returns {boolean} */
function isWithin(parent, child) {
  const path = relative(parent, child);
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

/** @param {string} root @returns {Promise<{ paths: string[], directories: string[] }>} */
async function discoverResourceFiles(root) {
  /** @type {string[]} */
  const paths = [];
  /** @type {string[]} */
  const directories = [];
  /** @param {string} dir */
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

/**
 * @param {string} assetName
 * @param {string[]} previewModels
 * @param {Array<{ key: string, path: string }>} modelVariants
 * @returns {StructuredAssetVariant[]}
 */
function groupModelVariants(assetName, previewModels, modelVariants) {
  const variantsAreFormats = modelVariants.every(model => modelTypes.has(model.key.toLowerCase()));
  if (variantsAreFormats) return [{ name: assetName, paths: previewModels }];

  const entriesByKey = new Map(modelVariants.map(model => [model.key, model]));
  /** @type {Map<string, StructuredAssetVariant>} */
  const groups = new Map();
  for (const model of modelVariants) {
    const suffix = model.key.match(modelSuffixPattern);
    const base = suffix && entriesByKey.get(suffix[1]);
    const format = suffix && `.${suffix[2].toLowerCase()}`;
    const baseKey = suffix && base && extname(base.path).toLowerCase() !== format
      && extname(model.path).toLowerCase() === format
      ? suffix[1]
      : model.key;
    const group = groups.get(baseKey);
    if (group) group.paths.push(model.path);
    else groups.set(baseKey, { name: baseKey, paths: [model.path] });
  }
  return [...groups.values()];
}

/**
 * @param {string} root
 * @param {string[]} paths
 * @param {string[]} directories
 * @returns {Promise<{
 *   records: AssetInventoryRecord[],
 *   byPath: Map<string, AssetInventoryRecord>,
 *   children: Map<string, Set<string>>,
 *   structuredAssets: StructuredAsset[],
 * }>}
 */
async function readAssetRecords(root, paths, directories) {
  /** @type {AssetInventoryRecord[]} */
  const records = await Promise.all(paths.filter(path => !isCollectionMetadata(path)).map(async path => ({
    path: relative(root, path).replaceAll('\\', '/'),
    size: (await stat(path)).size,
  })));
  const byPath = new Map(records.map(record => [record.path, record]));

  /** @type {Map<string, Set<string>>} */
  const children = new Map();
  /** @param {string} path */
  const addChild = path => {
    const parent = dirname(path) === '.' ? '' : dirname(path).replaceAll('\\', '/');
    let childNames = children.get(parent);
    if (!childNames) {
      childNames = new Set();
      children.set(parent, childNames);
    }
    childNames.add(path.slice(parent ? parent.length + 1 : 0).split('/')[0]);
  };
  for (const path of records.map(record => record.path)) addChild(path);
  for (const path of directories.map(path => relative(root, path).replaceAll('\\', '/'))) addChild(path);

  /** @type {StructuredAsset[]} */
  const structuredAssets = [];
  for (const path of paths.filter(path => path.endsWith('.asset.json'))) {
    /** @type {unknown} */
    let parsed;
    try {
      parsed = JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
      console.warn('Could not read asset metadata', path, errorMessage(error));
      continue;
    }

    const metadata = isRecord(parsed) ? parsed : undefined;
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
    /** @param {string} value */
    const assetPath = value => relative(root, resolve(dirname(path), value)).replaceAll('\\', '/');
    /** @param {unknown} values @returns {string[]} */
    const filePaths = values => Array.isArray(values)
      ? [...new Set(values.filter(isString).map(assetPath).filter(path => byPath.has(path)))]
      : [];
    const modelEntries = entriesOf(metadata?.models)
      .flatMap(([key, value]) => typeof value === 'string' ? [{ key, path: assetPath(value) }] : [])
      .filter(model => byPath.has(model.path));
    const models = [...new Set(modelEntries.map(model => model.path))];

    /** @type {StructuredAsset | undefined} */
    let structuredAsset;
    const contentsValue = metadata?.contents;
    if (contentsValue && models.length && assetId) {
      const contents = isRecord(contentsValue) ? contentsValue : {};
      const previewModels = models.filter(model => modelExtensions.has(extname(model).toLowerCase()));
      if (previewModels.length) {
        const previewModelSet = new Set(previewModels);
        const modelVariants = modelEntries.filter(model => previewModelSet.has(model.path));
        const groupedModelVariants = groupModelVariants(assetName, previewModels, modelVariants);
        const folder = typeof contents.folder === 'string' ? assetPath(contents.folder) : undefined;
        structuredAsset = {
          id: assetId,
          name: assetName,
          family: typeof metadata.family === 'string' && metadata.family.trim() ? metadata.family.trim() : undefined,
          folder: folder && children.has(folder) ? folder : undefined,
          models: previewModels,
          modelVariants: groupedModelVariants,
          textures: filePaths(contents.textures)
            .filter(texture => textureExtensions.has(extname(texture).toLowerCase())),
          sources: filePaths(contents.sources),
        };
      }
    }

    for (const modelPath of models) {
      const record = byPath.get(modelPath);
      if (!record) continue;
      if (displayName) record.name = displayName;
      else delete record.name;
      if (assetId) record.id = assetId;
      else delete record.id;
    }
    if (structuredAsset) structuredAssets.push(structuredAsset);
  }
  return { records, byPath, children, structuredAssets };
}

/**
 * @param {string} root
 * @param {string[]} paths
 * @param {Map<string, Set<string>>} children
 * @param {Map<string, AssetInventoryRecord>} byPath
 * @returns {Promise<AssetFolderMetadataByPath>}
 */
async function readCollectionMetadata(root, paths, children, byPath) {
  /** @type {AssetFolderMetadataByPath} */
  const folderMetadata = Object.create(null);
  const metadataPaths = new Set(paths.filter(isCollectionMetadata));
  for (const path of metadataPaths) {
    const folder = dirname(path);
    if (basename(path) === 'metainfo.yml' && metadataPaths.has(join(folder, 'metainfo.yaml'))) continue;
    const folderPath = relative(root, folder).replaceAll('\\', '/');
    const folderLabel = folderPath || '.';
    /** @type {unknown} */
    let source;
    try {
      source = parseYaml(await readFile(path, 'utf8'));
    } catch (error) {
      console.warn(`Could not read collection metadata ${folderLabel}: ${errorMessage(error)}`);
      continue;
    }
    if (!isRecord(source)) {
      console.warn(`Ignoring collection metadata ${folderLabel}: expected a YAML mapping`);
      continue;
    }

    /** @type {AssetFolderMetadata} */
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

    for (const field of artworkFields) {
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
        const message = errorMessage(error);
        if (isMissingPathError(error)) {
          console.warn(`Ignoring missing ${field} in collection metadata ${folderLabel}`);
        } else {
          console.warn(`Could not validate ${field} in collection metadata ${folderLabel}: ${message}`);
        }
      }
    }

    const entriesValue = source.entries;
    if (entriesValue !== undefined) {
      if (!isRecord(entriesValue)) {
        console.warn(`Ignoring invalid entries in collection metadata ${folderLabel}`);
      } else {
        /** @type {Record<string, AssetFolderEntryMetadata>} */
        const entries = Object.create(null);
        const childNames = children.get(folderPath) || new Set();
        for (const [name, label] of Object.entries(entriesValue)) {
          if (!childNames.has(name)) {
            console.warn(`Ignoring unknown collection entry ${name} in ${folderLabel}`);
            continue;
          }
          const entry = typeof label === 'string' ? { title: label } : label;
          if (!isRecord(entry)) {
            console.warn(`Ignoring invalid collection entry ${name} in ${folderLabel}`);
            continue;
          }
          /** @type {AssetFolderEntryMetadata} */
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
            if (isArrayOfNonBlankStrings(entry.tags)) {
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

/**
 * @param {Map<string, Set<string>>} children
 * @param {AssetInventoryRecord[]} records
 * @param {AssetFolderMetadataByPath} folderMetadata
 * @param {StructuredAsset[]} structuredAssets
 */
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
    /** @type {Map<string, string[]>} */
    const variants = new Map();
    for (const model of rootModels) {
      const key = basename(model.path, extname(model.path)).toLowerCase();
      const paths = variants.get(key);
      if (paths) paths.push(model.path);
      else variants.set(key, [model.path]);
    }
    const models = rootModels.map(record => record.path);
    structuredAssets.push({
      id: folderPath,
      name,
      folder: folderPath,
      models,
      modelVariants: [...variants.values()].map(paths => ({ name, paths })),
      textures: members.filter(record => textureExtensions.has(extname(record.path).toLowerCase())).map(record => record.path),
      sources: members.filter(record => extname(record.path).toLowerCase() === '.blend').map(record => record.path),
    });
  }
}

export function assetInventory() {
  const id = 'virtual:asset-inventory';
  const resolved = '\0' + id;
  /** @type {string} */
  let root;
  /** @returns {Promise<AssetInventoryData>} */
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
  /** @type {import('vite').Plugin} */
  const plugin = {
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
      /** @param {string} path */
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
  return plugin;
}
