/**
 * Creates the one-shot load failure handler for a cached recipe texture request.
 *
 * @param {string} texturePath
 * @param {string} modelPath
 * @param {AbortSignal} [signal]
 * @returns {(error: unknown) => void}
 */
export function createRecipeTextureErrorHandler(texturePath, modelPath, signal) {
  let reported = false;
  return error => {
    if (reported || signal?.aborted) return;
    reported = true;
    try {
      console.error(
        `Woodland recipe texture load failed for "${texturePath}" in model "${modelPath}".`,
        error,
      );
    } catch {
      // Texture failure reporting must not interrupt rendering or cleanup.
    }
  };
}
