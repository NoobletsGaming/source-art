import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createViewerLifecycleScope } from '../src/js/components/viewer/viewer-lifecycle.ts';

test('route abort retires the scope and disposes resources in reverse order once', () => {
  const route = new AbortController();
  const scope = createViewerLifecycleScope(route.signal);
  const disposed: string[] = [];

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
  const disposed: string[] = [];

  scope.dispose();
  scope.registerCleanup(() => disposed.push('late preview'));

  assert.deepEqual(disposed, ['late preview']);
});

test('late cleanup exceptions are logged and do not escape registration', (t: TestContext) => {
  const scope = createViewerLifecycleScope(new AbortController().signal);
  const disposed: string[] = [];
  const logged: unknown[][] = [];
  t.mock.method(console, 'error', (...args: unknown[]) => { logged.push(args); });

  scope.dispose();
  assert.doesNotThrow(() => scope.registerCleanup(() => {
    disposed.push('late failure');
    throw new Error('late cleanup failed');
  }));
  scope.registerCleanup(() => disposed.push('later cleanup'));

  assert.deepEqual(disposed, ['late failure', 'later cleanup']);
  assert.equal(logged.length, 1);
  assert.equal(logged[0][0], 'Viewer cleanup failed');
  const cleanupError = logged[0]?.[1];
  assert.ok(cleanupError instanceof Error);
  assert.equal(cleanupError.message, 'late cleanup failed');
});

test('cleanup exceptions are logged and do not stop reverse-order disposal', (t: TestContext) => {
  const scope = createViewerLifecycleScope(new AbortController().signal);
  const disposed: string[] = [];
  const logged: unknown[][] = [];
  t.mock.method(console, 'error', (...args: unknown[]) => { logged.push(args); });

  scope.registerCleanup(() => disposed.push('oldest'));
  scope.registerCleanup(() => {
    disposed.push('throws');
    throw new Error('cleanup failed');
  });
  scope.registerCleanup(() => disposed.push('newest'));
  scope.dispose();

  assert.deepEqual(disposed, ['newest', 'throws', 'oldest']);
  assert.equal(logged.length, 1);
  assert.equal(logged[0][0], 'Viewer cleanup failed');
  const cleanupError = logged[0]?.[1];
  assert.ok(cleanupError instanceof Error);
  assert.equal(cleanupError.message, 'cleanup failed');
});

test('falsy cleanup exceptions are logged', (t: TestContext) => {
  const logged: unknown[][] = [];
  t.mock.method(console, 'error', (...args: unknown[]) => { logged.push(args); });

  for (const thrown of [undefined, null, false, 0, '']) {
    const scope = createViewerLifecycleScope(new AbortController().signal);
    scope.registerCleanup(() => {
      throw thrown;
    });
    scope.dispose();
  }

  assert.deepEqual(logged, [
    ['Viewer cleanup failed', undefined],
    ['Viewer cleanup failed', null],
    ['Viewer cleanup failed', false],
    ['Viewer cleanup failed', 0],
    ['Viewer cleanup failed', ''],
  ]);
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
