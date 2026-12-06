// Mesh counts describe the loaded model, not its current visibility or draw range.
export function inspectModel(root) {
  const geometries = new Set();
  const materials = new Set();
  let meshes = 0;
  let vertices = 0;
  let triangles = 0;

  root.traverse(node => {
    if (!node.isMesh) return;
    meshes++;

    const geometry = node.geometry;
    const position = geometry?.getAttribute('position');
    if (geometry && position) {
      if (!geometries.has(geometry)) {
        geometries.add(geometry);
        vertices += position.count;
      }
      const faceCount = Math.floor((geometry.index?.count ?? position.count) / 3);
      triangles += faceCount * (node.isInstancedMesh ? node.count : 1);
    }

    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (material) materials.add(material);
    }
  });

  return { meshes, vertices, triangles, materials: [...materials] };
}

export function createWireframeControl(materials) {
  const originals = new Map(materials
    .filter(material => 'wireframe' in material)
    .map(material => [material, material.wireframe]));

  return {
    supported: originals.size > 0,
    set(enabled) {
      for (const [material, original] of originals) {
        const next = enabled ? true : original;
        if (material.wireframe === next) continue;
        material.wireframe = next;
        material.needsUpdate = true;
      }
    },
    authored(material) {
      return originals.get(material);
    },
  };
}

export function textureImage(texture) {
  const image = texture?.image ?? texture?.source?.data;
  return Array.isArray(image) ? image[0] : image;
}

export function textureDimensions(texture) {
  const image = textureImage(texture);
  const width = image?.naturalWidth || image?.videoWidth || image?.width;
  const height = image?.naturalHeight || image?.videoHeight || image?.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  return { width, height };
}

export function materialColor(material) {
  return material.color?.isColor ? '#' + material.color.getHexString() : null;
}
