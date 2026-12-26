# إصدارات تطبيقات الجوال / Mobile releases

مسارا الإصدار المجانيان لتطبيقي مونترا («مونترا» و«مونترا للأعمال»)، دون حصة البناء السحابية في EAS.
The two free ways to ship the Montra apps without using EAS cloud build minutes.

| | تحديث عبر الهواء OTA (`mobile-update.yml`) | ملف APK جديد (`mobile-apk-local.yml`) |
| --- | --- | --- |
| ماذا يحمل / Ships | JavaScript والصور والنصوص والترجمات / JS, images, copy, i18n | كل شيء، بما فيه الطبقة الأصلية / everything, incl. native |
| الوقت / Time | ~5 دقائق؛ يصل عند الفتح التالي للتطبيق | ~30–50 دقيقة؛ يُثبَّت يدويًا فوق الحالي |
| التكلفة / Cost | مجاني حتى 1000 مستخدم نشط شهريًا و100 GiB (خطة Expo المجانية) | مجاني (دقائق GitHub Actions، المستودع عام) |

## متى يكفي OTA؟ / When is OTA enough?

**يكفي / Enough:** شاشات، أنماط، نصوص، ترجمات، منطق، استدعاءات API، صور داخل الكود، أي تغيير في `mobile/apps/*/app`, `src`, `i18n`, `mobile/packages/core/src` أو `packages/`.

**يلزم APK جديد / A new APK is needed when:**
- أُضيفت حزمة أو حُذفت أو تغيّر إصدارها في أي `package.json` (خصوصًا `expo-*`, `react-native-*`) / a dependency was added, removed or re-versioned;
- تغيّر `app.config.ts` (الأذونات، الإضافات plugins، روابط التطبيق، الأيقونة، الخطوط المضمّنة، الاسم، `version`) / app.config changed;
- تغيّر أي ملف في `mobile/apps/<app>/plugins/` / a config plugin changed;
- ترقية Expo SDK.

لا داعي للحفظ: سير عمل OTA يفحص ذلك بنفسه ويرفض النشر برسالة واضحة. / No need to remember: the OTA workflow checks it and refuses with a clear message.

### كيف يعمل الفحص / How the guard works

`runtimeVersion` = `version` من `app.config.ts` (حاليًا 1.0.1). كل نسخة مثبتة بالإصدار نفسه على القناة نفسها تستقبل كل تحديث، حتى لو كانت طبقتها الأصلية أقدم، فتتعطل.
Every binary on the same channel + runtime takes every update, even with an older native layer.

قبل النشر يبحث السير عن أحدث نسخة مثبتة (بناءات EAS السحابية على القناة + إصدارات GitHub `apk-<app>-<sha>`)، ثم يشغّل `mobile/scripts/ota-native-guard.mjs` الذي يقارن بين ذلك الـcommit والـHEAD: خرائط الاعتماديات في كل `package.json` (لا السكربتات)، و`app.config.ts` (مع تجاهل التعليقات والمسافات)، و`plugins/`. أي فرق = فشل: «يلزم APK جديد». النسخ الأقدم على الإصدار نفسه تظهر كتحذيرات.
Before publishing, the workflow finds the newest installed build and diffs native inputs against HEAD; any difference fails. Older builds on the same runtime produce warnings.

لماذا ليس `@expo/fingerprint`؟ لا يوجد ملف قفل (lockfile) في `mobile/`، فكل تثبيت قد يحلّ إصدارات فرعية مختلفة ويغيّر البصمة دون أي تغيير منا. مقارنة git حتمية. **الحد:** لا ترى انجراف الإصدارات داخل النطاق نفسه (`^4.16.0`). الحل الدائم: إضافة `mobile/package-lock.json`.
Why not fingerprint: no lockfile, so fingerprints drift with every install. Limit: drift inside a semver range is invisible; committing a lockfile fixes it.

**عند تغيير الطبقة الأصلية / On a native change:** ارفع `version` في `app.config.ts` للتطبيق (مثلًا 1.0.1) ثم ابنِ APK جديدًا. بذلك تتوقف النسخ القديمة عن استقبال تحديثات لا تستطيع تشغيلها.
Bump `version`, then build a new APK; old binaries stop receiving updates they can't run.

