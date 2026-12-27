import { useCallback, useEffect, useReducer, useState } from 'react';

import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import { Platform } from 'react-native';

import {
  PAGE_SIZE,
  filterBySize,
  initialState,
  needsMore,
  reducer,
} from './photoLibraryReducer';

// iOS asks for confirmation on every delete request, so deletes are batched.
const BATCH_DELETE = Platform.OS === 'ios';

type Asset = MediaLibrary.Asset;

/** Returns undefined when the size can't be read without a download. */
async function getSizeBytes(asset: Asset): Promise<number | undefined> {
  let uri = asset.uri;
  // For iOS library URIs, getInfoAsync measures image data, not the video file.
  if (Platform.OS === 'ios' && asset.mediaType === 'video') {
    // Reading a slow-motion video would export a new copy of it.
    if (asset.mediaSubtypes?.includes('highFrameRate')) return undefined;
    const { localUri, isNetworkAsset } = await MediaLibrary.getAssetInfoAsync(
      asset,
      { shouldDownloadFromNetwork: false }
    );
    if (!localUri || isNetworkAsset) return undefined;
    uri = localUri;
  }
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists ? info.size : undefined;
}

export function useMediaLibrary(
  permissionGranted: boolean,
  minSizeBytes: number,
  albumId?: string
) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { status, photos, index, stats, pending, cursor } = state;
  const shouldLoad = permissionGranted && needsMore(state);
  const [deleting, setDeleting] = useState(false);

  // Start over when permission is granted or the album or filter changes
  useEffect(() => {
    if (permissionGranted) dispatch({ type: 'LOAD_START' });
  }, [permissionGranted, minSizeBytes, albumId]);

  // Each page moves the cursor, so this repeats until enough photos match
  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    async function loadPage() {
      try {
        const page = await MediaLibrary.getAssetsAsync({
          mediaType: ['photo', 'video'],
          first: PAGE_SIZE,
          sortBy: MediaLibrary.SortBy.creationTime,
          after: cursor,
          album: albumId,
        });
        if (cancelled) return;
        const assets = await filterBySize(
          page.assets,
          minSizeBytes,
          getSizeBytes
        );
        if (cancelled) return;
        dispatch({
          type: 'APPEND',
          assets,
          cursor: page.endCursor,
          hasNextPage: page.hasNextPage,
        });
      } catch (error) {
        if (cancelled) return;
        console.error('Failed to load photos:', error);
        dispatch({ type: 'LOAD_FAILED' });
      }
    }
    loadPage();
    return () => {
      cancelled = true;
    };
  }, [shouldLoad, cursor, minSizeBytes, albumId]);

  const advance = useCallback(
    (nextIndex: number) => dispatch({ type: 'ADVANCE', nextIndex }),
    []
  );

  // Starts over, because iOS can't continue after a photo that was deleted.
  const retry = useCallback(() => dispatch({ type: 'LOAD_START' }), []);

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
    retry,
    handleDelete,
    handleKeep,
    pendingCount: pending.length,
    deleting,
    deletePending,
    discardPending,
  };
}
