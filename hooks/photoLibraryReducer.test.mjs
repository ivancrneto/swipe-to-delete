import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  filterBySize,
  initialState,
  needsMore,
  reducer,
} from './photoLibraryReducer.ts';

const assets = (from, to) =>
  Array.from({ length: to - from }, (_, i) => ({ id: `${from + i}` }));
const run = (...actions) => actions.reduce(reducer, initialState);
const queue = id => ({ type: 'QUEUE', id });
const append = (page, cursor, hasNextPage = false) => ({
  type: 'APPEND',
  assets: page,
  cursor,
  hasNextPage,
});

test('the list survives a filter change and is not counted as deleted', () => {
  const state = run(queue('1'), queue('2'), queue('1'), { type: 'LOAD_START' });
  assert.deepEqual(state.pending, ['1', '2']);
  assert.equal(state.stats.deleted, 0);
});

test('items count as deleted only once confirmed', () => {
  const state = run(queue('1'), queue('2'), {
    type: 'PENDING_DELETED',
    ids: ['1', '2'],
  });
  assert.deepEqual(state.pending, []);
  assert.equal(state.stats.deleted, 2);
});

test('an item listed during a reload does not reappear', () => {
  const state = run({ type: 'LOAD_START' }, queue('1'), append(assets(0, 3)));
  assert.deepEqual(
    state.photos.map(p => p.id),
    ['0', '2']
  );
});

test('discarding clears the list without counting', () => {
  const state = run(queue('1'), { type: 'PENDING_DISCARDED' });
  assert.deepEqual(state.pending, []);
  assert.equal(state.stats.deleted, 0);
});

test('appended pages skip listed and duplicate items', () => {
  const state = run(queue('0'), append(assets(1, 3)), append(assets(0, 5)));
  assert.deepEqual(
    state.photos.map(p => p.id),
    ['1', '2', '3', '4']
  );
});

test('pages without matches keep loading until the library ends', () => {
  let state = run({ type: 'LOAD_START' }, append([], '30', true));
  assert.equal(state.status, 'loading');
  assert.equal(needsMore(state), true);
  state = reducer(state, append(assets(30, 31), '60', true));
  assert.equal(state.status, 'ready');
  assert.equal(needsMore(state), true);
  state = reducer(state, { type: 'ADVANCE', id: '30' });
  assert.equal(state.status, 'loading');
  state = reducer(state, append([], '61', false));
  assert.equal(state.status, 'done');
  assert.equal(needsMore(state), false);
});

test('a page full of listed items does not end the session', () => {
  const state = run(
    queue('0'),
    { type: 'LOAD_START' },
    append(assets(0, 1), '1', true)
  );
  assert.equal(state.status, 'loading');
});

test('a failed load is not reported as done and can be retried', () => {
  const failed = run({ type: 'LOAD_START' }, { type: 'LOAD_FAILED' });
  assert.equal(failed.status, 'error');
  assert.equal(needsMore(failed), false);
  assert.equal(needsMore(reducer(failed, { type: 'LOAD_START' })), true);
});

test('instant delete moves the row cursor back so no photo is skipped', () => {
  let library = assets(0, 70);
  let state = run({ type: 'LOAD_START' });
  const seen = [];
  while (state.status !== 'done') {
    if (needsMore(state)) {
      const start = Number(state.cursor ?? 0);
      const end = Math.min(start + 30, library.length);
      const page = library.slice(start, end);
      state = reducer(state, append(page, `${end}`, end < library.length));
      continue;
    }
    const { id } = state.photos[state.index];
    seen.push(id);
    library = library.filter(asset => asset.id !== id);
    state = reducer(state, { type: 'DELETE' });
    state = reducer(state, { type: 'ADVANCE', id });
  }
  assert.deepEqual(
    seen,
    assets(0, 70).map(a => a.id)
  );
});

test('a swipe that ends after a reload advances only past its own photo', () => {
  const loaded = append(assets(0, 3));
  const swiped = { type: 'ADVANCE', id: '1' };
  assert.equal(run(loaded, swiped).index, 0);
  assert.equal(run(append(assets(1, 3)), swiped).index, 1);
  assert.equal(run({ type: 'LOAD_START' }, swiped).index, 0);
});

test('the size filter drops small items and marks unknown sizes', async () => {
  const sizes = { 0: 10, 1: 99, 2: 100 };
  const getSize = async ({ id }) => {
    if (id === '4') throw new Error('unreadable');
    return sizes[id];
  };
  assert.deepEqual(await filterBySize(assets(0, 5), 100, getSize), [
    { id: '2' },
    { id: '3', sizeUnknown: true },
    { id: '4', sizeUnknown: true },
  ]);
  assert.deepEqual(await filterBySize(assets(0, 2), 0, getSize), assets(0, 2));
});
