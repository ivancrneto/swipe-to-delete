import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  initialState,
  loadUnlistedPage,
  reducer,
} from './photoLibraryReducer.ts';

const assets = (from, to) =>
  Array.from({ length: to - from }, (_, i) => ({ id: `${from + i}` }));
const run = (...actions) => actions.reduce(reducer, initialState);
const queue = id => ({ type: 'QUEUE', id });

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
  const state = run({ type: 'LOAD_START' }, queue('1'), {
    type: 'LOAD_DONE',
    assets: assets(0, 3),
  });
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
  const state = run(
    queue('0'),
    { type: 'LOAD_DONE', assets: assets(1, 3) },
    { type: 'APPEND', assets: assets(0, 5) }
  );
  assert.deepEqual(
    state.photos.map(p => p.id),
    ['1', '2', '3', '4']
  );
});

test('a page full of listed items does not hide the photos after it', async () => {
  const library = assets(0, 70);
  const fetchPage = async after => {
    const start = after === undefined ? 0 : Number(after) + 1;
    const page = library.slice(start, start + 30);
    return {
      assets: page,
      endCursor: page.at(-1)?.id,
      hasNextPage: start + 30 < library.length,
    };
  };
  const listed = assets(0, 30).map(a => a.id);
  const page = await loadUnlistedPage(fetchPage, listed);
  assert.deepEqual(page.assets, library.slice(30, 60));
  assert.equal(page.endCursor, '59');
  assert.equal(page.hasNextPage, true);
});
