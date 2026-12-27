import { useEffect, useRef, useState } from 'react';

import Constants from 'expo-constants';
import * as MediaLibrary from 'expo-media-library';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlbumPicker } from '../components/AlbumPicker';
import { PermissionScreen } from '../components/PermissionScreen';
import { MediaCard, MediaCardRef } from '../components/PhotoCard';
import { useManageMediaPermission } from '../hooks/useManageMediaPermission';
import { useMediaLibrary } from '../hooks/usePhotoLibrary';
import { styles } from '../styles/index.styles';

const SIZE_FILTERS = [
  { label: 'All', value: 0 },
  { label: '>1 MB', value: 1_000_000 },
  { label: '>5 MB', value: 5_000_000 },
  { label: '>10 MB', value: 10_000_000 },
] as const;

// expo-media-library requires a development build on Android — Expo Go no longer
// has the permissions needed to call getPermissionsAsync on Android.
const IS_EXPO_GO = Constants.executionEnvironment === 'storeClient';

function DevBuildRequired() {
  const insets = useSafeAreaInsets();
  return (
    <PermissionScreen
      message="This app requires a development build on Android. Expo Go no longer supports full media library access."
      buttonLabel="View Setup Guide"
      onPress={() =>
        Linking.openURL(
          'https://docs.expo.dev/develop/development-builds/create-a-build'
        )
      }
      topInset={insets.top}
    />
  );
}

export default function IndexRoute() {
  if (IS_EXPO_GO && Platform.OS === 'android') {
    return <DevBuildRequired />;
  }
  return <HomeScreen />;
}

function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [minSizeBytes, setMinSizeBytes] = useState(0);
  const [albumSelected, setAlbumSelected] = useState(false);
  const [albumId, setAlbumId] = useState<string | undefined>(undefined);
  const [permission, requestPermission, refreshPermission] =
    MediaLibrary.usePermissions({
      granularPermissions: ['photo', 'video'],
    });
  const { hasManageMedia, requestManageMedia } = useManageMediaPermission();
  const {
    status,
    currentPhoto,
    index,
    stats,
    retry,
    handleDelete,
    handleKeep,
    pendingCount,
    deleting,
    deletePending,
    discardPending,
  } = useMediaLibrary(
    !!permission?.granted && !!hasManageMedia && albumSelected,
    minSizeBytes,
    albumId
  );
  const [leaving, setLeaving] = useState(false);
  const cardRef = useRef<MediaCardRef>(null);

  // Access can change in Settings while the app is in the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') refreshPermission();
    });
    return () => sub.remove();
  }, [refreshPermission]);

  if (!permission) return <View style={styles.center} />;

  if (!permission.granted) {
    return (
      <PermissionScreen
        message={
          permission.canAskAgain
            ? 'Photo access is required to use this app.'
            : 'Photo access is off. Turn it on for this app in Settings.'
        }
        buttonLabel={
          permission.canAskAgain ? 'Grant Permission' : 'Open Settings'
        }
        onPress={
          permission.canAskAgain
            ? requestPermission
            : () => Linking.openSettings()
        }
        topInset={insets.top}
      />
    );
  }

  if (!hasManageMedia) {
    return (
      <PermissionScreen
        message="Allow this app to manage media so photos are deleted instantly without confirmation prompts."
        buttonLabel="Enable Auto-Delete"
        onPress={requestManageMedia}
        topInset={insets.top}
      />
    );
  }

  if (!albumSelected) {
    return (
      <AlbumPicker
        limitedAccess={
          Platform.OS === 'ios' && permission.accessPrivileges === 'limited'
        }
        onSelect={id => {
          setAlbumId(id);
          setAlbumSelected(true);
          setMinSizeBytes(0);
        }}
        topInset={insets.top}
        bottomInset={insets.bottom}
      />
    );
  }

  const leaveAlbum = () => {
    setLeaving(false);
    setAlbumSelected(false);
    setAlbumId(undefined);
  };

  if (status === 'done' || leaving) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.doneTitle}>
          {status === 'done'
            ? 'All done!'
            : pendingCount > 0
              ? 'Before you go'
              : 'List cleared'}
        </Text>
        <Text style={styles.doneText}>
          {stats.deleted} deleted · {stats.kept} kept
        </Text>
        {pendingCount > 0 ? (
          <>
            <TouchableOpacity
              style={[styles.donBackBtn, styles.deleteBtn]}
              disabled={deleting}
              onPress={deletePending}
            >
              <Text style={styles.doneBackBtnText}>
                Delete {pendingCount} {pendingCount === 1 ? 'item' : 'items'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.donBackBtn}
              disabled={deleting}
              onPress={discardPending}
            >
              <Text style={styles.doneBackBtnText}>Discard list</Text>
            </TouchableOpacity>
            {status !== 'done' && (
              <TouchableOpacity
                style={styles.donBackBtn}
                disabled={deleting}
                onPress={() => setLeaving(false)}
              >
                <Text style={styles.doneBackBtnText}>Keep swiping</Text>
              </TouchableOpacity>
            )}
          </>
        ) : (
          <TouchableOpacity style={styles.donBackBtn} onPress={leaveAlbum}>
            <Text style={styles.doneBackBtnText}>Choose another folder</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (pendingCount > 0 ? setLeaving(true) : leaveAlbum())}
        >
          <Text style={styles.backBtnText}>‹ Back</Text>
        </TouchableOpacity>
        <Text style={styles.appTitle}>Swap to Delete</Text>
        <View style={styles.statsRow}>
          <Text style={styles.statText}>
            {pendingCount > 0
              ? `🗑 ${pendingCount} to delete`
              : `🗑 ${stats.deleted}`}
          </Text>
          <Text style={[styles.statText, styles.statTextRight]}>
            ✓ {stats.kept}
          </Text>
        </View>
      </View>

      <View style={styles.filterRow}>
        {SIZE_FILTERS.map(f => (
          <TouchableOpacity
            key={f.value}
            style={[styles.chip, minSizeBytes === f.value && styles.chipActive]}
            onPress={() => setMinSizeBytes(f.value)}
          >
            <Text
              style={[
                styles.chipText,
                minSizeBytes === f.value && styles.chipTextActive,
              ]}
            >
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.cardContainer}>
        {currentPhoto ? (
          <MediaCard
            key={currentPhoto.id}
            ref={cardRef}
            photo={currentPhoto}
            index={index}
            onSwipeLeft={handleDelete}
            onSwipeRight={handleKeep}
          />
        ) : status === 'error' ? (
          <PermissionScreen
            message="Your photos could not be loaded."
            buttonLabel="Try Again"
            onPress={retry}
          />
        ) : (
          <>
            <ActivityIndicator size="large" color="#fff" />
            <Text style={styles.loadingText}>Loading photos...</Text>
          </>
        )}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.deleteBtn]}
          onPress={() => cardRef.current?.swipe('left')}
        >
          <Text style={styles.actionIcon}>✕</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, styles.keepBtn]}
          onPress={() => cardRef.current?.swipe('right')}
        >
          <Text style={styles.actionIcon}>✓</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
