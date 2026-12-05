/**
 * The `locales` config exists for iOS (CFBundleDisplayName and the permission
 * prompts); expo-localization's Android plugin also writes every key from those
 * files into values-b+<lang>/strings.xml. Android release lint then aborts
 * :app:lintVitalRelease with ExtraTranslation ("translated here but not found
 * in default locale"), because those keys have no default-locale counterpart.
 * They are unused on Android, so turn that single check off.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withAndroidLintExtraTranslationOff(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') return cfg;
    if (cfg.modResults.contents.includes("disable 'ExtraTranslation'")) return cfg;
    cfg.modResults.contents = cfg.modResults.contents.replace(
      /^android\s*\{/m,
      "android {\n    lint {\n        disable 'ExtraTranslation'\n    }"
    );
    return cfg;
  });
};
