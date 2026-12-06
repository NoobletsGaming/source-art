import type { BrowserFile, BrowserFolder } from '../domain/asset-index';

export interface FixtureRoute {
  folderPath: string;
  selectedFilePath?: string;
}

export const arrangementFiles: BrowserFile[] = [
  {
    path: 'concepts/meadow-studies/flower-arches/bellflower-arch.svg',
    filename: 'bellflower-arch.svg',
    name: 'Bellflower arch',
    type: 'svg',
    id: 'concept.bellflower-arch',
    tags: ['Flora', 'Blue'],
  },
  {
    path: 'concepts/meadow-studies/flower-arches/clover-curve.svg',
    filename: 'clover-curve.svg',
    name: 'Clover curve',
    type: 'svg',
    id: 'concept.clover-curve',
    tags: ['Flora', 'Green'],
  },
  {
    path: 'concepts/meadow-studies/flower-arches/morning-light.svg',
    filename: 'morning-light.svg',
    name: 'Morning light',
    type: 'svg',
    id: 'concept.morning-light',
    tags: ['Light', 'Reference'],
  },
];

export const chimeFile: BrowserFile = {
  path: 'audio/sfx/bellflower-chime.wav',
  filename: 'bellflower-chime.wav',
  name: 'Bellflower chime',
  type: 'wav',
  id: 'audio.fixture-chime',
  tags: ['Magic', 'Playful'],
};

export const fieldRecordingFile: BrowserFile = {
  path: 'audio/sfx/field-recordings/cicada.wav',
  filename: 'cicada.wav',
  name: 'Cicada sample',
  type: 'wav',
  tags: ['Creatures', 'Curious'],
};

export const fieldNotesFile: BrowserFile = {
  path: 'audio/sfx/field-notes.txt',
  filename: 'field-notes.txt',
  name: 'Field notes',
  type: 'txt',
  tags: ['Reference'],
};

export const meadowStudies: BrowserFolder = {
  path: 'concepts/meadow-studies',
  name: 'Meadow studies',
  metadata: {
    icon: 'flower',
    cover_image: 'concepts/meadow-studies/bellflower-study.svg',
  },
  files: [
    {
      path: 'concepts/meadow-studies/bellflower-study.svg',
      filename: 'bellflower-study.svg',
      name: 'Bellflower study',
      type: 'svg',
      id: 'concept.bellflower-study',
      tags: ['Flora', 'Blue'],
    },
    {
      path: 'concepts/meadow-studies/moss-texture.png',
      filename: 'moss-texture.png',
      name: 'Moss texture',
      type: 'png',
      id: 'texture.moss-texture',
      tags: ['Texture', 'Green'],
    },
    {
      path: 'concepts/meadow-studies/woodland-light.svg',
      filename: 'woodland-light.svg',
      name: 'Woodland light',
      type: 'svg',
      id: 'concept.woodland-light',
      tags: ['Light', 'Reference'],
    },
    {
      path: 'concepts/meadow-studies/field-notes.md',
      filename: 'field-notes.md',
      name: 'Field notes',
      type: 'md',
      id: 'notes.field-observations',
      tags: ['Reference', 'Notes'],
    },
  ],
  folders: [
    {
      path: 'concepts/meadow-studies/flower-arches',
      name: 'Flower arches',
      metadata: { icon: 'flower', cover_image: arrangementFiles[0].path },
      files: arrangementFiles,
      folders: [],
    },
  ],
};

export const conceptsFolder: BrowserFolder = {
  path: 'concepts',
  name: 'Concepts',
  metadata: { icon: 'concepts' },
  files: [],
  folders: [meadowStudies],
};

export const soundEffectsFolder: BrowserFolder = {
  path: 'audio/sfx',
  name: 'Sound Effects',
  metadata: { icon: 'audio' },
  files: [chimeFile, fieldNotesFile],
  folders: [
    {
      path: 'audio/sfx/field-recordings',
      name: 'Field recordings',
      metadata: { icon: 'audio' },
      files: [fieldRecordingFile],
      folders: [],
    },
  ],
};

