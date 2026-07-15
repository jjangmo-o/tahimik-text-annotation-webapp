import test from 'node:test';
import assert from 'node:assert/strict';
import { annotatorSubtitle } from '../src/lib/datasetPresentation.js';

test('uses email instead of repeating the generated annotator title', () => {
  assert.equal(
    annotatorSubtitle({ name: 'Annotator 1', email: 'annotator1@tahimik.com' }, 0),
    'annotator1@tahimik.com',
  );
});

test('keeps a distinct account name as the subtitle', () => {
  assert.equal(annotatorSubtitle({ name: 'Maria Santos', email: 'maria@example.com' }, 0), 'Maria Santos');
});
