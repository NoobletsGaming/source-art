import { useLayoutEffect, useRef } from 'react';
import { createViewerLifecycleScope } from './viewer-lifecycle';
import type { ViewerLifecycleScope } from './viewer-lifecycle';

export interface ViewerLifecycleHostProps {
  routeSignal: AbortSignal;
  mount: (host: HTMLDivElement, scope: ViewerLifecycleScope) => void;
}

export function ViewerLifecycleHost({ routeSignal, mount }: ViewerLifecycleHostProps) {
  const host = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = host.current;
    const scope = createViewerLifecycleScope(routeSignal);
    if (!element || !scope.isActive()) {
      scope.dispose();
      return undefined;
    }

    element.replaceChildren();
    try {
      mount(element, scope);
    } catch (error) {
      scope.dispose();
      element.replaceChildren();
      throw error;
    }
    return () => {
      scope.dispose();
      element.replaceChildren();
    };
  }, [mount, routeSignal]);

  return <div ref={host} className="workspace__viewer-content" />;
}
