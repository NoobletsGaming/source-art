import assert from 'node:assert/strict';
import test from 'node:test';
import { createViewerLifecycleScope } from '../src/js/components/viewer/viewer-lifecycle.ts';

test('route abort retires the scope and disposes resources in reverse order once', () => {
  const route = new AbortController();
  const scope = createViewerLifecycleScope(route.signal);
  const disposed = [];

  scope.registerCleanup(() => disposed.push('model'));
  scope.registerCleanup(() => disposed.push('inspector'));
  route.abort();

  assert.equal(scope.isActive(), false);
  assert.equal(scope.signal.aborted, true);
  assert.deepEqual(disposed, ['inspector', 'model']);

  scope.dispose();
  assert.deepEqual(disposed, ['inspector', 'model']);
});

test('late cleanup registrations dispose immediately', () => {
  const scope = createViewerLifecycleScope(new AbortController().signal);
  const disposed = [];

  scope.dispose();
  scope.registerCleanup(() => disposed.push('late preview'));

  assert.deepEqual(disposed, ['late preview']);
});

test('effect replay can create a fresh scope for the same active route', () => {
  const route = new AbortController();
  const firstEffect = createViewerLifecycleScope(route.signal);
  firstEffect.dispose();

  const replayedEffect = createViewerLifecycleScope(route.signal);
  assert.equal(route.signal.aborted, false);
  assert.equal(replayedEffect.isActive(), true);
  assert.equal(replayedEffect.signal.aborted, false);
});

test('aborting one route leaves the next route scope active', () => {
  const oldRoute = new AbortController();
  const nextRoute = new AbortController();
  const oldScope = createViewerLifecycleScope(oldRoute.signal);
  const nextScope = createViewerLifecycleScope(nextRoute.signal);

  oldRoute.abort();

  assert.equal(oldScope.isActive(), false);
  assert.equal(nextScope.isActive(), true);
  assert.equal(nextScope.signal.aborted, false);
});
