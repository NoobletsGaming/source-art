import assert from 'node:assert/strict';
import test from 'node:test';
import { bindImagePointerPan, textureLinksForSlot } from '../src/js/threejs/inspector-interaction-helpers.js';

function pointerEvent(type, pointerId, clientX = 0, clientY = 0) {
  const event = new Event(type);
  Object.defineProperties(event, {
    pointerId: { value: pointerId },
    clientX: { value: clientX },
    clientY: { value: clientY },
  });
  return event;
}

test('material texture hrefs use the slot being rendered before selection callbacks run', () => {
  const callbacks = [];
  let previouslySelectedSlot = 'slot-old';
  const links = textureLinksForSlot({
    id: 'slot-new',
    maps: [
      { label: 'Albedo', path: 'textures/albedo.png' },
      { label: 'Normal', path: 'textures/normal.png' },
      { label: 'Missing', path: '' },
    ],
  }, (path, slotId) => {
    callbacks.push([path, slotId]);
    return `#${path}?slot=${slotId || previouslySelectedSlot}`;
  });

  previouslySelectedSlot = 'slot-new';
  assert.deepEqual(callbacks, [
    ['textures/albedo.png', 'slot-new'],
    ['textures/normal.png', 'slot-new'],
  ]);
  assert.deepEqual(links, [
    { label: 'Albedo', href: '#textures/albedo.png?slot=slot-new' },
    { label: 'Normal', href: '#textures/normal.png?slot=slot-new' },
  ]);
});

test('map pan remains owned by one pointer until its matching end event', () => {
  const image = new EventTarget();
  const captured = [];
  const capturedPointers = new Set();
  const released = [];
  const moves = [];
  let starts = 0;
  image.setPointerCapture = pointerId => {
    captured.push(pointerId);
    capturedPointers.add(pointerId);
  };
  image.hasPointerCapture = pointerId => capturedPointers.has(pointerId);
  image.releasePointerCapture = pointerId => {
    capturedPointers.delete(pointerId);
    released.push(pointerId);
  };

  const cleanup = bindImagePointerPan(image, {
    signal: new AbortController().signal,
    canPan: () => true,
    onStart: () => { starts += 1; },
    onMove: (deltaX, deltaY) => moves.push([deltaX, deltaY]),
  });
  const send = (type, pointerId, x, y) => {
    image.dispatchEvent(pointerEvent(type, pointerId, x, y));
    if (type === 'pointerup' || type === 'pointercancel' || type === 'lostpointercapture') {
      capturedPointers.delete(pointerId);
    }
  };

  send('pointerdown', 1, 10, 20);
  send('pointerdown', 2, 100, 200);
  send('pointermove', 2, 300, 400);
  send('pointerup', 2);
  send('pointercancel', 2);
  send('lostpointercapture', 2);
  send('pointermove', 1, 15, 27);
  send('pointerup', 1);

  send('pointerdown', 2, 0, 0);
  send('pointermove', 2, 4, 3);
  send('pointercancel', 2);

  send('pointerdown', 3, 1, 2);
  send('pointermove', 3, 8, 10);
  send('lostpointercapture', 3);

  send('pointerdown', 4, 0, 0);
  send('pointermove', 4, 5, 6);
  send('pointerup', 4);

  assert.deepEqual(captured, [1, 2, 3, 4]);
  assert.equal(starts, 4);
  assert.deepEqual(moves, [[5, 7], [4, 3], [7, 8], [5, 6]]);

  send('pointerdown', 5, 0, 0);
  cleanup();
  send('pointermove', 5, 10, 10);
  send('pointerdown', 6, 0, 0);
  assert.deepEqual(captured, [1, 2, 3, 4, 5]);
  assert.deepEqual(released, [5]);
  assert.deepEqual(moves, [[5, 7], [4, 3], [7, 8], [5, 6]]);
});
