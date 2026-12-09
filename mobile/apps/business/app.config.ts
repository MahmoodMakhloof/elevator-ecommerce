/**
 * Business app config (traders + cabin factories). Asset files are optional during development: each is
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

const PROJECT_ID = process.env.EAS_PROJECT_ID ?? 'bd20c7d3-37b0-49ef-b24c-dfb8a06f3c02';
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
  collected('NSPrivacyCollectedDataTypeEmailAddress'),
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

/**
 * App links: trader-portal URLs (WhatsApp "new request" template, dashboard
 * links) open in the app, rewritten to app routes by app/+native-intent.tsx.
 * The host follows EXPO_PUBLIC_TRADER_WEB_URL so staging builds claim the
 * staging portal. The portal must serve /.well-known/apple-app-site-association
 * and /.well-known/assetlinks.json (README "App links (business app)").
 */
const TRADER_WEB_HOST = (() => {
  const m = /^https?:\/\/([^/:?#]+)/i.exec(process.env.EXPO_PUBLIC_TRADER_WEB_URL || 'https://trader.montralift.com');
  return (m?.[1] ?? 'trader.montralift.com').toLowerCase();
})();
const TRADER_LINK_PATH_PREFIXES = ['/market/', '/dashboard'];
/**
 * The trader's signed reply link lives on the STOREFRONT host (`<site>/r/<token>`, a WhatsApp URL
 * button): with the business app installed it opens the request screen in the app, otherwise the
 * browser shows the light reply page. Only `/r/` is claimed on that host (the customer app owns the
 * rest of it). Needs the storefront's apple-app-site-association / assetlinks.json to list this app too.
 */
const SITE_WEB_HOSTS = (() => {
  const m = /^https?:\/\/([^/:?#]+)/i.exec(process.env.EXPO_PUBLIC_WEB_URL || 'https://montralift.com');
  const host = (m?.[1] ?? 'montralift.com').toLowerCase();
  const bare = host.replace(/^www\./, '');
  return bare === host && !/^(localhost|\d)/.test(host) ? [host, `www.${host}`] : [host];
})();
const SITE_LINK_PATH_PREFIXES = ['/r/'];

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
    associatedDomains: [TRADER_WEB_HOST, ...SITE_WEB_HOSTS].map((h) => `applinks:${h}`),
    // HTTPS only (exempt): answers App Store Connect's export-compliance question (ITSAppUsesNonExemptEncryption).
    config: { usesNonExemptEncryption: false },
    privacyManifests: PRIVACY_MANIFESTS,
    infoPlist: {
      CFBundleDevelopmentRegion: 'ar',
      CFBundleLocalizations: ['ar', 'en'],
      CFBundleAllowMixedLocalizations: true,
      // Default (Arabic) permission prompts; locales/*.json translate them per device language.
      NSCameraUsageDescription: 'تحتاج مونترا للأعمال إلى الكاميرا لتصوير منتجاتك.',
      NSPhotoLibraryUsageDescription: 'تحتاج مونترا للأعمال إلى الوصول إلى صورك لإضافة صور منتجاتك وعروضك.',
      NSMicrophoneUsageDescription: 'تحتاج مونترا للأعمال إلى الميكروفون لتسجيل رسالة صوتية.',
      // Lets the "open the customer app" button detect it.
      LSApplicationQueriesSchemes: ['montra', 'whatsapp'],
    },
  },
  android: {
    package: 'com.montralift.business',
    ...compact({
      adaptiveIcon: asset('./assets/adaptive-icon.png')
        ? { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#0B1B3A' }
        : undefined,
    }),
    // Voice notes (expo-audio). Declared here too so no plugin can drop it.
    permissions: ['android.permission.RECORD_AUDIO'],
    blockedPermissions: BLOCKED_ANDROID_PERMISSIONS,
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: TRADER_LINK_PATH_PREFIXES.map((pathPrefix) => ({ scheme: 'https', host: TRADER_WEB_HOST, pathPrefix })),
        category: ['BROWSABLE', 'DEFAULT'],
      },
      {
        action: 'VIEW',
        autoVerify: true,
        data: SITE_WEB_HOSTS.flatMap((host) => SITE_LINK_PATH_PREFIXES.map((pathPrefix) => ({ scheme: 'https', host, pathPrefix }))),
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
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
        photosPermission: 'تحتاج مونترا للأعمال إلى الوصول إلى صورك لإضافة صور منتجاتك وعروضك.',
        cameraPermission: 'تحتاج مونترا للأعمال إلى الكاميرا لتصوير منتجاتك.',
        // NOT false: expo-image-picker turns `false` into a *blocked* RECORD_AUDIO
        // (tools:node="remove" in the merged manifest), which silently disabled
        // voice notes on Android — the permission request answered "denied" without
        // a prompt. Same text as expo-audio's below.
        microphonePermission: 'تحتاج مونترا للأعمال إلى الميكروفون لتسجيل رسالة صوتية.',
      },
    ],
    ['expo-audio', { recordAudioAndroid: true, microphonePermission: 'تحتاج مونترا للأعمال إلى الميكروفون لتسجيل رسالة صوتية.' }],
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
