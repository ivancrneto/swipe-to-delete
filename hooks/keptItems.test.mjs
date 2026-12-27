import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createKeptItems } from './keptItems.ts';

const memoryStore = (text = '') => ({
  text,
  read() {
    return this.text;
  },
  append(added) {
    this.text += added;
  },
  clear() {
    this.text = '';
  },
});
const failing = () => {
  throw new Error('unreadable');
};

test('kept items survive a restart', () => {
  const store = memoryStore();
  const kept = createKeptItems(store);
  kept.add('a/L0/001');
  kept.add('b');
  kept.add('b');
  const reopened = createKeptItems(store);
  assert.equal(reopened.has('a/L0/001'), true);
  assert.equal(reopened.has('c'), false);
  assert.equal(reopened.count(), 2);
});

test('clearing forgets every item, also after a restart', () => {
  const store = memoryStore('\na\nb');
  const kept = createKeptItems(store);
  kept.clear();
  assert.equal(kept.count(), 0);
  assert.equal(createKeptItems(store).count(), 0);
});

test('a failed clear keeps the items and reports the error', () => {
  const kept = createKeptItems({ ...memoryStore('\na'), clear: failing });
  assert.throws(() => kept.clear());
  assert.equal(kept.has('a'), true);
});

test('unreadable or unwritable data never stops the app', t => {
  t.mock.method(console, 'warn', () => {});
  const kept = createKeptItems({ read: failing, append: failing });
  assert.equal(kept.count(), 0);
  kept.add('a');
  assert.equal(kept.has('a'), true);
});

test('a cut-off last line does not spoil the next item', () => {
  const store = memoryStore('\na\nb-cut-o');
  createKeptItems(store).add('c');
  const kept = createKeptItems(store);
  assert.equal(kept.has('a'), true);
  assert.equal(kept.has('c'), true);
});
