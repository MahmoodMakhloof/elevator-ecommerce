# Mobile UX/UI review — December 2026

Scope: the two Expo apps in `mobile/`, the customer app (`apps/customer`) and the business app (`apps/business`). The review uses Android-emulator screenshots taken against staging, in `docs/ux-review-2026-12/mobile/{customer,business}/`, and reads the source to find where each problem lives. Nothing was run or edited.

Ground rules for this review:

- **Same visual identity.** Every fix below stays inside the current design: same colours, font and components. The owner has already rejected one full redesign.
- **Staging data is thin.** Staging has few catalog items and no product photos, so empty grids and missing photos are not counted as app bugs.
- **The business app was seen signed out only.** Its gated screens are expected to show a login gate. Only the quality of those gates is judged.
- **Severity:** 🔴 blocks or seriously misleads a user, or breaks a business rule. 🟡 clear friction or inconsistency worth fixing before launch. 🟢 polish.

## Screenshot capture notes (not app bugs)

Several screenshots do not show what their filename says, because the capture script reached the wrong screen. These were not reported as findings:

| Screenshot(s) | What it actually shows |
|---|---|
| `03-search-*`, `04-store-home*`, `06-cart-empty`, `07-quote-request-form`, `10-guides` | the customer home screen |
| `04-category-list` | the tenders screen |
| `07-new-tender`, `07-technician-request` | the sign-in modal (this is correct gating for a guest) |
| business `02-join*`, `03-dashboard-inbox-gated`, `03-orders-gated`, `03-products-gated`, `03-account-gated` | the sign-in screen (the redirect is correct) |
| `05-product-top`, `05-product-scroll-*` | the Android launcher: the app was no longer in the foreground. See M-27. |

Not counted either:

- The customer status-bar clock looks clipped at the left edge. The business app's does not. This is most likely the emulator skin.
- Some frames show grey squares behind the FAB and buttons. This is most likely a press/ripple state caught mid-capture.

---

## Overall impression

### Customer app

The app is solid and feels close to launch-ready. The visual language is consistent and matches the website: navy and indigo, card surfaces and the same type scale. RTL is handled correctly everywhere: chevrons, back arrows, the tab order and text alignment. The reusable states are applied consistently across the app:

- `SignInPrompt` / `GuestGate`
- `EmptyState`
- `ErrorState`

The two strongest screens are:

- **The quick request form** (`07-new-request`): photo first, short fields and a clear send button.
- **The fault-codes tool** (`10-fault-codes`).

The **«الرسائل» tab** is also good: it is a real hub for the assistant, support tickets and notifications. It is more than the web version, which had to fall back to «الإشعارات».

The weak points are concentrated in a few places:

1. **The first 60 seconds.** The welcome screen pre-selects «فني مصاعد» and visually buries the skip link. On Android the keyboard hides the main button on every auth step.
2. **The animated tender demo on Home.** It shows named competing companies and has several rendering glitches.
3. **Guest dead ends.** Gates use one generic title everywhere, and the calculator and brands pages have empty states with no way forward.
4. **Copy that contradicts the managed-market rule.** Customer copy talks about «التجار», direct contact and numbers being shown to traders.

None of these needs a visual redesign. They are copy fixes, state fixes and a few layout fixes.

### Business app

Only the signed-out experience can be judged. The redirect logic is correct: every gated route lands on sign-in, and the not-found screen is fine. The sign-in screen is clean and has privacy, terms and delete-account links, which app stores require.

Three problems stand out:

1. **The tenders route.** It shows a raw `tenders/index` header and a red «حدث خطأ — انتهت الجلسة» error with only a retry button. That is the single worst screen in either app for a first-time supplier.
2. **No branding on sign-in.** The screen has no logo or brand mark.
3. **Copy that clashes with managed mode.** The sign-in copy promises that customers see the supplier's number once they accept contact, and it mixes «تاجر» and «مورّد».

The business app shares the customer app's phone-field and keyboard issues, because both use the same core components.

---

## Findings

