const wardrobePathAliases = new Map(Object.entries({
  'jade/bottoms': 'bottoms/lilac-skirt',
  'shaun/bottoms': 'bottoms/sage-shorts',
  'jade/eyewear': 'eyewear/round-glasses',
  'jade/face': 'face/hazel-eyes',
  'shaun/face': 'face/brown-eyes',
  'jade/hair': 'hair/auburn-waves',
  'shaun/hair': 'hair/chestnut-curls',
  'jade/shoes': 'shoes/rose-boots',
  'shaun/shoes': 'shoes/cream-sneakers',
  'jade/top': 'top/lilac-corset',
  'shaun/top': 'top/blue-camp-shirt',
}));

export function resolveWardrobePath(path) {
  const prefix = 'characters/wardrobe/';
  if (!path?.startsWith(prefix)) return path;
  const rest = path.slice(prefix.length);
  for (const [oldPath, newPath] of wardrobePathAliases) {
    if (rest === oldPath || rest.startsWith(`${oldPath}/`)) {
      return prefix + newPath + rest.slice(oldPath.length);
    }
  }
  return rest === 'jade' || rest === 'shaun' ? 'characters/wardrobe' : path;
}

