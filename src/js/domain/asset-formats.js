export const modelTypes = new Set(['glb', 'gltf', 'fbx', 'obj']);
export const textureTypes = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif']);
export const imageTypes = new Set([...textureTypes, 'svg']);

const extensionSet = types => new Set([...types].map(type => `.${type}`));

export const imageExtensions = extensionSet(imageTypes);
export const modelExtensions = extensionSet(modelTypes);
export const textureExtensions = extensionSet(textureTypes);