| ID | App | Screen | Finding | Sev | Screenshot | Recommended fix (within current identity) | Likely source |
|---|---|---|---|---|---|---|---|
| M-01 | Customer | Welcome / role | The role picker opens with «فني مصاعد» already selected (`useState(... ?? 'TECHNICIAN')`), so most real customers (building owners and companies) continue as technicians without noticing. This changes their whole Home (TechHome). The «لاحقًا» skip link uses the low-contrast `onInkMuted` colour, and the decorative FloorsArt shaft (`position:absolute, end:-10, top:64`) is drawn over it in RTL. | 🔴 | `01-onboarding-role-selected.jpg`, `08-welcome-role.jpg`, `01-launch-first-screen.jpg` | Start with no role selected and disable «التالي» until one is chosen, or default to the customer role. Move FloorsArt out from under the skip link (smaller `end` offset, or `zIndex` below the link), and give «لاحقًا» `onInk` colour with at least a 44 pt hit area. Same issue as web W-10. | `apps/customer/app/(auth)/welcome.tsx` |
| M-02 | Both | Phone, OTP and email sign-in, register | On Android the primary button stays behind the soft keyboard. `KeyboardAvoidingView` uses `behavior={Platform.OS==='ios' ? 'padding' : undefined}`, which does nothing under SDK 58's mandatory edge-to-edge. The user has to close the keyboard to find «متابعة». | 🟡 | `01-onboarding-next-step.jpg`, `08-login-phone.jpg`, `08-login-email.jpg`, `08-register-email.jpg`, business `01-sign-in-phone-focused.jpg` | Use `behavior="padding"` on both platforms, or `react-native-keyboard-controller`'s `KeyboardStickyView` for the footer, so the button sits on top of the keyboard. | `apps/customer/src/features/onboarding/OnboardingLayout.tsx`, `apps/business/src/features/account/auth/AuthKit.tsx` |
| M-03 | Both | Phone field | The grey «EG +20» country prefix is top-aligned inside the taller phone field instead of filling its height. The wrapper `View` has no style in `mode="code"`, so the `embedded` style (`alignSelf:'stretch'`) has nothing to stretch against. | 🟡 | `08-login-phone.jpg`, `01-onboarding-next-step.jpg`, business `01-sign-in.jpg` | Give the wrapper `alignSelf:'stretch'` (or `height:'100%'`) in code mode as well, and centre the prefix text vertically. | `packages/core/src/ui/CountryPicker.tsx`, used at `apps/customer/app/(auth)/sign-in.tsx:250` and `apps/business/src/features/account/auth/AuthKit.tsx:141` |
| M-04 | Customer | Sign-in (returning user), email sign-in | The onboarding progress bar ("step 1 of 4") also appears when an existing user is only logging in, which suggests a long registration ahead. | 🟡 | `08-login-phone.jpg`, `08-login-email.jpg` | Show `StepProgress` only in the new-account flow, and hide it on plain sign-in. | `apps/customer/app/(auth)/sign-in.tsx`, `sign-in-email.tsx` (`step={{n:1,total}}`) |
| M-05 | Customer | Phone field | The label says «رقم الموبايل» but the placeholder says «رقم الهاتف». | 🟢 | `08-login-phone.jpg` | Use «رقم الموبايل» in both. | `apps/customer/i18n/ar/onboarding.ts` |
| M-06 | Customer | Sign-in terms line | The text renders «…الأحكام و سياسة الخصوصية» with a stray space after «و», because the string is assembled from pieces. | 🟢 | `08-login-phone.jpg` | Attach «و» to the following link text, or use a single interpolated string. | `apps/customer/app/(auth)/sign-in.tsx` (`account.signIn.and`) |
| M-07 | Customer | Home (scrolled) | When the user scrolls, content (greeting, bell, cards) slides under the translucent status bar icons and collides with them. | 🟡 | `02-home-scroll-1.jpg`, `02-home-scroll-2.jpg`, `02-home-bottom.jpg` | Add a solid or blurred status-bar backdrop equal to `insets.top`, in the hero colour, that stays fixed while scrolling. Alternatively, start the ScrollView below the inset. | `apps/customer/app/(tabs)/index.tsx` |
| M-08 | Customer | Home: animated tender demo | The «كيف تعمل المناقصة» demo shows named companies bidding and a «الفائز» winner. In managed-market mode the customer never sees suppliers, so this teaches the opposite of the product. It also repeats W-15 on the web. | 🟡 | `02-home-top.jpg`, `10-tenders.jpg` | Owner decision, tied to W-14 and W-15. Either replace the names with neutral labels («عرض 1 / 2 / 3» and «أفضل عرض») or hide the scene when managed mode is on. | `packages/core/src/motion/customerScenes.tsx` (TenderScene), `packages/core/src/i18n/common/ar.ts` (`motion.tender.cos`) |
| M-09 | Customer | Home: tender demo rendering | The demo has four rendering glitches. (1) The losing bid cards show an inner rectangle that clips the company names. This is likely Android elevation combined with an animated `opacity:0.5`. (2) The «الفائز» stamp overlaps «45 يومًا». (3) The «مثال توضيحي» pill covers the step-1 «النشر» circle. (4) The timer reads `00:00:00`. | 🟡 | `02-home-top.jpg`, `10-tenders.jpg` | (1) Animate opacity on the content inside the card, not on the elevated card. (2) Reserve a row for the stamp. (3) Move the pill above the stepper, or to the opposite corner. (4) Start the demo timer from a non-zero value. | `packages/core/src/motion/customerScenes.tsx` (~70–110), `packages/core/src/motion/parts.tsx` (Stage) |
| M-10 | Customer | Home, Shop, Account | The assistant FAB is a bare "sparkles" icon that reads as a star (favourites or rating) and has no label. It also floats over carousel content and, on Account, over the version label. | 🟡 | `02-home-top.jpg`, `02-home-bottom.jpg`, `09-tab-account-scrolled.jpg` | Turn it into an extended FAB with the short label «المساعد» (or «اسأل مونترا»), or use a chat-bubble icon. Add bottom padding equal to the FAB height plus margin on screens where it is mounted. | `apps/customer/src/components/AssistantFab.tsx` |
| M-11 | Customer ↔ Web | Tab bar | The app's 4th tab is «الرسائل», while the web renamed it to «الإشعارات» (W-08). In the app the tab really is an inbox (assistant, support tickets, notifications), so its name is accurate. The web's tab is the one that is narrower. | 🟡 | `09-tab-messages.jpg`, `09-notifications.jpg` | Keep «الرسائل» in the app. When the web gains the same hub, align the web back to «الرسائل». Until then, record the difference as intentional in UX_IA. Owner decision. | `apps/customer/app/(tabs)/_layout.tsx`, `apps/customer/i18n/ar/nav.ts` (`tabs.inbox`) |
| M-12 | Customer | Tab bar: «اطلب» | When the raised «اطلب» tab is active, nothing shows it is selected. The other tabs change colour, but this one does not. | 🟢 | `09-tab-need.jpg` | Give the CallTabButton an active state, such as a ring or a tinted label. | `apps/customer/app/(tabs)/_layout.tsx` (CallTabButton) |
| M-13 | Customer | Guest gates | `SignInPrompt` falls back to «سجّل الدخول لمتابعة طلباتك» on screens that have nothing to do with requests: favourites, checkout, chat, charges, invite, profile. | 🟡 | `06-favorites.jpg`, `06-checkout-empty.jpg` | Pass a context title at each call site, for example «سجّل الدخول لحفظ المفضلة» or «سجّل الدخول لإتمام الشراء». Change the default to a neutral «سجّل الدخول للمتابعة». | `apps/customer/i18n/ar/nav.ts:77`, `apps/customer/src/components/SignInPrompt.tsx`, call sites in `app/chat/*`, `app/charges/*`, `app/invite.tsx`, `app/settings/profile.tsx`, favourites, checkout |
| M-14 | Customer | «طلباتي» tab (guest) | A guest sees only the login gate. There is no way to start the action the tab is about. | 🟡 | `09-tab-orders.jpg` | Add a secondary «اطلب عرض سعر» button under the gate that opens the «اطلب» flow, which already allows a guest to start. | `apps/customer/app/(tabs)/orders.tsx` (gate branch) |
| M-15 | Customer | Gates layout | Three layout problems on gated screens. (1) On Tenders, the screen's «مناقصة جديدة» and the gate's «تسجيل الدخول» are both primary buttons. (2) On Projects, the gate is placed at the bottom of the page. (3) Gate content is centred far below the header, leaving a large empty band. | 🟢 | `10-tenders.jpg`, `10-projects.jpg`, `09-store-orders.jpg` | Keep a single primary button per screen and make the other one secondary. Anchor gate content about one third from the top. | `apps/customer/src/components/SignInPrompt.tsx`, `GuestGate`, tenders and projects screens |
| M-16 | Customer | Calculator, Brands | Both are dead ends. The calculator heading is «الحاسبة غير متاحة الآن.» (with a trailing full stop) and has no next step. Brands shows «لا توجد ماركات» with the generic «سيظهر المحتوى هنا عند توفره.». | 🟡 | `10-calculator.jpg`, `04-brands.jpg` | Add a fallback button to each: calculator → «اطلب عرض سعر» or «كلّمنا»; brands → «تصفح الأقسام». Remove the full stop from the heading. Write one specific hint per screen instead of the generic one. | `apps/customer/i18n/ar/projects.ts:572`, `packages/core/src/i18n/common/ar.ts:75`, brands and calculator screens |
| M-17 | Customer | New request form | The «من المعرض» chip overlaps the dashed upload border, the same as W-26 on the web. | 🟢 | `07-new-request.jpg` | Add inner padding to the dropzone, or move the chips below the border. | `apps/customer` quick-request photo picker (journey feature) |
| M-18 | Customer (+Business) | Copy across flows | The customer copy still describes an open marketplace. This conflicts with the managed-market invariant ("customers never see suppliers"), and the glossary prefers «المورّد». Examples: «الدولة تحدد التجار الذين يرون طلباتك» (onboarding.ts:24), «رقمك لا يظهر لأي تاجر إلا إذا اخترت أنت التواصل معه» (onboarding.ts:26), «أرسل لتجار {place}» (journey.ts:22), «وتصلك أسعار التجار» (need.ts:10), «يظهر للتجار مخفياً…» (market.ts:97), home.ts:8/19/25, and on services «تتعامل معهم مباشرة… / تواصل مباشرة» (services.ts:45/48). | 🟡 | `07-new-request-scrolled.jpg`, `01-onboarding-next-step.jpg`, `09-tab-need.jpg` | Owner decision, open in MONTRA_DESIGN_SYSTEM §12 line 312. Recommended: «أرسل الطلب لمونترا» / «تصلك أفضل الأسعار من مونترا» and «رقمك لا يظهر لأي جهة خارج مونترا». Keep the direct-contact wording only where requests are not managed, since `data.managed` is already per request. Same family as W-14 and W-24. | `apps/customer/i18n/ar/{onboarding,journey,need,market,home,services}.ts` |
| M-19 | Customer | Live request status | The plural is wrong: «وصل طلبك إلى {n} تاجر» reads «إلى 5 تاجر». | 🟢 | n/a (seen in code) | Use the core plural helper (one/two/few/many), as `units.days` already does. Also replace «تاجر» per M-18. | `packages/core/src/i18n/common/ar.ts` (`live.reachedTraders`) |
| M-20 | Customer | Copy | Tanween is written two ways: اقتراحاً، قصيراً، تلقائياً and also سعرًا، واحدًا، تلقائيًا. | 🟢 | `07-new-request.jpg`, `07-new-request-scrolled.jpg` | Pick one style (the glossary uses «ـًا») and normalise it with a find-and-replace on `اً`. | `apps/customer/i18n/ar/*.ts` |
| M-21 | Customer | Request sending state | «بنوصّل طلبك للتجار دلوقتي» is colloquial, while the rest of the app uses professional Arabic (W-25). | 🟢 | n/a (seen in code) | «جارٍ إرسال طلبك…» | `apps/customer/i18n/ar/market.ts:182` |
| M-22 | Customer | Projects | One screen uses four names for the same thing: «المشروعات / مشروعات المصاعد / مشاريع منفّذة / تصفح المشاريع». «Excel» is left in English. | 🟢 | `10-projects.jpg` | Use «المشروعات» throughout. Write «ملف Excel» or «جدول إكسل» to match the web. | `apps/customer/i18n/ar/projects.ts` |
| M-23 | Customer | Technicians | Four problems. (1) Filters take up the whole first screen, the same as W-29 on the web. (2) A second input has only the placeholder «مثل Kone أو Otis» and no label. (3) Three similar buttons compete: «اطلب تركيبًا / اطلب صيانة / اطلب فني». (4) «معدل الرد %0» is shown when there is no data. | 🟡 | `10-technicians.jpg` | (1) Collapse the filters into a single «تصفية» row or sheet. (2) Add the label «الماركة». (3) Keep one primary button («اطلب فني») with type chips inside the flow. (4) Hide the response-rate stat until it has data. | `apps/customer/app/technicians/*`, `apps/customer/i18n/ar/services.ts` |
| M-24 | Customer | Country / language settings | The country list does not mark the current choice with a checkmark, while the language list does. Some stack screens use a back arrow and others a chevron. | 🟢 | `01-country.jpg`, `01-language.jpg` | Reuse the language screen's selected-row style. Use one back icon across all stack headers. | `apps/customer/app/settings/country*`, shared header options |
| M-25 | Customer | Messages / Account | «تذاكر الدعم» appears both in the Messages hub and in Account. This is acceptable as a shortcut, but the two entries are worded and iconed differently. | 🟢 | `09-tab-messages.jpg`, `09-tab-account.jpg` | Use the same label and icon in both places. | `apps/customer/app/(tabs)/inbox.tsx`, `apps/customer/app/(tabs)/account.tsx` |
| M-26 | Customer ↔ Web | Store orders | The gate subtitle repeats the gate title. The screen is called «طلبات الشراء» here but has a different name on the web. | 🟢 | `09-store-orders.jpg` | Write a distinct subtitle. Align the name with the web's term and the glossary. | `apps/customer/i18n/ar/store.ts:13/40` |
| M-27 | Customer | Product detail | All three `05-product-*` captures show the Android launcher. The app left the foreground on the way to a product page. This could be a crash, or the capture script pressing Home. | 🟡 (verify) | `05-product-top.jpg`, `05-product-scroll-1.jpg` | Open a product on staging and check `adb logcat` for a JS or native crash. Fix it if it reproduces. Not asserted as a bug. | `apps/customer/app/shop/item/[id].tsx` (or equivalent product route) |
| M-28 | Customer | Used market, technicians | Staging shows test data in English: «Audit used motor», «مصر · Cairo» and «فني تجربة». This is a data issue, not a UI issue, but the city name suggests the location label prints a raw English value. | 🟢 | `10-used-market.jpg`, `10-technicians.jpg` | Clear test data before launch (data is disposable). Check that city labels go through the Arabic city map. | used-market card location formatter |
| M-29 | Customer | Home (guest technician) | The guest Home is thin: three quick actions, a verify banner and the carousel. There is no search entry, even though search is how most visitors start. | 🟢 | `02-home-top.jpg`, `02-home-bottom.jpg` | Add the existing search field (or a search pill linking to Shop search) under the greeting. | `apps/customer/app/(tabs)/index.tsx` (TechHome / CustomerHome) |
| M-30 | Business | Tenders (guest / deep link) | The header shows the raw route name `tenders/index`, because `Stack.Screen` is rendered after the early `ErrorState` return (line 67 vs 71) and the root layout does not register the screen. The body is a red «حدث خطأ — انتهت الجلسة. سجّل الدخول مرة أخرى.» with only «إعادة المحاولة», which can never succeed for a guest. | 🔴 | business `03-tenders-rfq-gated.jpg` | Move `<Stack.Screen options={{title}}/>` above the early returns, or register the title in `_layout.tsx`. For an unauthenticated user, redirect to sign-in as the other gated routes do. Also teach `ErrorState` to show a «تسجيل الدخول» button when the error is 401, keeping «إعادة المحاولة» for other errors. | `apps/business/app/tenders/index.tsx:67-71`, `apps/business/app/_layout.tsx`, `packages/core/src/ui/ErrorState.tsx:38`, `packages/core/src/.../errors.ts:12` |
| M-31 | Business | Sign-in | The screen has no logo or brand mark, so it could belong to any app. The line «لا يرى العملاء رقمك إلا حين تقبل التواصل معهم» promises suppliers direct customer contact, which managed mode does not give them. | 🟡 | business `01-sign-in.jpg`, `01-sign-in-scrolled.jpg`, `01-launch.jpg` | Add the existing Montra wordmark above the title. Rewrite the line along the lines of «رقمك لا يظهر للعملاء؛ مونترا تدير التواصل». Owner decision, together with M-18. | `apps/business/i18n/ar/nav.ts:29`, `apps/business/src/features/account/auth/AuthKit.tsx` |
| M-32 | Business | Sign-in / unsupported account | The app's own terms disagree. Sign-in says «كتاجر» while the unsupported-account screen says «كمورد». The app is called both «تطبيق مونترا» and «مونترا للأعمال». The unsupported screen's text is long for its single message. | 🟢 | business `01-sign-in.jpg`, `03-unsupported-account.jpg` | Use «مورّد» and «مونترا للأعمال» consistently. Cut the unsupported text to two lines plus the button that switches to the customer app. | `apps/business/i18n/ar/*.ts` |

