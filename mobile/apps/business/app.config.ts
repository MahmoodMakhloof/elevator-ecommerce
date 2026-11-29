/**
 * Business app config (traders + cabin factories). Asset files are optional during development: each is
 * referenced only if it exists (see assets/README.md for what to add before
 * a store build).
 */
import fs from 'fs';
import path from 'path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const asset = (p: string): string | undefined => (fs.existsSync(path.join(__dirname, p)) ? p : undefined);
/** Drops undefined keys so optional assets do not end up as `"icon": null`. */
const compact = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

const PROJECT_ID = process.env.EAS_PROJECT_ID ?? 'REPLACE_WITH_EAS_PROJECT_ID';
const hasProject = !PROJECT_ID.startsWith('REPLACE_');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'مونترا للأعمال',
  slug: 'montra-business',
  scheme: 'montra-business',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  ...compact({ icon: asset('./assets/icon.png') }),
  // App name and permission prompts per device language.
  locales: { ar: './locales/ar.json', en: './locales/en.json' },
  ios: {
    bundleIdentifier: 'com.montralift.business',
    supportsTablet: false,
    infoPlist: {
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar', 'en'],
      CFBundleAllowMixedLocalizations: true,
      // Lets the "open the customer app" button detect it.
      LSApplicationQueriesSchemes: ['montra', 'whatsapp'],
    },
  },
  android: {
    package: 'com.montralift.business',
    ...compact({
      adaptiveIcon: asset('./assets/adaptive-icon.png')
        ? { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#2748A5' }
        : undefined,
    }),
    // Only what the features need: camera/photos/mic come from the plugins below.
    blockedPermissions: ['android.permission.RECORD_AUDIO_BACKGROUND', 'android.permission.SYSTEM_ALERT_WINDOW'],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    ['expo-localization', { supportsRTL: true }],
    [
      'expo-splash-screen',
      compact({
        backgroundColor: '#F8F9FB',
        image: asset('./assets/splash-icon.png'),
        imageWidth: 160,
        dark: { backgroundColor: '#0D121B' },
      }),
    ],
    ['expo-notifications', compact({ icon: asset('./assets/notification-icon.png'), color: '#2748A5', defaultChannel: 'default' })],
    [
      'expo-image-picker',
      {
        photosPermission: 'تحتاج مونترا للأعمال إلى الوصول إلى صورك لإضافة صور منتجاتك وعروضك.',
        cameraPermission: 'تحتاج مونترا للأعمال إلى الكاميرا لتصوير منتجاتك.',
        microphonePermission: false,
      },
    ],
    ['expo-audio', { microphonePermission: 'تحتاج مونترا للأعمال إلى الميكروفون لتسجيل رسالة صوتية.' }],
  ],
  experiments: { typedRoutes: false },
  runtimeVersion: { policy: 'appVersion' },
  ...(hasProject ? { updates: { url: `https://u.expo.dev/${PROJECT_ID}` } } : {}),
  extra: {
    ...config.extra,
    supportsRTL: true,
    router: {},
    eas: { projectId: PROJECT_ID },
  },
});
