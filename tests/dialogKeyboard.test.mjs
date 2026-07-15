import test from 'node:test';
import assert from 'node:assert/strict';
import { isEscapeKey } from '../src/lib/dialogKeyboard.js';

test('recognizes Escape as the dialog close key', () => {
  assert.equal(isEscapeKey({ key: 'Escape' }), true);
  assert.equal(isEscapeKey({ key: 'Enter' }), false);
});
