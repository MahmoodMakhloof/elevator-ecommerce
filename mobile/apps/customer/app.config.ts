/**
 * Customer app config. Asset files are optional during development: each is
 * referenced only if it exists (see assets/README.md for what to add before
 * a store build).
 */
import fs from 'fs';
import path from 'path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const asset = (p: string): string | undefined => (fs.existsSync(path.join(__dirname, p)) ? p : undefined);

/**
 * Tajawal (same font as the website), embedded natively by the expo-font plugin so it
 * is there from the first frame, offline. The TTFs live once in @montra/core
 * (packages/core/assets/fonts, OFL); core's loadMontraFonts() registers the same files
 * at runtime for builds made before this plugin. Changing this list needs a new build.
 */
const FONTS = ['Regular', 'Medium', 'Bold', 'ExtraBold'].map((w) => `../../packages/core/assets/fonts/Tajawal-${w}.ttf`);
/** Drops undefined keys so optional assets do not end up as `"icon": null`. */
const compact = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

const PROJECT_ID = process.env.EAS_PROJECT_ID ?? 'e5c804dc-1e01-46ca-b91b-c90fcd41c63a';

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
// Not /market/r/<id>: that share link is opened mostly by people who are not the
// request's owner (traders, other customers); the web teaser serves them, while
// the app's /request/<id> is owner-only and would show an error.
const LINK_PATH_PREFIXES = [
  '/items/',
  '/market/requests',
  '/market/rate/',
  '/cart/share/',
  // Customer pages sent by WhatsApp/notifications (+native-intent maps them to app routes).
  '/technicians/jobs/',
  '/tenders/',
  '/orders/',
  '/cabin-orders/',
  '/used/',
  '/support/',
  // Maintenance guide hub and articles (native screens app/guides).
  '/guides',
  // «هات زميلك» invite links (growth item 4). Native: active from the next APK build.
  '/invite/',
];
const hasProject = !PROJECT_ID.startsWith('REPLACE_');

/**
 * App Store privacy manifest (PrivacyInfo.xcprivacy). Required-reason APIs are
 * the four Expo / React Native use (expo docs "Privacy manifests"); the
 * collected types mirror the privacy policy (frontend-client/app/privacy):
 * linked to the user's identity, used for app functionality only, never for
 * tracking. Keep App Store Connect's "App Privacy" answers in step with this.
 */
const collected = (type: string) => ({
  NSPrivacyCollectedDataType: type,
  NSPrivacyCollectedDataTypeLinked: true,
  NSPrivacyCollectedDataTypeTracking: false,
  NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
});
const PRIVACY_MANIFESTS = {
  NSPrivacyTracking: false,
  NSPrivacyTrackingDomains: [],
  NSPrivacyAccessedAPITypes: [
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
  ],
  NSPrivacyCollectedDataTypes: [
  collected('NSPrivacyCollectedDataTypePhoneNumber'),
  collected('NSPrivacyCollectedDataTypeName'),
  collected('NSPrivacyCollectedDataTypePhotosorVideos'),
  collected('NSPrivacyCollectedDataTypeAudioData'),
  collected('NSPrivacyCollectedDataTypeDeviceID'),
  ],
};

/**
 * Android: only what the features need. Camera, photos and microphone come from
 * the expo-image-picker / expo-audio plugins; these extras are never used
 * (no video or audio library reads, no photo GPS, no overlays).
 */
const BLOCKED_ANDROID_PERMISSIONS = [
  'android.permission.RECORD_AUDIO_BACKGROUND',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.READ_MEDIA_AUDIO',
  'android.permission.ACCESS_MEDIA_LOCATION',
];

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
    // HTTPS only (exempt): answers App Store Connect's export-compliance question (ITSAppUsesNonExemptEncryption).
    config: { usesNonExemptEncryption: false },
    privacyManifests: PRIVACY_MANIFESTS,
    associatedDomains: LINK_HOSTS.map((h) => `applinks:${h}`),
    infoPlist: {
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar', 'en'],
      CFBundleAllowMixedLocalizations: true,
      // Default (Arabic) permission prompts; locales/*.json translate them per device language.
      NSCameraUsageDescription: 'تحتاج مونترا إلى الكاميرا لتصوير القطعة التي تبحث عنها.',
      NSPhotoLibraryUsageDescription: 'تحتاج مونترا إلى الوصول إلى صورك لإرفاق صور القطع بطلبك.',
      NSMicrophoneUsageDescription: 'تحتاج مونترا إلى الميكروفون لتسجيل رسالة صوتية تصف القطعة.',
    },
  },
  android: {
    package: 'com.montralift.app',
    ...compact({
      adaptiveIcon: asset('./assets/adaptive-icon.png')
        ? { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#FFFFFF' }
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
    // Voice notes (expo-audio). Declared here too so no plugin can drop it.
    permissions: ['android.permission.RECORD_AUDIO'],
    blockedPermissions: BLOCKED_ANDROID_PERMISSIONS,
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    ['expo-localization', { supportsRTL: true }],
    ['expo-font', { fonts: FONTS }],
    [
      'expo-splash-screen',
      compact({
        backgroundColor: '#F8F9FB',
        image: asset('./assets/splash-icon.png'),
        imageWidth: 160,
        dark: { backgroundColor: '#0D121B' },
      }),
    ],
    ['expo-notifications', compact({ icon: asset('./assets/notification-icon.png'), color: '#0A6FD8', defaultChannel: 'default' })],
    [
      'expo-image-picker',
      {
        photosPermission: 'تحتاج مونترا إلى الوصول إلى صورك لإرفاق صور القطع بطلبك.',
        cameraPermission: 'تحتاج مونترا إلى الكاميرا لتصوير القطعة التي تبحث عنها.',
        // NOT false: expo-image-picker turns `false` into a *blocked* RECORD_AUDIO
        // (tools:node="remove" in the merged manifest), which silently disabled
        // voice notes on Android — the permission request answered "denied" without
        // a prompt. Same text as expo-audio's below.
        microphonePermission: 'تحتاج مونترا إلى الميكروفون لتسجيل رسالة صوتية تصف القطعة.',
      },
    ],
    ['expo-audio', { recordAudioAndroid: true, microphonePermission: 'تحتاج مونترا إلى الميكروفون لتسجيل رسالة صوتية تصف القطعة.' }],
    './plugins/withAndroidLint',
  ],
  experiments: { typedRoutes: false },
  runtimeVersion: { policy: 'appVersion' },
  ...(hasProject ? { updates: { url: `https://u.expo.dev/${PROJECT_ID}` } } : {}),
  extra: {
    ...config.extra,
    supportsRTL: true,
    router: {},
    ...(hasProject ? { eas: { projectId: PROJECT_ID } } : {}),
  },
});
