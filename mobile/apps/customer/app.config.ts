/**
 * Customer app config. Asset files are optional during development: each is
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

/**
 * App links: storefront URLs that open in the app (rewritten to app routes by
 * app/+native-intent.tsx). The host follows EXPO_PUBLIC_WEB_URL so staging
 * builds claim the staging storefront. The web server must serve
 * /.well-known/apple-app-site-association and /.well-known/assetlinks.json
 * (README "App links"), otherwise the OS keeps opening the browser.
 */
const WEB_HOST = (() => {
  const m = /^https?:\/\/([^/:?#]+)/i.exec(process.env.EXPO_PUBLIC_WEB_URL || 'https://montralift.com');
  return (m?.[1] ?? 'montralift.com').toLowerCase().replace(/^www\./, '');
})();
const LINK_HOSTS = [WEB_HOST, `www.${WEB_HOST}`];
const LINK_PATH_PREFIXES = ['/items/', '/market/requests'];
const hasProject = !PROJECT_ID.startsWith('REPLACE_');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'مونترا',
  slug: 'montra',
  scheme: 'montra',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  ...compact({ icon: asset('./assets/icon.png') }),
  // App name and permission prompts per device language.
  locales: { ar: './locales/ar.json', en: './locales/en.json' },
  ios: {
    bundleIdentifier: 'com.montralift.app',
    supportsTablet: false,
    associatedDomains: LINK_HOSTS.map((h) => `applinks:${h}`),
    infoPlist: {
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar', 'en'],
      CFBundleAllowMixedLocalizations: true,
    },
  },
  android: {
    package: 'com.montralift.app',
    ...compact({
      adaptiveIcon: asset('./assets/adaptive-icon.png')
        ? { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#2748A5' }
        : undefined,
    }),
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: LINK_HOSTS.flatMap((host) => LINK_PATH_PREFIXES.map((pathPrefix) => ({ scheme: 'https', host, pathPrefix }))),
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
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
        photosPermission: 'تحتاج مونترا إلى الوصول إلى صورك لإرفاق صور القطع بطلبك.',
        cameraPermission: 'تحتاج مونترا إلى الكاميرا لتصوير القطعة التي تبحث عنها.',
        microphonePermission: false,
      },
    ],
    ['expo-audio', { microphonePermission: 'تحتاج مونترا إلى الميكروفون لتسجيل رسالة صوتية تصف القطعة.' }],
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
