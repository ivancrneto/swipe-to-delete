import type * as MediaLibrary from 'expo-media-library';

export const PAGE_SIZE = 30;

type Asset = MediaLibrary.Asset;
type Status = 'idle' | 'loading' | 'ready' | 'done';

export type State = {
  status: Status;
  photos: Asset[];
  index: number;
  stats: { deleted: number; kept: number };
  /** IDs swiped left on iOS, waiting for one confirmed delete. */
  pending: string[];
};

type Action =
  | { type: 'LOAD_START' }
  | { type: 'LOAD_DONE'; assets: Asset[] }
  | { type: 'ADVANCE'; nextIndex: number; hasMore: boolean }
  | { type: 'APPEND'; assets: Asset[] }
  | { type: 'DELETE' }
  | { type: 'KEEP' }
  | { type: 'QUEUE'; id: string }
  | { type: 'PENDING_DELETED'; ids: string[] }
  | { type: 'PENDING_DISCARDED' };

export const initialState: State = {
  status: 'idle',
  photos: [],
  index: 0,
  stats: { deleted: 0, kept: 0 },
  pending: [],
};

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'LOAD_START':
      return { ...initialState, status: 'loading', pending: state.pending };
    case 'LOAD_DONE': {
      // A swipe that finishes during the load can list an item in this page.
      const photos = action.assets.filter(a => !state.pending.includes(a.id));
      return {
        ...state,
        photos,
        status: photos.length > 0 ? 'ready' : 'done',
      };
    }
    case 'ADVANCE':
      return {
        ...state,
        index: action.nextIndex,
        status: action.hasMore ? state.status : 'done',
      };
    case 'APPEND': {
      // Overlapping page loads can return the same or already listed items.
      const seen = new Set([...state.photos.map(p => p.id), ...state.pending]);
      return {
        ...state,
        photos: [
          ...state.photos,
          ...action.assets.filter(asset => !seen.has(asset.id)),
        ],
      };
    }
    case 'DELETE':
      return {
        ...state,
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

type Page = Pick<
  MediaLibrary.PagedInfo<Asset>,
  'assets' | 'endCursor' | 'hasNextPage'
>;

/**
 * Loads a page without the listed items. Keeps fetching until the page is full,
 * so a run of listed items can't end the session while more photos remain.
 */
export async function loadUnlistedPage(
  fetchPage: (after?: string) => Promise<Page>,
  listed: string[],
  after?: string
): Promise<Page> {
  const listedIds = new Set(listed);
  const assets: Asset[] = [];
  let page: Page;
  do {
    page = await fetchPage(after);
    assets.push(...page.assets.filter(asset => !listedIds.has(asset.id)));
    after = page.endCursor;
  } while (assets.length < PAGE_SIZE && page.hasNextPage);
  return { ...page, assets };
}
