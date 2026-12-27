import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import { Platform } from 'react-native';

import { keptItems } from './keptItemsFile';
import {
  PAGE_SIZE,
  type Photo,
  filterBySize,
  initialState,
  needsMore,
  reducer,
} from './photoLibraryReducer';

// iOS asks for confirmation on every delete request, so deletes are batched.
const BATCH_DELETE = Platform.OS === 'ios';

type Asset = MediaLibrary.Asset;

// Every page makes iOS read the whole library, so kept photos are skipped in
// larger steps.
const SKIP_PAGE_SIZE = 300;

const notKept = (asset: Asset) => !keptItems.has(asset.id);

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
  const skippingRef = useRef(false);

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
          first: skippingRef.current ? SKIP_PAGE_SIZE : PAGE_SIZE,
          sortBy: MediaLibrary.SortBy.creationTime,
          after: cursor,
          album: albumId,
        });
        if (cancelled) return;
        const fresh = page.assets.filter(notKept);
        skippingRef.current = page.assets.length > 0 && fresh.length === 0;
        const assets: Photo[] = [];
        // Small groups, so a larger page doesn't read hundreds of files at once.
        for (let i = 0; i < fresh.length; i += PAGE_SIZE) {
          const group = fresh.slice(i, i + PAGE_SIZE);
          assets.push(
            ...(await filterBySize(group, minSizeBytes, getSizeBytes))
          );
          if (cancelled) return;
        }
        dispatch({
          type: 'APPEND',
          // Checked again for a swipe that ended while sizes were being read.
          assets: assets.filter(notKept),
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
    (id: string) => dispatch({ type: 'ADVANCE', id }),
    []
  );

  // Starts over, because iOS can't continue after a photo that was deleted.
  const retry = useCallback(() => dispatch({ type: 'LOAD_START' }), []);

  const handleDelete = useCallback(
    async (photo: Asset) => {
      if (BATCH_DELETE) {
        dispatch({ type: 'QUEUE', id: photo.id });
        advance(photo.id);
        return;
      }
      try {
        await MediaLibrary.deleteAssetsAsync([photo.id]);
      } catch (error) {
        console.error('Failed to delete asset:', error);
      }
      dispatch({ type: 'DELETE' });
      advance(photo.id);
    },
    [advance]
  );

  const handleKeep = useCallback(
    (photo: Asset) => {
      keptItems.add(photo.id);
      dispatch({ type: 'KEEP' });
      advance(photo.id);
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