**استثناء: حزمة أصلية جديدة يحرسها الكود / Exception: a native module the code guards.** إن كان الكود يعمل من دونها، لا ترفع `version`: ابنِ APK جديدًا ثم أعد تشغيل سير OTA. من ثبّت الجديد يأخذ الميزة، ومن لم يثبّته يستمر في استقبال التحديثات. مثال: `react-native-webview` في «مونترا للأعمال» (ديسمبر 2026): `builtInWebView()` في `apps/business/src/features/shared/guideNav.ts` يسأل عن الوحدة قبل تحميلها، ومن لا يملكها يرى صور الدليل بدل المجسم.
If the code works without the module, do not bump `version`: build the APK, then re-run the OTA workflow. Never `import` such a module at the top of a file: ask `TurboModuleRegistry.get` first, then `require` it.

قبل النشر أيضًا تُصدَّر الحزمة ويُتحقق من أنها تحمل `EXPO_PUBLIC_API_URL` الخاص بملف البناء في `eas.json` (لـ preview-prod: `https://api.montralift.com/api/v1`). / The bundle is exported first and checked for the profile's API URL.

## إضافة EXPO_TOKEN (مرة واحدة) / Add EXPO_TOKEN (once)

1. expo.dev ← صورة الحساب ← **Account settings** ← **Access tokens** ← **Create token** (الاسم: `github-actions`). انسخ الرمز (يظهر مرة واحدة).
2. GitHub ← المستودع ← **Settings** ← **Secrets and variables** ← **Actions** ← **New repository secret**: الاسم `EXPO_TOKEN`، القيمة الرمز المنسوخ.

دون الرمز: سير OTA عند الدفع إلى master يكتفي بملاحظة وينجح، والتشغيل اليدوي يعمل كتجربة (dry run) فقط، وسير APK يتخطى البناء بملاحظة.
Without it: push runs only post a notice, manual OTA runs become dry runs, the APK workflow skips with a notice.

## تشغيل OTA / Run an OTA update

- **تلقائيًا:** كل دمج في `master` يغيّر `mobile/**` أو `packages/**` ينشر التطبيقين على قناة `preview-prod` (Android).
- **يدويًا:** GitHub ← **Actions** ← **Mobile · OTA update** ← **Run workflow**: `app` (both/customer/business)، `channel` (`preview-prod`)، `message`، `dry_run` للتجربة دون نشر، و`base_sha` اختياري (commit النسخة المثبتة إن أردت تحديده يدويًا).
- **على الهاتف:** افتح التطبيق، أغلقه تمامًا، ثم افتحه مجددًا (يُنزَّل التحديث في الفتح الأول ويُطبَّق في الثاني).

## بناء APK مجانًا / Build an APK for free

GitHub ← **Actions** ← **Mobile · APK (local build)** ← **Run workflow** ← `app`. يبني ملف البناء `preview-prod` على خادم GitHub بمفاتيح التوقيع نفسها في EAS، فيُثبَّت فوق النسخة الحالية دون حذفها.
- رابط التنزيل في ملخص التشغيل (Summary) وفي **Releases** باسم `apk-<app>-<sha>`؛ يُفتح من الهاتف دون تسجيل دخول (المستودع عام). نسخة أيضًا في Artifacts (30 يومًا، تتطلب تسجيل الدخول).
- بعد تثبيته يصبح هو الأساس الذي يقارن به فحص OTA تلقائيًا.

## ملاحظات / Notes

- القناة والإصدار: النسختان المثبتتان (customer من `f24f89cc`، business من `427dd7b9`) على `preview-prod` و runtime `1.0.0`، فيصلهما OTA.
- روابط APK في EAS (`expo.dev/artifacts/...`) تنتهي بعد نحو 14 يومًا؛ روابط GitHub Releases لا تنتهي.
- iOS: لا توجد نسخة iOS مثبتة بعد، لذا المنصة الافتراضية Android. / No iOS binary yet; default platform is Android.
- الرجوع عن تحديث: شغّل OTA على commit سابق، أو من expo.dev ← Updates ← republish. / Roll back by republishing an earlier update.
