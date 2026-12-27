import type * as MediaLibrary from 'expo-media-library';

export const PAGE_SIZE = 30;
const PRELOAD_COUNT = 5;

type Asset = MediaLibrary.Asset;
export type Photo = Asset & { sizeUnknown?: boolean };
type Status = 'idle' | 'loading' | 'ready' | 'done' | 'error';

export type State = {
  status: Status;
  photos: Photo[];
  index: number;
  cursor?: string;
  hasNextPage: boolean;
  loadFailed: boolean;
  stats: { deleted: number; kept: number };
  /** IDs swiped left on iOS, waiting for one confirmed delete. */
  pending: string[];
};

type Action =
  | { type: 'LOAD_START' }
  | { type: 'LOAD_FAILED' }
  | { type: 'ADVANCE'; nextIndex: number }
  | { type: 'APPEND'; assets: Photo[]; cursor?: string; hasNextPage: boolean }
  | { type: 'DELETE' }
  | { type: 'KEEP' }
  | { type: 'QUEUE'; id: string }
  | { type: 'PENDING_DELETED'; ids: string[] }
  | { type: 'PENDING_DISCARDED' };

export const initialState: State = {
  status: 'idle',
  photos: [],
  index: 0,
  hasNextPage: false,
  loadFailed: false,
  stats: { deleted: 0, kept: 0 },
  pending: [],
};

function withStatus(state: State): State {
  let status: Status = 'done';
  if (state.index < state.photos.length) status = 'ready';
  else if (state.loadFailed) status = 'error';
  else if (state.hasNextPage) status = 'loading';
  return { ...state, status };
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'LOAD_START':
      return withStatus({
        ...initialState,
        hasNextPage: true,
        pending: state.pending,
      });
    case 'LOAD_FAILED':
      return withStatus({ ...state, loadFailed: true });
    case 'ADVANCE':
      // Ignore a swipe that finishes after a filter change reset the photos.
      return state.index < state.photos.length &&
        action.nextIndex === state.index + 1
        ? withStatus({ ...state, index: action.nextIndex })
        : state;
    case 'APPEND': {
      // Overlapping page loads can return the same or already listed items.
      const seen = new Set([...state.photos.map(p => p.id), ...state.pending]);
      return withStatus({
        ...state,
        photos: [
          ...state.photos,
          ...action.assets.filter(asset => !seen.has(asset.id)),
        ],
        cursor: action.cursor,
        hasNextPage: action.hasNextPage,
      });
    }
    case 'DELETE':
      return {
        ...state,
        // Instant delete is Android only, where the cursor is a row offset. The
        // rows after a deleted one move up, so the next page starts earlier.
        cursor: state.cursor && `${Math.max(Number(state.cursor) - 1, 0)}`,
        stats: { ...state.stats, deleted: state.stats.deleted + 1 },
      };
    case 'KEEP':
      return {
        ...state,
        stats: { ...state.stats, kept: state.stats.kept + 1 },
      };
    case 'QUEUE':
      return state.pending.includes(action.id)
        ? state
        : { ...state, pending: [...state.pending, action.id] };
    case 'PENDING_DELETED':
      return {
        ...state,
        pending: state.pending.filter(id => !action.ids.includes(id)),
        stats: {
          ...state.stats,
          deleted: state.stats.deleted + action.ids.length,
        },
      };
    case 'PENDING_DISCARDED':
      return { ...state, pending: [] };
  }
}

/** True when the next page should load, before the user runs out of photos. */
export function needsMore(state: State): boolean {
  return (
    state.status !== 'idle' &&
    state.hasNextPage &&
    !state.loadFailed &&
    state.photos.length - state.index <= PRELOAD_COUNT
  );
}

/** Keeps items of at least `min` bytes, and marks those with no known size. */
export async function filterBySize(
  assets: Asset[],
  min: number,
  getSize: (asset: Asset) => Promise<number | undefined>
): Promise<Photo[]> {
  if (min <= 0) return assets;
  const sizes = await Promise.all(
    assets.map(asset => getSize(asset).catch(() => undefined))
  );
  return assets.flatMap((asset, i) => {
    const size = sizes[i];
    if (!size) return [{ ...asset, sizeUnknown: true }];
    return size >= min ? [asset] : [];
  });
}
