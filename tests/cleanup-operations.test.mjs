import assert from 'node:assert/strict';
import test from 'node:test';
import { releaseBestEffort } from '../src/js/threejs/cleanup-operations.js';

test('cleanup releases all resources then reports the first failure including falsy errors', t => {
  const releases = [];
  const reports = [];
  const thrown = 0;
  t.mock.method(console, 'error', (...args) => {
    reports.push({ args, releases: [...releases] });
  });

  releaseBestEffort('material inspector', [
    {
      operation: 'dispose preview geometry',
      release() {
        releases.push('geometry');
        throw thrown;
      },
    },
    {
      operation: 'dispose preview material',
      release() {
        releases.push('material');
        throw new Error('later failure');
      },
    },
    {
      operation: 'remove inspector root',
      release() {
        releases.push('root');
      },
    },
  ]);

  assert.deepEqual(releases, ['geometry', 'material', 'root']);
  assert.equal(reports.length, 1);
  assert.match(reports[0].args[0], /dispose preview geometry \(material inspector\)/);
  assert.equal(reports[0].args[1], thrown);
  assert.deepEqual(reports[0].releases, ['geometry', 'material', 'root']);
});
