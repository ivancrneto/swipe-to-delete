import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import { Platform } from 'react-native';

import {
  PAGE_SIZE,
  initialState,
  loadUnlistedPage,
  reducer,
} from './photoLibraryReducer';

// iOS asks for confirmation on every delete request, so deletes are batched.
const BATCH_DELETE = Platform.OS === 'ios';

type Asset = MediaLibrary.Asset;

export function useMediaLibrary(
  permissionGranted: boolean,
  minSizeBytes: number,
  albumId?: string
) {
  const [{ status, photos, index, stats, pending }, dispatch] = useReducer(
    reducer,
    initialState
  );
  const endCursorRef = useRef<string | undefined>(undefined);
  const hasNextPageRef = useRef(true);
  const minSizeBytesRef = useRef(minSizeBytes);
  const albumIdRef = useRef(albumId);
  const pendingRef = useRef(pending);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  const loadPage = useCallback(async (after?: string) => {
    const opts: MediaLibrary.AssetsOptions = {
      mediaType: ['photo', 'video'],
      first: PAGE_SIZE,
      sortBy: MediaLibrary.SortBy.creationTime,
    };
    if (albumIdRef.current) {
      opts.album = albumIdRef.current;
    }
    const result = await loadUnlistedPage(
      cursor => MediaLibrary.getAssetsAsync({ ...opts, after: cursor }),
      pendingRef.current,
      after
    );
    endCursorRef.current = result.endCursor;
    hasNextPageRef.current = result.hasNextPage;

    const min = minSizeBytesRef.current;
    if (min <= 0) return result.assets;

    const withSizes = await Promise.all(
      result.assets.map(async asset => {
        try {
          const info = await FileSystem.getInfoAsync(asset.uri);
          const size = info.exists ? info.size : 0;
          return { asset, size };
        } catch {
          return { asset, size: 0 };
        }
      })
    );
    return withSizes
      .filter(({ size }) => size === 0 || size >= min)
      .map(({ asset }) => asset);
  }, []);

  // Load (or reload) when permission is granted or filter changes
  useEffect(() => {
    if (!permissionGranted) return;
    minSizeBytesRef.current = minSizeBytes;
    albumIdRef.current = albumId;
    endCursorRef.current = undefined;
    hasNextPageRef.current = true;
    dispatch({ type: 'LOAD_START' });
    let cancelled = false;
    loadPage().then(assets => {
      if (!cancelled) dispatch({ type: 'LOAD_DONE', assets });
    });
    return () => {
      cancelled = true;
    };
  }, [permissionGranted, minSizeBytes, albumId, loadPage]);

  const advance = useCallback(
    (nextIndex: number) => {
      const hasMore = nextIndex < photos.length;
      dispatch({ type: 'ADVANCE', nextIndex, hasMore });
      if (hasMore && photos.length - nextIndex <= 5 && hasNextPageRef.current) {
        loadPage(endCursorRef.current).then(assets =>
          dispatch({ type: 'APPEND', assets })
        );
      }
    },
    [photos.length, loadPage]
  );

  const handleDelete = useCallback(
    async (photo: Asset, nextIndex: number) => {
      if (BATCH_DELETE) {
        dispatch({ type: 'QUEUE', id: photo.id });
        advance(nextIndex);
        return;
      }
      try {
        await MediaLibrary.deleteAssetsAsync([photo.id]);
      } catch (error) {
        console.error('Failed to delete asset:', error);
      }
      dispatch({ type: 'DELETE' });
      advance(nextIndex);
    },
    [advance]
  );

  const handleKeep = useCallback(
    (nextIndex: number) => {
      dispatch({ type: 'KEEP' });
      advance(nextIndex);
    },
    [advance]
  );

  const deletePending = useCallback(async () => {
    setDeleting(true);
    try {
      await MediaLibrary.deleteAssetsAsync(pending);
      dispatch({ type: 'PENDING_DELETED', ids: pending });
    } catch (error) {
      // Also reached when the user refuses. The list stays for a retry.
      console.warn('Pending items were not deleted:', error);
    }
    setDeleting(false);
  }, [pending]);

  const discardPending = useCallback(
    () => dispatch({ type: 'PENDING_DISCARDED' }),
    []
  );

  return {
    status,
    currentPhoto: photos[index],
    index,
    stats,
    remaining: photos.length - index,
    handleDelete,
    handleKeep,
    pendingCount: pending.length,
    deleting,
    deletePending,
    discardPending,
  };
}