export const audioFolder: BrowserFolder = {
  path: 'audio',
  name: 'Audio',
  metadata: { icon: 'audio' },
  files: [],
  folders: [soundEffectsFolder],
};

export const woodlandFolder: BrowserFolder = {
  path: 'environment/woodland',
  name: 'Woodland',
  metadata: { icon: 'trees', cover_image: 'concepts/meadow-studies/moss-texture.png' },
  files: [],
  folders: [],
};

export const environmentFolder: BrowserFolder = {
  path: 'environment',
  name: 'Environment',
  metadata: { icon: 'environment' },
  files: [],
  folders: [woodlandFolder],
};

export const fieldKitFolder: BrowserFolder = {
  path: 'items/field-kit',
  name: 'Field kit',
  metadata: { icon: 'items' },
  files: [
    {
      path: 'items/field-kit/moss-texture.png',
      filename: 'moss-texture.png',
      name: 'Moss texture',
      type: 'png',
      id: 'texture.field-kit-moss',
      tags: ['Texture', 'Green'],
    },
  ],
  folders: [],
};

export const itemsFolder: BrowserFolder = {
  path: 'items',
  name: 'Items',
  metadata: { icon: 'items' },
  files: [],
  folders: [fieldKitFolder],
};

export const fixtureRoot: BrowserFolder = {
  path: '',
  name: 'Source art',
  files: [],
  folders: [audioFolder, conceptsFolder, environmentFolder, itemsFolder],
};

export const fixtureFolders = new Map<string, BrowserFolder>();
export const fixtureFiles = new Map<string, BrowserFile>();

function indexFixture(folder: BrowserFolder) {
  fixtureFolders.set(folder.path, folder);
  folder.files.forEach(file => fixtureFiles.set(file.path, file));
  folder.folders.forEach(indexFixture);
}

indexFixture(fixtureRoot);

const publicArtwork = new Map<string, string>([
  ['concepts/meadow-studies/bellflower-study.svg', 'phase1/blossom.svg'],
  ['concepts/meadow-studies/moss-texture.png', 'textures/parchment.png'],
  ['concepts/meadow-studies/woodland-light.svg', 'strawberry.svg'],
  ['concepts/meadow-studies/flower-arches/bellflower-arch.svg', 'phase1/blossom.svg'],
  ['concepts/meadow-studies/flower-arches/clover-curve.svg', 'textures/parchment.png'],
  ['concepts/meadow-studies/flower-arches/morning-light.svg', 'branding/strawberry-hollow-wordmark-dark.svg'],
  ['items/field-kit/moss-texture.png', 'textures/parchment.png'],
  [chimeFile.path, 'styleguide/fixture-chime.wav'],
  [fieldRecordingFile.path, 'styleguide/fixture-chime.wav'],
]);

export const defaultFixtureRoute: FixtureRoute = { folderPath: 'concepts/meadow-studies' };

export function fixtureRouteForPath(path: string): FixtureRoute {
  if (fixtureFolders.has(path)) return { folderPath: path };
  if (fixtureFiles.has(path)) {
    const folderPath = path.split('/').slice(0, -1).join('/');
    return { folderPath: fixtureFolders.has(folderPath) ? folderPath : '', selectedFilePath: path };
  }
  return defaultFixtureRoute;
}

export function routeFromHash(hash: string): FixtureRoute | undefined {
  const prefix = '#guide/';
  if (!hash.startsWith(prefix)) return undefined;
  try {
    return fixtureRouteForPath(decodeURIComponent(hash.slice(prefix.length)));
  } catch {
    return defaultFixtureRoute;
  }
}

export function guideHref(path: string) {
  return `#guide/${encodeURIComponent(path)}`;
}

export function fixtureAssetURL(path: string) {
  const publicPath = publicArtwork.get(path) ?? 'format-icons/blender.svg';
  return `${import.meta.env.BASE_URL}${publicPath}`;
}