### Severity count

| Severity | Count | IDs |
|---|---|---|
| 🔴 | 2 | M-01, M-30 |
| 🟡 | 15 | M-02, M-03, M-04, M-07, M-08, M-09, M-10, M-11, M-13, M-14, M-16, M-18, M-23, M-27 (verify), M-31 |
| 🟢 | 15 | M-05, M-06, M-12, M-15, M-17, M-19, M-20, M-21, M-22, M-24, M-25, M-26, M-28, M-29, M-32 |
| **Total** | **32** | 24 customer app, 3 business app (M-30, M-31, M-32), 5 shared or cross-platform (M-02, M-03, M-18, M-11 and M-26 vs web) |

---

## What works well (keep it)

- **RTL is correct throughout.** The tab order, back arrows, chevrons, text alignment and number placement are all right. No mirrored-icon bugs were seen.
- **Shared states are applied consistently.** The empty, gate and error components look the same everywhere, so fixing M-13 and M-16 is mostly a copy change.
- **The quick request form** (`07-new-request`): photo first, few fields, honest «30 ثانية» framing and a clear primary button. This is the best screen in the app.
- **The «ماذا تحتاج؟» wizard** opens with «سؤالان فقط». That sets expectations well.
- **WhatsApp OTP** with a short explanation lowers sign-up friction for Egyptian users.
- **The «الرسائل» hub** (assistant, support, notifications) is a real inbox. It is closer to the UX_IA intent than the web currently is.
- **The fault-codes tool** (`10-fault-codes`) is clean, quick and useful without signing in.
- **The used market list** is readable and well structured, apart from the test data.
- **Business-app guarding works.** Every gated route redirects to sign-in, and the 404 screen is friendly.
- **Store compliance is in place.** Business sign-in carries the privacy, terms and delete-account links.
- **i18n foundations exist.** `packages/core` already has a plural helper, so M-19 is a small fix.

