export function textureLinksForSlot(slot, textureHref) {
  if (typeof textureHref !== 'function') return [];
  return (slot?.maps || [])
    .filter(map => map.path)
    .map(map => ({ label: map.label, href: textureHref(map.path, slot.id) }))
    .filter(link => typeof link.href === 'string' && link.href);
}

export function bindImagePointerPan(image, { canPan, onStart, onMove, signal }) {
  let activePointerId;
  let pointerController;

  const start = event => {
    if (activePointerId !== undefined || !canPan()) return;
    const pointerId = event.pointerId;
    const controller = new AbortController();
    try {
      image.setPointerCapture(pointerId);
    } catch {
      controller.abort();
      return;
    }
    activePointerId = pointerId;
    pointerController = controller;
    onStart?.();
    const move = next => {
      if (next.pointerId !== pointerId) return;
      onMove(next.clientX - event.clientX, next.clientY - event.clientY);
    };
    const end = next => {
      if (next.pointerId !== pointerId) return;
      activePointerId = undefined;
      if (pointerController === controller) pointerController = undefined;
      controller.abort();
    };
    image.addEventListener('pointermove', move, { signal: controller.signal });
    image.addEventListener('pointerup', end, { signal: controller.signal });
    image.addEventListener('pointercancel', end, { signal: controller.signal });
    image.addEventListener('lostpointercapture', end, { signal: controller.signal });
  };

  image.addEventListener('pointerdown', start, { signal });
  return () => {
    const pointerId = activePointerId;
    image.removeEventListener('pointerdown', start);
    pointerController?.abort();
    pointerController = undefined;
    activePointerId = undefined;
    if (pointerId !== undefined && image.hasPointerCapture?.(pointerId)) {
      image.releasePointerCapture(pointerId);
    }
  };
}
