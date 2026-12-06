export interface ViewerLifecycleScope {
  readonly signal: AbortSignal;
  isActive: () => boolean;
  registerCleanup: (cleanup: () => void) => void;
  dispose: () => void;
}

export function createViewerLifecycleScope(routeSignal: AbortSignal): ViewerLifecycleScope {
  const controller = new AbortController();
  const cleanups: Array<() => void> = [];
  let active = !routeSignal.aborted;

  const dispose = () => {
    if (!active) return;
    active = false;
    routeSignal.removeEventListener('abort', dispose);
    controller.abort();

    let hasError = false;
    let firstError: unknown;
    while (cleanups.length) {
      try {
        cleanups.pop()?.();
      } catch (error) {
        if (!hasError) firstError = error;
        hasError = true;
      }
    }
    if (hasError) console.error('Viewer cleanup failed', firstError);
  };

  if (active) routeSignal.addEventListener('abort', dispose, { once: true });
  else controller.abort();

  return {
    signal: controller.signal,
    isActive: () => active && !routeSignal.aborted,
    registerCleanup: cleanup => {
      if (active) cleanups.push(cleanup);
      else {
        try {
          cleanup();
        } catch (error) {
          console.error('Viewer cleanup failed', error);
        }
      }
    },
    dispose,
  };
}
