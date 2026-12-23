# Montra Design System (single source)

Status: the one normative design document for every Montra surface. It replaces `docs/DESIGN_SYSTEM.md`, `docs/DESIGN_PREMIUM.md`, `frontend-client/MONTRA_DESIGN_SYSTEM.md`, `MONTRA_REDESIGN_CONTRACT.md` and `docs/UX_GLOSSARY.md` (each is now a short pointer to this file). Admin page-building rules stay in `frontend-admin/ADMIN_DESIGN_SYSTEM.md` and are the **admin density profile** (section 9).

**Precedence:** the live values in `frontend-client/app/globals.css` (and the shared base tokens in `packages/tokens`) win over any prose here. If the two disagree, the code is right and this file has a bug: fix the file. The identity ("v2 الهوية الموحّدة") was approved by the owner on 2026-12-05. The Oct 2026 "Architectural Blue" restyle was rejected live and rolled back: do not restyle the customer site; evolve inside this system and preview small first.

Contents: 1 Identity and density · 2 Token sources · 3 Colour · 4 Type · 5 Shape, depth, spacing · 6 Digits and numbers · 7 Components and signature elements · 8 Arabic, RTL and i18n · 9 Admin and trader profiles · 10 Premium rules ق١–ق١٢ · 11 Pre-delivery checklist · 12 Naming and terminology (glossary) · 13 Motion · 14 Scope rules · 15 Known gaps

---

## 1. Identity and density

One identity for every surface, with a different density per audience:

| Audience | Density |
|---|---|
| Technician (first priority) | Practical: big buttons, request by photo/voice in one tap, less text |
| Company | Organised: multiple lines, team, tenders, contracts |
| Customer | Calm and guided: reassured step by step, with illustrations |
| Trader and factory (trader portal), admin | Dense: fast-reply inbox, tables, numbers |

Principles: ink navy for structure, **action blue** for actions/links/selection only, **signal amber** only for "needs attention now" (its text is always ink). Flat surfaces on `#F3F4F7`, hairline borders, almost no shadows, no gradients (except the cabin light in illustrations). Restraint over decoration: the litmus test is "would this look at home on Stripe, Linear or a premium industrial OEM site".

## 2. Token sources (where values live)

