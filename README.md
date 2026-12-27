# Swipe to Delete

A minimalist Android and iPhone app to clean up your media gallery. Pick a folder, then swipe left to delete a photo or video, or swipe right to keep it — fast, focused, and clutter-free.

## Features

- **Folder picker** — browse all albums and choose which folder to review
- Swipe left → delete the photo or video from the device (on iPhone it goes to [Recently Deleted](#deleting-on-iphone) first)
- Swipe right → keep it. Kept items are remembered and [not shown again](#kept-items)
- Tap the ✕ / ✓ buttons as an alternative to swiping
- **Photo and video support** — videos autoplay on loop in the card and can be paused/resumed with a tap
- Real-time counter showing deleted and kept photos
- **Size filter** — show only media above 1 MB, 5 MB, or 10 MB (resets when changing folder)
- Paginated loading — handles galleries of any size without loading everything at once
- Silent background deletion on Android 11+ via the `MANAGE_MEDIA` permission
- Guides you to create a development build if launched from Expo Go on Android, since Expo Go can no longer grant full media-library access

## Folder Picker

On launch (after permissions), the app shows a list of all albums on the device, including smart albums. Each row displays a thumbnail of the first asset and the item count. Tap any album to start reviewing it, or tap **All Photos** to review the entire gallery.

A **‹ Back** button in the header returns to the folder picker at any time. When a session finishes, a **Choose another folder** button appears on the completion screen.

## Size Filter

The filter bar at the top of the swipe screen lets you skip small files:

| Filter | What it shows |
|---|---|
| All | Every photo and video in the selected folder |
| >1 MB | Media larger than 1 MB |
| >5 MB | Media larger than 5 MB |
| >10 MB | Media larger than 10 MB |

The filter resets to **All** whenever a new folder is selected.

Items whose size can't be read, such as iCloud-only or slow-motion videos on iPhone, stay in the results with a **Size unknown** label. The app never downloads a file just to read its size.

## Kept Items

Swiping right saves the item's ID on the phone, and the app skips it from then on in every folder and size filter, even after a restart. Folder counts still include kept items.

- To review them again, tap **Show kept items again** in the folder list and confirm. This clears the saved list and never deletes photos or videos.
- Swiping left never marks an item as kept. If you refuse the delete or discard the list, those items show up again.
- The app sends the list nowhere and turns off Android backup. On iPhone, a device backup includes it like other app data.
- Reinstalling over the app keeps the list. Deleting the app removes it.

| Folders | Delete | Keep |
|---|---|---|
| <img src="assets/swap_to_delete1.avif" width="200"/> | <img src="assets/swap_to_delete2.avif" width="200"/> | <img src="assets/swap_to_delete3.avif" width="200"/> |

## Tech Stack

| Layer | Library |
|---|---|
| Framework | [Expo](https://expo.dev) (SDK 54) with [Expo Router](https://expo.github.io/router) |
| Language | TypeScript |
| Gestures | [react-native-gesture-handler](https://docs.swmansion.com/react-native-gesture-handler/) |
| Animations | [react-native-reanimated](https://docs.swmansion.com/react-native-reanimated/) v4 |
| Media Access | [expo-media-library](https://docs.expo.dev/versions/latest/sdk/media-library/) |
| File Access | [expo-file-system](https://docs.expo.dev/versions/latest/sdk/filesystem/) |
| Images | [expo-image](https://docs.expo.dev/versions/latest/sdk/image/) |

## Project Structure

```
app/
  _layout.tsx               # Root layout — GestureHandlerRootView + StatusBar
  index.tsx                 # Main screen — orchestrates state and renders UI

components/
  AlbumPicker.tsx           # Scrollable list of device albums with thumbnails
  PhotoCard.tsx             # Swipeable card with pan gesture, animation, and overlays
  PermissionScreen.tsx      # Reusable permission prompt (photo access / manage media)

hooks/
  usePhotoLibrary.ts        # Loads and paginates photos; handles delete/keep logic
  photoLibraryReducer.ts    # State for the hook above; run its tests with `npm test` (Node 22.18+)
  keptItems.ts              # Remembers kept items; keptItemsFile.ts saves them on the phone
  useManageMediaPermission.ts  # Manages the Android MANAGE_MEDIA permission flow

constants/
  layout.ts                 # Screen dimensions, card size, swipe threshold
```

## Android Permissions

| Permission | Why |
|---|---|
| `READ_MEDIA_IMAGES` | Access photos on Android 13+ |
| `READ_MEDIA_VIDEO` | Access videos on Android 13+ |
| `READ_EXTERNAL_STORAGE` | Access media on Android 12 and below |
| `MANAGE_MEDIA` | Delete media silently without per-item system dialogs (Android 11+) |
| `WRITE_EXTERNAL_STORAGE` | Required by some Expo modules on older Android |

## Getting Started

This is a managed [Expo](https://expo.dev) project — there is no `android/` or `ios/` folder checked in. Native code is generated on demand (locally via `expo prebuild`/`expo run:android`, or in the cloud via EAS Build).

### Prerequisites

- [Node.js](https://nodejs.org) 18+
- A free [Expo account](https://expo.dev/signup) (only needed for EAS Build)

### Install dependencies

```bash
npm install
cp .env.example .env   # fill in EAS_PROJECT_ID and EAS_OWNER if you'll use EAS Build
```

### Run on your phone — option A: Expo Go (fastest, no install)

```bash
npx expo start
```

Install **Expo Go** from the Play Store / App Store, make sure your phone is on the same Wi-Fi as your computer, and scan the QR code (or enter the `exp://<your-lan-ip>:8081` URL manually).

> Expo Go can no longer grant full media-library access on Android due to OS permission changes. Folder browsing and photo swiping work, but for the complete experience (including silent deletion via `MANAGE_MEDIA`) build a development client instead.

### Run on your phone — option B: EAS Build (cloud, no local Android/Java setup)

```bash
npx eas build --platform android --profile development
```

Download and install the resulting APK on your device once the cloud build finishes, then run `npx expo start --dev-client` to connect to it.

### Run on your phone — option C: local native build

Requires a local JDK 17+ and the Android SDK (e.g. via Android Studio).

```bash
npx expo run:android
```

This runs `expo prebuild` under the hood, builds a native debug APK, and installs it on your connected device or emulator.

### Build a release APK/AAB

Use EAS Build's production profile:

```bash
npx eas build --platform android --profile production
```

### Install on a personal iPhone

Needs a Mac with Xcode 26 and CocoaPods. For each iPhone (two is fine):

1. In Xcode, open **Settings → Accounts** and add your Apple Account.
2. Connect the iPhone by cable, tap **Trust**, and turn on [Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device).
3. Build and install:

   ```bash
   npx expo run:ios --device --configuration Release
   ```

   A Release build contains the JavaScript, so the app runs without the Mac. If signing fails, run `npx expo prebuild -p ios`, open the `.xcworkspace` file in `ios/`, choose your team under **Signing & Capabilities**, then run the command again.
4. On first launch, choose **Allow Full Access** to see your albums. If you share only selected photos, the app shows just those, with a **Select more photos** button.

| | Free Apple Account | Apple Developer Program (99 USD a year) |
|---|---|---|
| iPhones | Up to 3 devices | Up to 100 per membership year |
| How long the app works | 7 days, then rebuild and reinstall on each iPhone | Until the provisioning profile expires, then rebuild |

Sources: [free account limits](https://developer.apple.com/help/account/basics/about-your-developer-account/), [paid device limits](https://developer.apple.com/help/account/devices/devices-overview/), [price](https://developer.apple.com/programs/whats-included/).

## Deleting on iPhone

- iOS asks for confirmation every time an app deletes something, so left swipes collect in a list. When you finish or tap **‹ Back**, **Delete N items** removes them all with one confirmation.
- If you refuse, nothing is deleted and you can try again or discard the list. Closing the app also discards it.
- Deleted items stay in **Recently Deleted** in the Photos app for 30 days. You can recover them until then.
- With iCloud Photos on, a delete also removes the item from iCloud and from every device signed in to the same Apple Account.

See [Apple's guide to deleting photos](https://support.apple.com/en-us/104967).

## First Launch

1. **Grant media access** — the app requests `READ_MEDIA_IMAGES` and `READ_MEDIA_VIDEO` to view your gallery.
2. **Enable Auto-Delete** — the app opens the system *Media management* settings page. Toggle the switch for Swipe to Delete, then go back to the app. This is a one-time setup that allows silent deletion without a confirmation dialog on every swipe.
3. **Choose a folder** — pick any album or select *All Photos* to start reviewing.

## How It Works

### Swipe gesture

`PhotoCard` uses a `Pan` gesture from `react-native-gesture-handler`. The card tracks `translationX` and a dampened `translationY` on the UI thread via Reanimated shared values, giving 60fps movement. When the finger lifts past `SWIPE_THRESHOLD` (35% of screen width), the card animates off-screen; otherwise it springs back to center.

### Thread safety

Animation callbacks run on the UI thread. `scheduleOnRN` (from `react-native-worklets`) schedules `handleDelete`/`handleKeep` back on the JS thread, where async operations (media deletion, state updates) are safe to run.

### Pagination

The hook `usePhotoLibrary` loads 30 photos at a time. When 5 or fewer remain, it fetches the next page in the background, and keeps going until something matches the size filter or no pages are left.

## Contributing

Contributions are welcome. Here's how to get started:

1. **Fork** this repository and clone your fork.

2. **Create a branch** for your change:
   ```bash
   git checkout -b feat/your-feature-name
   ```

3. **Make your changes.** A few guidelines:
   - Keep new logic in custom hooks (`hooks/`) rather than in screen files.
   - Keep components in `components/` focused on rendering — no business logic.
   - Shared constants (dimensions, thresholds) belong in `constants/`.
   - Do not add packages without a clear reason — the dependency list is intentionally small.

4. **Test on a physical device** if possible, especially swipe behaviour and deletion.

5. **Open a Pull Request** against the `main` branch with a clear description of what and why.

### Reporting issues

Open a [GitHub Issue](../../issues) with:
- Android version and device model
- Steps to reproduce
- What you expected vs. what happened
- Relevant logs from `adb logcat` if applicable

## License

MIT
