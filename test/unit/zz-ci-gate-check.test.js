// Temporary: proves that a failing test fails CI and blocks the merge.
// This branch is closed without merging.
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('deliberately failing test (CI gate verification)', () => {
  assert.equal(1 + 1, 3);
});
