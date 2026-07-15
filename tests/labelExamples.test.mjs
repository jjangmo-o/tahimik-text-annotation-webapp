import test from 'node:test';
import assert from 'node:assert/strict';
import { getLabelExamples } from '../src/data/labelExamples.js';
import { labelDictionary } from '../src/data/rules.js';

test('every reliability label has at least one example', () => {
  for (const label of labelDictionary) {
    const examples = getLabelExamples(label.id);
    assert.ok(examples.length > 0, `${label.id} should have at least one example`);
  }
});

test('each example has a non-empty before and after', () => {
  for (const label of labelDictionary) {
    for (const example of getLabelExamples(label.id)) {
      assert.ok(example.before, `${label.id}/${example.ruleId} missing before text`);
      assert.ok(example.after, `${label.id}/${example.ruleId} missing after text`);
    }
  }
});

test('an unknown label id returns no examples rather than throwing', () => {
  assert.deepEqual(getLabelExamples('NOT_A_REAL_LABEL'), []);
});