---

## Top 10 priority fixes

1. **M-30: business tenders screen.** Register the header title, redirect guests to sign-in, and add a sign-in button to `ErrorState` for 401 errors.
2. **M-01: welcome screen.** Do not pre-select «فني مصاعد», and make «لاحقًا» visible and tappable (move FloorsArt off it).
3. **M-02: keyboard hides the primary button on Android** in both apps' auth flows (`KeyboardAvoidingView` behaviour).
4. **M-18 + M-31 + M-08: managed-market copy.** Remove «التجار», «direct contact» and named bidding companies from customer and supplier copy (owner decision; same family as W-14, W-15 and W-24).
5. **M-03: phone-field country prefix** misaligned in both apps (one fix in `CountryPicker`).
6. **M-13 + M-14: guest gates.** Use context-specific titles, and give the «طلباتي» gate a «اطلب عرض سعر» button.
7. **M-16: dead-end empty states.** The calculator and brands screens need a fallback button and specific copy.
8. **M-09 + M-07: Home polish.** Fix the tender-demo glitches (clipping, stamp overlap, pill covering step 1, 00:00:00) and the status-bar overlap when scrolling.
9. **M-10 + M-11: navigation clarity.** Label the assistant FAB and keep it off content. Decide on «الرسائل» vs «الإشعارات» across app and web.
10. **Copy pass: M-19, M-20, M-21, M-22, M-05, M-06, M-32.** Covers the plural «{n} تاجر», tanween style, colloquial strings, «المشروعات» naming, the phone label, the «و سياسة» spacing, and «مورّد» / «مونترا للأعمال».

Also verify **M-27**, where the app left the foreground on the way to a product page, before launch.
