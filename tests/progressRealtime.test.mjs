import test from 'node:test';
import assert from 'node:assert/strict';
import { subscribeToProgressChanges } from '../src/lib/progressRealtime.js';

test('subscribes to progress tables, debounces reloads, and removes the channel', async () => {
  const handlers = [];
  let reloads = 0;
  let removed = null;
  const channel = {
    on(_type, config, handler) {
      handlers.push({ table: config.table, handler });
      return this;
    },
    subscribe() {
      return this;
    },
  };
  const client = {
    channel() {
      return channel;
    },
    removeChannel(value) {
      removed = value;
    },
  };

  const cleanup = subscribeToProgressChanges(
    client,
    () => {
      reloads += 1;
    },
    { delayMs: 5 },
  );

  assert.deepEqual(handlers.map((entry) => entry.table), [
    'normalizations',
    'labelings',
    'assignments',
    'sentences',
    'users',
  ]);
  handlers[0].handler({});
  handlers[1].handler({});
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(reloads, 1);

  cleanup();
  assert.equal(removed, channel);
});

test('cleanup cancels a pending reload', async () => {
  let reloads = 0;
  let handler;
  const channel = {
    on(_type, _config, callback) {
      handler = callback;
      return this;
    },
    subscribe() {
      return this;
    },
  };
  const client = {
    channel: () => channel,
    removeChannel() {},
  };

  const cleanup = subscribeToProgressChanges(client, () => { reloads += 1; }, { delayMs: 5 });
  handler({});
  cleanup();
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(reloads, 0);
});
