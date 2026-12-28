/** @typedef {{ operation: string, release: () => void }} CleanupOperation */

/**
 * Releases every owned resource and reports only the first failure afterwards.
 *
 * @param {string} context
 * @param {CleanupOperation[]} operations
 */
export function releaseBestEffort(context, operations) {
  let failed = false;
  let firstOperation = '';
  let firstError;

  for (const { operation, release } of operations) {
    try {
      release();
    } catch (error) {
      if (failed) continue;
      failed = true;
      firstOperation = operation;
      firstError = error;
    }
  }

  if (!failed) return;
  try {
    console.error(`Cleanup failed during ${firstOperation} (${context}).`, firstError);
  } catch {
    // Reporting must not interrupt a best-effort cleanup.
  }
}
