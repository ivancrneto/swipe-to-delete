import { useEffect, useState } from 'react';

import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { keptItems } from '../hooks/keptItemsFile';
import { PermissionScreen } from './PermissionScreen';

type Album = MediaLibrary.Album;

interface Props {
  /** iOS rejects album queries when the user shared only selected photos. */
  limitedAccess: boolean;
  onSelect: (albumId: string | undefined) => void;
  topInset: number;
  bottomInset: number;
}

interface AlbumWithThumb {
  album: Album;
  thumbUri?: string;
}

export function AlbumPicker({
  limitedAccess,
  onSelect,
  topInset,
  bottomInset,
}: Props) {
  const [items, setItems] = useState<AlbumWithThumb[]>([]);
  const [allPhotosCount, setAllPhotosCount] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );

  const [keptCount, setKeptCount] = useState(() => keptItems.count());
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { totalCount } = await MediaLibrary.getAssetsAsync({
          first: 1,
          mediaType: ['photo', 'video'],
        });
        const albums = limitedAccess
          ? []
          : await MediaLibrary.getAlbumsAsync({ includeSmartAlbums: true });
        const sorted = [...albums].sort(
          (a, b) => (b.assetCount ?? 0) - (a.assetCount ?? 0)
        );
        const withThumbs = await Promise.all(
          sorted.map(async album => {
            try {
              const result = await MediaLibrary.getAssetsAsync({
                album: album.id,
                first: 1,
                mediaType: ['photo', 'video'],
              });
              return { album, thumbUri: result.assets[0]?.uri };
            } catch {
              return { album };
            }
          })
        );
        if (cancelled) return;
        setAllPhotosCount(totalCount);
        setItems(withThumbs);
        setStatus('ready');
      } catch (error) {
        if (cancelled) return;
        console.error('Failed to load albums:', error);
        setStatus('error');
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [limitedAccess, reloadCount]);

  useEffect(() => {
    if (!limitedAccess) return;
    const sub = MediaLibrary.addListener(() => setReloadCount(n => n + 1));
    return () => sub.remove();
  }, [limitedAccess]);

  const confirmShowKept = () =>
    Alert.alert(
      'Show kept items again?',
      'Everything you kept will come up for review again. No photos or videos are deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Show again',
          onPress: () => {
            try {
              keptItems.clear();
            } catch (error) {
              console.error('Failed to clear kept items:', error);
              Alert.alert('Kept items could not be reset. Please try again.');
            }
            setKeptCount(keptItems.count());
          },
        },
      ]
    );

  if (status === 'error') {
    return (
      <PermissionScreen
        message="Your photos could not be loaded."
        buttonLabel="Try Again"
        onPress={() => {
          setStatus('loading');
          setReloadCount(n => n + 1);
        }}
        topInset={topInset}
      />
    );
  }

  if (status === 'loading') {
    return (
      <View style={[styles.center, { paddingTop: topInset }]}>
        <ActivityIndicator size="large" color="#fff" />
        <Text style={styles.loadingText}>Loading albums...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: topInset }]}>
      <Text style={styles.title}>Choose a Folder</Text>
      <FlatList
        data={items}
        keyExtractor={({ album }) => album.id}
        ListHeaderComponent={
          <>
            <TouchableOpacity
              style={styles.row}
              onPress={() => onSelect(undefined)}
            >
              <View style={styles.thumb}>
                <Text style={styles.thumbIcon}>🖼</Text>
              </View>
              <View style={styles.rowContent}>
                <Text style={styles.albumTitle}>All Photos</Text>
                <Text style={styles.albumCount}>{allPhotosCount}</Text>
              </View>
            </TouchableOpacity>
            {keptCount > 0 && (
              <TouchableOpacity style={styles.row} onPress={confirmShowKept}>
                <View style={styles.thumb}>
                  <Text style={styles.thumbIcon}>↺</Text>
                </View>
                <View style={styles.footerContent}>
                  <Text style={styles.footerTitle}>Show kept items again</Text>
                  <Text style={styles.albumCount}>
                    {keptCount} kept, skipped in every folder
                  </Text>
                </View>
              </TouchableOpacity>
            )}
          </>
        }
        renderItem={({ item: { album, thumbUri } }) => (
          <TouchableOpacity
            style={styles.row}
            onPress={() => onSelect(album.id)}
          >
            <View style={styles.thumb}>
              {thumbUri ? (
                <Image
                  source={{ uri: thumbUri }}
                  style={styles.thumbImage}
                  contentFit="cover"
                />
              ) : (
                <Text style={styles.thumbIcon}>📁</Text>
              )}
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.albumTitle} numberOfLines={1}>
                {album.title}
              </Text>
              {album.assetCount != null && (
                <Text style={styles.albumCount}>{album.assetCount}</Text>
              )}
            </View>
          </TouchableOpacity>
        )}
        ListFooterComponent={
          limitedAccess ? (
            <TouchableOpacity
              style={styles.row}
              onPress={() => MediaLibrary.presentPermissionsPickerAsync()}
            >
              <View style={styles.thumb}>
                <Text style={styles.thumbIcon}>＋</Text>
              </View>
              <View style={styles.footerContent}>
                <Text style={styles.footerTitle}>Select more photos</Text>
                <Text style={styles.albumCount}>
                  Allow full access in Settings to see albums
                </Text>
              </View>
            </TouchableOpacity>
          ) : null
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={{ paddingBottom: bottomInset + 16 }}
      />
    </View>
  );
}

const THUMB_SIZE = 56;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111',
  },
  center: {
    flex: 1,
    backgroundColor: '#111',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  loadingText: {
    color: '#aaa',
    fontSize: 15,
    marginTop: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 14,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 10,
    backgroundColor: '#2a2a2a',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
  },
  thumbIcon: {
    color: '#fff',
    fontSize: 24,
  },
  footerContent: {
    flex: 1,
    gap: 2,
  },
  footerTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
  rowContent: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  albumTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
    flex: 1,
    marginRight: 8,
  },
  albumCount: {
    color: '#888',
    fontSize: 14,
  },
  separator: {
    height: 1,
    backgroundColor: '#222',
    marginLeft: 20 + THUMB_SIZE + 14,
  },
});
