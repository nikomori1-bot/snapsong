import type { ExpoConfig } from 'expo/config';
import { existsSync } from 'node:fs';

// CI sets BUILD_NUMBER from the GitHub run number, so every APK is newer than the last.
const versionCode = Number(process.env.BUILD_NUMBER ?? 1);
// Written by CI from a secret. Without it the app builds fine, just without "friend posted" alerts.
const hasFirebase = existsSync('./google-services.json');

const config: ExpoConfig = {
  name: 'Snapsong',
  slug: 'snapsong',
  scheme: 'snapsong',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0E1B14',
  android: {
    package: 'com.moristudios.snapsong',
    versionCode,
    adaptiveIcon: {
      backgroundColor: '#121E16',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: ['android.permission.CAMERA', 'android.permission.POST_NOTIFICATIONS'],
    ...(hasFirebase ? { googleServicesFile: './google-services.json' } : {}),
    predictiveBackGestureEnabled: false,
    softwareKeyboardLayoutMode: 'resize',
  },
  web: {
    name: 'Snapsong',
    shortName: 'Snapsong',
    bundler: 'metro',
    output: 'single',
    favicon: './assets/icon.png',
    display: 'standalone',
    backgroundColor: '#0E1B14',
    themeColor: '#0E1B14',
    description: 'One photo and one song a day with your friends.',
  },
  ...(process.env.WEB_BASE_URL
    ? { experiments: { baseUrl: process.env.WEB_BASE_URL } }
    : {}),
  plugins: [
    '@react-native-google-signin/google-signin',
    'expo-audio',
    'expo-image',
    ['expo-notifications', { color: '#B7D39E' }],
    ['expo-camera', { cameraPermission: 'Snapsong uses the camera to take your daily photo and scan friend codes.' }],
    ['expo-image-picker', { photosPermission: 'Snapsong lets you pick your daily photo from your gallery.' }],
    ['expo-media-library', { savePhotosPermission: 'Snapsong lets you save photos to your gallery.' }],
    ['expo-build-properties', { android: { usesCleartextTraffic: false, buildArchs: ['arm64-v8a'] } }],
  ],
};

export default config;