| What | Where | Rule |
|---|---|---|
| Base tokens shared by customer, trader and admin web apps (77 light + 60 dark custom properties: palette, logo fills, status colours, radii, neutral shadows, motion) | `packages/tokens/tokens.json` is the source. `node scripts/build-tokens.mjs` builds `packages/tokens/tokens.css` and `tokens.ts` (TS object `tokens`). `node scripts/sync-shared.mjs` copies the CSS to `frontend-{client,trader,admin}/app/tokens.generated.css`, imported first by each `app/globals.css`. | Edit the JSON, rebuild, sync, commit all. CI fails on drift (`build-tokens.mjs --check`, `sync-shared.mjs --check`). Never edit a `*.generated.*` file. |
| Per-app differences that are real today (e.g. the customer app's `--shadow-1..3`, `--shadow-focus`, `--shadow-call`, `--radius-2xl`, `--bottom-nav-h`, `--page-bar-h`, `--header-h`; the trader's softer shadows; admin's `--qr-surface`, `--warning-text`) | Each app's own `app/globals.css`, declared **after** the import so they win. | Do not move one into the shared set unless the three values are made identical on purpose (that is a visual change: preview it). |
| Tailwind theme mapping (`@theme inline`, `--color-*`, `--font-sans`) | Each app's `globals.css` | Per app (different extras). |
| Mobile (customer + business apps) | `mobile/packages/core/src/ui/theme.ts` (hex, different structure) and `mobile/apps/business/.../dense/tokens.ts` | Hand-synced today; the TS object in `packages/tokens/tokens.ts` is HSL channels, so switching mobile to it is not a pure value swap (hex rounding, renamed keys). Follow-up, see section 15. |
| ERP (separate repo `montra-erp`) | its own CSS + Dart theme | Frozen on the pre-v2 system. Re-tokening is a separate task in that repo. |

Never hard-code hex in components, including Tailwind arbitrary values such as `fill-[#0A7BE8]`: `scripts/ci/check-ui-tokens.mjs` fails on it.

## 3. Colour (light values; dark values are in `tokens.json`)

All tokens are HSL channels without the `hsl()` wrapper so opacity modifiers work (`bg-primary/10`). Use the Tailwind utility (`bg-action`, `text-muted-foreground`, `border-border`), never the hex. Rules for bare elements (`*`, `a`, `button`…) in `globals.css` go inside `@layer base`: a rule outside a layer beats every utility, which is how all coloured borders were grey until 2026-12-23.

| Token (utility) | Hex | Use |
|---|---|---|
| `ink` | `#0B1B3A` | Structure: headings, dark top bars, primary text. Dark mode keeps the navy |
| `ink-2` / `ink-3` | `#17305A` / `#2A4472` | Surfaces and wells on navy |
| `on-ink-muted` / `on-ink-faint` / `on-ink-line` | `#AFC0D8` / `#7F93B3` / `#3A5578` | Secondary text, placeholders, rings on navy |
| `action` (= `primary` = `electric` = `ring`) | `#0A6FD8` | Primary buttons, links, selection only. The v1 names are aliases of this value |
| `action-hover` / `action-text` | `#0A5FC2` | Hover; link text on white |
| `action-soft` (= `accent`) | `#E7F0FB` | Selected / verified wash |
| `action-on-ink` | `#85B8F5` | Link blue legible on navy |
| `signal` | `#F5A524` | Attention now only (new offers, current floor, PRO). Text on it is always ink; never text on white |
| `signal-soft` / `signal-soft-foreground` / `signal-strong` | `#FFF3DC` / `#7A4A00` / `#B26B00` | Quiet alerts; amber numbers on white (large only) |
| `background` | `#F3F4F7` | App background |
| `card`, `popover` | `#FFFFFF` | Cards, menus |
| `surface` / `surface-raised` / `muted` / `divider` | `#EEF0F4` / `#E9ECF1` / `#EEF0F4` / `#EEF0F4` | Recessed bands, list separators |
| `well` (`surface-sunken`) | `#E9ECF1` | Image placeholders |
| `border` / `border-strong` (= `input`) | `#E1E4EB` / `#C9D1DE` | Card hairlines / fields and secondary buttons |
| `text-muted` (= `muted-foreground`) | `#46546B` | Secondary text, >= 4.5:1 on white |
| `text-subtle` / `text-faint` | `#5D6A80` / `#7A869A` | Inactive tab labels / dates and meta (12px+ only) |
| `success` / `success-soft` | `#14652F` / `#E6F4EA` | Paid, delivered, approved, in stock |
| `warning` / `warning-soft` | `#7A4A00` / `#FFF3DC` | Pending, processing |
| `destructive` (`danger`) / `-soft` | `#A12828` / `#FDECEC` | Errors, cancelled, rejected |
| `info` / `info-soft` | `#0A5FC2` / `#E7F0FB` | Informational |
| `scrim` | `#0B1B3A` | Fixed dark wash for text over photography (both themes) |

Logo colours (`MontraLogo`): the brand mark uses its own fills, exposed as tokens `--logo-wing` (`#0A7BE8`, dark `#4FA8FF`) and `--logo-shaft` (`#0A3F8F`, dark `#1F74DB`) / utilities `fill-logo-wing`, `fill-logo-shaft`. The logo blue is deliberately not the action blue (the action blue is AA-safe on white).

Status mapping, used consistently for orders, returns, payments: `success` paid/delivered/completed/approved/in-stock; `warning` pending/processing/awaiting/shipped; `info` submitted/info-only; `destructive` cancelled/failed/rejected/out-of-stock.

Dark mode: class-based (`html.dark`; storage keys `montra-theme`, `montra-trader-theme`, `montra-admin-theme`). The tokens flip themselves: never write `dark:` colour overrides for them (only rare structural tweaks).

Token-use bans (enforced in CI): raw palette classes (`slate-*`, `gray-*`, `blue-*`...), `bg-white`, hex in Tailwind arbitrary values, `bg-gradient-*`, off-grid spacing, text under 12px, `rounded-3xl`.

## 4. Type

- **Tajawal** (400/500/700/800) for Arabic and Latin on web (`next/font`, `--font-tajawal`) and mobile (bundled TTFs). Owner decision, replacing IBM Plex Sans Arabic: do not reopen unless the owner asks.
- Tajawal has no 600: `font-semibold` is mapped to **500** (`--font-weight-semibold: 500`), and a real 700 is for titles and prices only (rule ق٥).
- Numbers and prices: same face with `font-variant-numeric: tabular-nums`; a price is written `direction: ltr`.
- Sizes: screen title 22–28/700, section title 16/700, body 14–15, secondary 12–13. No body text under 14, no text under 12.
- Line height for Arabic: >= 1.6 for text, 1.35 for headings.

## 5. Shape, depth, spacing

- **Radii (only these):** badge 6 · thumbnail 8 · **button and field 12** (`--radius`, bare `rounded`, `rounded-md`) · **card 16** (`rounded-lg`) · hero 20 (`rounded-xl`) · sheet 24 (`rounded-sheet`) · round (`rounded-full`). `rounded-3xl` is banned.
- **Depth, three layers:** cards `shadow-1` with no visible border; hero, bottom bar and floating buttons `shadow-2`; sheets and dialogs `shadow-3`. Border for fields, tables and dividers only. A card has a shadow or a border, never both; no card inside a card. Also available: `shadow-xs/sm/md/lg`, `shadow-primary`, `shadow-signal`, `shadow-focus`. Never `shadow-2xl`.
- **Spacing scale:** 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48. No 10, 14, 18 (`p-1.5/2.5/3.5` are banned). Card padding 16, gap between cards 12, between sections 24, screen padding 16 (20 on calm screens).
- Touch targets >= 44x44 (row buttons are 40 high with an invisible 44 hit area, class `hit-44`). Primary buttons 48–54 high.
- Icons: **Lucide only**, stroke **1.75**, 20px in rows and 24px in bars, no emoji, no characters as icons (use `Star`, not "★"), no hand-drawn paths. Icon with text in navigation; icon alone only for the universal (back, close, search) with `aria-label`.

## 6. Digits and numbers

**One rule for every Montra surface that ships today (marketplace web, trader, admin, mobile): Latin digits 0-9** for prices, ratings, counters, times and dates, tabular and LTR for prices. The web formatter is `INTL_LOCALE.ar = "ar-EG-u-nu-latn"` in `frontend-client/lib/utils.ts`. Price: `4,150` bold then «ج.م» 12px `text-muted`. Rating: star icon + `4.8` + `(31)`.

The old glossary line "Arabic numbers are written as they are" is removed: it contradicted this rule.

**ERP exception (to be removed later):** the ERP landing/app copy (`montra-erp`, `apps/web/src/messages/ar.json`) still uses Arabic-Indic digits in about 65 lines. This is a known gap to normalise in the ERP repo, not a second rule. Digit-normalisers and tests that handle Arabic-Indic input are legitimate (they parse what users type).

## 7. Components and signature elements

Primitives (customer web, `@/components/ui`; trader and admin have their own copies and the admin kit in `components/admin`): `Button` (variants `default | electric | ink | secondary | outline | ghost | link | destructive | success`; sizes `sm | default | lg | xl | cta | icon`; `default` and `electric` are the same action blue today), `Card` (shadow-1, transparent border; an explicit coloured border removes the shadow), `Badge`, `Input`/`Select`/`Textarea`/`Checkbox`/`RadioGroup`/`Tabs`/`Dialog`/`Skeleton`, `SectionHeader`, `Stat`, `EmptyState`, `ErrorState`, `PageHeader`. Compose pages from them; keep their public props backward compatible; do not fork `ProductCard`.

Every data view has three states: loading (skeleton shaped like the content, no spinner as the primary state), empty (icon in an `action-soft` circle, heading, muted line, primary action) and error (quiet `destructive-soft` panel with retry).

Signature elements (ownable, keep):
1. **FloorIndicator** (`frontend-client/components/v2/FloorIndicator.tsx`): order/deal/cabin status as numbered floors (Latin digits). Done = `action` circle with white text; current = `signal` with ink text and glow `0 0 0 3px rgba(245,165,36,.25), 0 0 12px rgba(245,165,36,.45)`; upcoming = grey (`#E1E4EB` on white, ring `#3A5578` on navy). Open-market stages: request, offers, contact, deal, rating.
2. **CallButton:** the middle "اطلب" tab in the mobile bottom bar: 50px `action` circle raised 24px with a 4px white ring; opens "ماذا تحتاج؟".
3. **Badges:** `signal` (new / needs reply), ink + signal (PRO), `action-soft` (verified), `success-soft`, `danger-soft`; radius 6–8.

Customer mobile bottom bar: الرئيسية · طلباتي · **اطلب** · الرسائل · حسابي.

Working-screen patterns (approved December 2026; they decide the layout of every list and form):
1. **The list starts on the first screen.** Above it: one search field, one row of chips, the other filters in a sheet. An explanation or an illustrated scene shows only when the list is empty. Numbers about the list are one strip of one card, never a grid of tiles.
2. **What waits for the user comes first**, then the numbers, then discovery (Home, «طلباتي», «الصندوق», the portal home).
3. **One row pattern:** rows touch inside one white card (`first` / `last` round its corners): photo or icon, title, one or two muted lines, then the answer at the end — a small outlined action («سعّر»), a price, or a chevron. The whole row opens the item.
4. **The primary action is pinned at the bottom** when the content scrolls: `Screen footer` in the apps, `PayBar` (total beside the button) in the cart and checkout of both. Secondary actions inside a card use the quiet button (`soft` in the apps: `action-soft` fill, `action-text` label).
5. **Nothing floats over a list on phones.** The assistant sits beside the search field, in «الرسائل», or in the portal's top bar.
6. **Ask once.** Saved answers (address, phone) are a card with «تغيير»; the empty form opens only when there is nothing saved.

Images and illustrations: no grey placeholder boxes in a final design. Product photos 1:1 **on white in both themes** (`photo` in the apps' theme; a parts photo has a white background of its own) with the part filling 70–80% of the frame; several photos are swiped, with «1 / 5» in a corner; people (traders, technicians) in circles, initial on `action-soft` when missing; illustrations (customer only) flat, identity colours, 1.5 stroke, no faces. Reserve image dimensions (no layout jump); fade in 200ms.

## 8. Arabic, RTL and i18n (non-negotiable)

- The customer site is Arabic-first (default `ar`, `<html lang dir>` static Arabic), English via toggle. Get strings from `useI18n()` (`@/lib/i18n`); do not hard-code user-facing strings; do not add keys to the shared `translations.ts` from page work (use the file-local ternary).
- Logical properties only for anything that must flip: `ms-*/me-*`, `ps-*/pe-*`, `start-*/end-*`, or `ltr:`/`rtl:` pairs. No bare `ml-/mr-/left-/right-`. Directional icons (arrows, chevrons) flip (`rtl:rotate-180`).
- The admin is Arabic-only RTL; the trader portal is bilingual.
- Use `formatCurrency` from `@/lib/utils` for money.
- Voice: product UI and public pages are **simple Modern Standard Arabic** (rules in section 12). WhatsApp, social and sales one-pagers (`docs/MARKETING_PILLARS.md`) may use Egyptian colloquial, with the same key terms (موثّق، عرض سعر، مناقصة). One reassurance sentence per screen; no exclamation marks.

## 9. Admin and trader profiles (density)

- **Trader portal** (suppliers and cabin factories): same tokens, dense layout (tables, numbers, fast-reply inbox). Its source copy of the tokens is the shared `tokens.generated.css` plus its own `globals.css`.
- **Admin:** the page-building rules are in `frontend-admin/ADMIN_DESIGN_SYSTEM.md` (kit in `components/admin`, status tones, page anatomy, banned patterns, wording `frontend-admin/GLOSSARY.md`). That file is the admin density profile and links here for tokens: it must not restate token values. "Electric" is an alias of action blue: at most one main CTA per page.
- The ERP's dense geometry (6px radii, bordered cards) is a legitimate density profile; its colour and type values should converge on this file (separate repo, follow-up).

## 10. Premium rules ق١–ق١٢ (binding)

The premium idea is more discipline, not more decoration: one hero element per screen, fixed spacing, tidy numbers, real photos, motion that means something. The rules below are in Arabic because they are quoted by id (ق٣, ق٦...) in code comments and CI messages.



### ق١. بطل واحد في كل شاشة
- كل شاشة لها **عنصر واحد** يأخذ العين أولًا: السعر في تفاصيل العرض، زر الكاميرا في رئيسية الفني، السؤال في شاشات العميل.
- البطل يتميز بواحدة فقط: الحجم، أو سطح `ink`، أو الارتفاع (ظل). لا يجمع الثلاثة.
- **زر أساسي واحد** (`action` ممتلئ). أي فعل ثانٍ يكون ثانويًا أو نصيًا.
- اختبار التغميض: غمّض عينيك نصف تغميضة. إن لم يبرز عنصر واحد، الشاشة مرفوضة.

### ق٢. العمق: ثلاث طبقات فقط
| الطبقة | الشكل | الاستخدام |
|---|---|---|
| ٠ الأرضية | `bg` | الخلفية |
| ١ السطح | `card` + `shadow-1`، **بلا حد** | الكروت والقوائم |
| ٢ المرفوع | `card` + `shadow-2` | البطل، الشريط السفلي، الأزرار العائمة |
| ٣ العائم | `card` + `shadow-3` | الشيت والنوافذ |

- **حد أو ظل، لا الاثنان.** الحد (`border`) يبقى للحقول والجداول والفواصل داخل الكرت فقط.
- لا كرت داخل كرت. الداخل يُفصل بفاصل `divider` أو بمسافة.
- سطح `ink` (الكحلي) لا يتجاوز ثلث الشاشة، ومرة واحدة في الشاشة.

### ق٣. شبكة صارمة
- المسافات من هذا السلّم فقط: **4، 8، 12، 16، 20، 24، 32، 48**. ممنوع 10 و14 و18.
- حشو الكرت 16. بين الكروت 12. بين الأقسام 24. حشو الشاشة 16 (20 في الشاشات الهادئة).
- الزوايا من هذه القيم فقط: شارة 6 · صورة مصغّرة 8 · **زر وحقل 12** · **كرت 16** · بطل 20 · شيت 24 · دائري.
- العناصر المتجاورة تتحاذى على نفس الخطوط. الأسعار في أي قائمة تقع على خط رأسي واحد.

### ق٤. ميزانية اللون
- **الكهرماني:** عنصران كحد أقصى في الشاشة، وواحد منهما فقط ممتلئ. شارة PRO تُحسب.
- **الأزرق الممتلئ:** الزر الأساسي + الطوابق المكتملة فقط.
- لا تُحسب ضمن الميزانية: نجوم التقييم، وألوان الرسومات التوضيحية.
- 90% من أي شاشة: `bg` و`card` و`ink` ودرجات النص. اللون استثناء.
- لا تدرّجات لونية، إلا ضوء الكابينة في الرسومات.

### ق٥. الخط: ثلاثة مستويات في الشاشة
- في أي شاشة: عنوان واحد (22–26/700)، نص أساسي (15/400 أو 600)، ثانوي (13/400). الرابع استثناء للسعر البطل.
- **700 للعنوان والسعر فقط.** أسماء الصفوف 600. الباقي 400–500.
- ارتفاع السطر للعربي ≥ 1.6 للنص و1.35 للعناوين. لا سطر أطول من 38 حرفًا على الموبايل.
- لا نص أقل من 12، ولا نص أساسي أقل من 14.

### ق٦. الأرقام
- **نظام أرقام واحد في الواجهة كلها: الأرقام اللاتينية (0–9)** للأسعار والتقييمات والعدّادات والأوقات. تُقرأ أسرع، تتحاذى جدوليًا، وتطابق ما يكتبه التجار.
- السعر: `4,150` بوزن 700، ثم «ج.م» بحجم 12 ولون `text-muted`، دائمًا LTR و`tabular-nums`.
- التقييم: أيقونة نجمة + `4.8` + `(31)`.
- النسب والفروق: لون `success` للأقل سعرًا، ولا أحمر للأغلى.

### ق٧. الصور والرسومات
- **ممنوع أي مربع رمادي بنص** في تصميم نهائي. صورة حقيقية، أو رسمة من الهوية، أو أيقونة فئة على `surface-sunken`.
- صور القطع: مربعة 1:1، خلفية فاتحة محايدة، القطعة تملأ 70–80% من الإطار، زاوية 8. صورة العميل تُقصّ تلقائيًا للمربع.
- صور التجار والفنيين: دائرة، وعند غيابها الحرف الأول على `action-soft`.
- الرسومات (للعميل فقط): نفس أسلوب رسمة باب المصعد المعتمدة — مسطحة، ألوان الهوية، خط 1.5، بلا وجوه.
- تحميل الصورة: `surface-sunken` ثم ظهور تدريجي 200ms. لا قفزات في التخطيط (أبعاد محجوزة مسبقًا).

### ق٨. الأيقونات
- مكتبة واحدة: **Lucide** (موجودة في الويب). سُمك 1.75، حجم 20 داخل الصفوف و24 في الأشرطة.
- لا رسم مسارات يدوية، لا إيموجي، لا حروف كأيقونات (★ ← أيقونة Star).
- الأيقونة مع نص دائمًا في التنقل. أيقونة وحدها فقط للمتعارف عليه (رجوع، إغلاق، بحث) ومع `aria-label`.

### ق٩. اللمس وإمكانية الوصول
- أي شيء يُضغط: مساحة لمس ≥ 44×44 حتى لو كان الشكل أصغر. الأزرار داخل الصفوف 40 بحشو لمس إضافي.
- التباين: نص ≥ 4.5:1. `text-faint` للنص ≥ 12 وغير الأساسي فقط؛ لنص 11 استخدم `text-muted`.
- الأهم في منطقة الإبهام: الفعل الأساسي في الثلث السفلي دائمًا.
- حالة تركيز واضحة (`shadow-focus`) لكل عنصر تفاعلي على الويب.

### ق١٠. الكلام
- جملة طمأنة **واحدة** في الشاشة، في المكان الذي يتردد فيه المستخدم (فوق أو تحت الزر الأساسي).
- العنوان يقول ماذا تفعل هنا، والزر يقول ماذا سيحدث: «أرسل لتجار القاهرة» لا «إرسال».
- لا علامات تعجب، لا مبالغة، لا «مرحبًا بك» مكرّرة. فصحى مبسّطة.
- الأخطاء تقول الحل: «الرقم ناقص. اكتب 11 رقمًا».

### ق١١. الحركة لها معنى
- كل حركة تجيب: من أين جاء هذا؟ أو ماذا تغيّر؟ الحركة للزينة ممنوعة.
- المدد: ضغط 120ms · تبديل حالة 200ms · دخول شاشة أو شيت 300ms. منحنى `cubic-bezier(.2,.8,.2,1)`.
- دخول القوائم: تتابع 40ms بين العناصر، لأول 6 عناصر فقط.
- مؤشر الطوابق: عند تغيّر المرحلة يتحرك التوهّج للطابق الجديد (300ms). هذه لحظة مونترا المميّزة.
- الموبايل: اهتزاز خفيف عند إرسال الطلب وعند وصول عرض.
- «تقليل الحركة» يلغي كل ما سبق عدا تبديل الحالة الفوري.

### ق١٢. السرعة جزء من الفخامة
- الهيكل يظهر فورًا (skeleton بشكل المحتوى) والبيانات المخزّنة تُعرض قبل التحديث.
- الفعل يستجيب فورًا في الواجهة (optimistic) ثم يتأكد من الخادم.
- لا مؤشر دوّار في منتصف الشاشة، ولا شاشة فارغة بيضاء.


## 11. Pre-delivery checklist

1. عنصر بطل واحد وزر أساسي واحد؟ (اختبار التغميض)
2. كل المسافات من السلّم (4–8–12–16–20–24–32–48)؟
3. الكهرماني ≤ 2، والكحلي ≤ ثلث الشاشة؟
4. ثلاثة مستويات خط فقط، و700 للعنوان والسعر فقط؟
5. كل الأرقام لاتينية، والأسعار LTR جدولية على خط واحد؟
6. لا مربعات رمادية، لا إيموجي، كل الأيقونات Lucide؟
7. حد أو ظل لا الاثنان، ولا كرت داخل كرت؟
8. كل هدف لمس ≥ 44، وكل نص ≥ 4.5:1؟
9. جملة طمأنة واحدة، والزر يقول ما سيحدث؟
10. الحالات الخمس مصمّمة، والحركة لها معنى وتحترم تقليل الحركة؟
11. تعمل بنفس الجودة على شاشة 360px وعلى الديسكتوب؟
12. قارنها بأفضل تطبيق يستخدمه هذا الجمهور يوميًا (واتساب، إنستاباي): هل تبدو بنفس الإتقان؟

## 12. Naming and terminology (UX glossary)

Product rule: UI text is **simple Modern Standard Arabic + English**. Each concept has one term in every surface (customer, trader, admin). Add a new term here before using it.

### Terms

| Arabic (approved) | English | Notes / forbidden |
|---|---|---|
| عرض سعر | Quote / Offer | not «تسعيرة», not «عرض» alone |
| طلب عرض سعر | Quote request | |
| مناقصة | Tender | supply and installation tenders |
| اطلب فني | Request a technician | |
| المستعمل / سوق المستعمل | Used market | |
| مقدّم خدمة | Service provider | technician or company |
| المورّد | Supplier | with shadda; not «التاجر» in customer text |
| التاجر | Trader | admin term for a supplier/factory account |
| مصنع الكبائن | Cabin manufacturer | |
| الكابينة | Cabin | |
| المصعد | Elevator | not «الأسانسير» in new text (allowed as a trade name in logos and common search titles) |
| عربون | Deposit | not «مقدم» |
| مستحقات المنصة | Platform dues | |
| المنصة | Platform | |
| الدفع نقدًا عند الاستلام | Cash on delivery (balance) | not «كاش» |
| كلمة المرور | Password | not «كلمة السر» / «الباسورد» |
| البريد الإلكتروني | Email | not «الإيميل» |
| رابط | Link | not «لينك» |
| مرتجع / طلب استرجاع | Return | |
| تذكرة دعم | Support ticket | |
| الجدار | Wall | not «الحيطة» |
| مرآة / زجاج / أزرار | Mirror / Glass / Buttons | not «مراية/إزاز/زراير» |
| إطار الباب | Door frame | |
| الطابق | Floor | not «الدور» |
| **موثّق** | Verified | the one trust word: verified supplier, technician, factory, review. «معتمد» is reserved for "authorised/approved by a manufacturer" («وكيل معتمد») and «معتمدة في» (confirmed in); «موثوق» is not used as a badge |

### Phrasing rules

- «غير / ليس / لا» instead of «مش»; «لا يوجد» instead of «مفيش».
- «سـ» for the future, not «هـ»: «سيصلك» not «هيوصلك».
- Present tense without «بـ»: «يُحتسب» not «بيتحسب».
- «تم» or passive instead of «اتـ»: «تم الحفظ» not «اتحفظ».
- «مرة أخرى / مجددًا» not «تاني»; «حاليًا» not «دلوقتي»; «لكي / لـ» not «علشان/عشان».
- «هذا / هذه» not «ده / دي»; «فقط» not «بس»; «أيضًا» not «كمان».
- Friendly, simple tone, no heavy words.
- **Digits are Latin (0-9) in the UI** (section 6).

### Product names (brand architecture; only products that exist)

| Layer | Arabic | English | Rule |
|---|---|---|---|
| Master | مونترا | Montra | Always first; logo = mark + wordmark |
| Marketplace | مونترا ماركت بليس (live in titles/OG; owner may shorten to «ماركت» or «سوق مونترا») | Montra Marketplace | Titles and footers use the same pair |
| Cabin designer | **استوديو مونترا** | **Montra Studio** | Brand name. «استوديو الكابينة» / "Cabin Studio" is the generic descriptor (what it does) and may follow the brand name in a subtitle, but the brand name is the one name in share text, exports and titles |
| Services / technicians | خدمات مونترا | Montra Services | A section label, not a separate logo |
| Projects and tenders | مشروعات ومناقصات مونترا | Montra Projects | A section label |
| Used market | سوق المستعمل | (descriptor only) | No product name needed |
| Customer app | مونترا | Montra | |
| Business app | مونترا للأعمال | Montra Business | |
| Supplier / factory portal | **بوابة الشركاء** | **Partner portal** | The trader portal serves suppliers AND cabin factories. Role-specific labels inside the signed-in portal stay («بوابة الموردين» for a supplier session, «بوابة مصانع الكبائن» for a factory session) |
| Admin | لوحة الإدارة | Admin | Internal, not a brand |
| Maintenance SaaS | مونترا ERP | Montra ERP | Separate repo; cross-reference from the marketplace only on the maintenance-services page as "from Montra" |
| Not live | (none) | (none) | **Do not add "Montra Intelligence", AI/analytics sub-brands or any name to nav, titles, footers or decks until it ships** |

Rules: a sub-brand name appears only if a user can open that product today; the descriptor is «مونترا» + a generic Arabic noun (Arabic users search generic nouns: قطع غيار مصاعد، فني مصاعد، مناقصات مصاعد); one name per product across nav, titles, exports and share text. Customer-site strings that still differ from this table are listed in section 15 (they are copy changes that alter rendered text and need owner sign-off).

## 13. Motion

- Every motion answers "where did this come from" or "what changed"; decoration is banned. Durations: press 120ms · state change 200ms · screen or sheet entrance 300ms. Easing `cubic-bezier(.2,.8,.2,1)` (`--ease-v2`). Entrance `rise` (opacity + translateY 14px, 550ms, ~60ms stagger; lists stagger 40ms for the first 6 items). Press `scale(.97)`.
- Web: prefer `.hover-lift` or a subtle shadow/border change; no scale above 1.03; no `-translate-y-2` bounces. framer-motion is available.
- Mobile: a light haptic on request send and on a new offer arriving.
- `prefers-reduced-motion` removes everything except instant state changes (global CSS already neutralises animations).

## 14. Scope rules for design work

- UI/UX only unless the task says otherwise: do not change API calls, data shapes, stores or route names while restyling.
- No new npm dependencies for styling. Keep imports valid (Next App Router, `"use client"` where needed).
- **No restyle of the customer site.** New work must use existing tokens and primitives; any change that alters rendered colour, type, radius or spacing on `frontend-client` needs a small preview and explicit owner approval.
- Reference screens: `docs/design/montra-v2/*.dc.html` (plain HTML with inline values, pixel reference for v2).

## 15. Known gaps and follow-ups (not fixed here)

1. **ERP re-token** (`montra-erp`, separate repo): CSS and Flutter themes are on the pre-v2 palette (indigo primary `#2748A5`, Inter + Tajawal, 6px radii, Arabic-Indic digits in copy). Bring colour/type values to this file, keep the dense geometry as a named density profile; normalise the ~65 digit lines.
2. **Mobile tokens:** `mobile/packages/core/src/ui/theme.ts` (hex) and `dense/tokens.ts` are hand-copied. Needs a generator from `packages/tokens/tokens.json` with a hex target, then a screenshot pass; not a pure value swap today. Mobile splash backgrounds (`#F8F9FB` / `#0D121B`) are ERP-era values, not v2 `#F3F4F7`.
3. **Studio naming on the customer site** (copy change, alters rendered text, SEO titles involved): nav/footer/home use «استوديو الكابينة» / «استوديو الكبائن» / "Cabin Studio" (`lib/i18n/home.ts`, `lib/i18n/v2.ts`, `lib/i18n/motion.ts`, `components/layout/Footer.tsx`, `components/layout/MobileDrawer.tsx`, `lib/home/faq.ts`, `lib/motion/scenes/cabin.ts`, `app/studio/page.tsx` title, mobile i18n) while share/export/brand strings say «استوديو مونترا» / "Montra Studio". Align per section 12 after owner approval and with the SEO plan.
4. **Brand assets:** three treatments of the app icon, a legacy generation of `branding/*.svg` next to `branding/v2`, a duplicate `branding/montra-logo-v2`, brand-sheet swatches that differ from the tokens, scaffold SVGs in trader/admin `public/`, no Arabic wordmark.
5. **Token CI scope:** `scripts/ci/check-ui-tokens.mjs` still has a legacy allowlist (burn it down by fixing files inside the existing design) and does not scan `mobile/`, fonts, digits or terminology.
6. **Terminology:** «تاجر» in customer hero copy vs «مورّد» in this glossary (owner call); remaining «معتمد» uses meaning "verified" in the legacy `translations.ts` block.
