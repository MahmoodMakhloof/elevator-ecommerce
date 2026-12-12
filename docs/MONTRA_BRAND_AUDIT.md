# MONTRA Brand Audit (Phase 0, brand strategy)

Date: 2026-12-13. Repo state: `elevator-phase0b` @ `5d9b7c70`; Montra ERP repo `montra-erp` @ `5eda24e`. Docs-only audit: no code, asset, token or copy was changed, and nothing here is approved for implementation.

**Nothing in this document changes anything visually. Every option in section 6 needs explicit owner approval, and each starts with a small preview.**

Method: read files and quote their values. Hex values for the ERP web app are **computed by me from its HSL channels** (marked "calc"); everything else is quoted from source. Arabic is quoted as-is. Counts are `grep` line counts over `.ts`/`.tsx` and are indicative, not exact.

---

## 0. Context that constrains every recommendation

| Fact | Source |
|---|---|
| Oct 2026 "Architectural Blue" customer redesign was deployed 2026-10-06 and rolled back (owner rejected it live). Rollback runbook: `docs/runbooks/ROLLBACK_CLIENT_REDESIGN.md` (on branch `feature/redesign-foundation`, tag `prod-pre-redesign-2026-10-06`). | git branch `feature/redesign-foundation` |
| What was rejected, as visible in that branch: new primary `--primary: 209 92% 43%`, Latin+Arabic typeface swap to **IBM Plex Sans / IBM Plex Sans Arabic** (`app/layout.tsx`), new route groups, whole-site restyle (customer app only). Not merged, do not merge. | `git show feature/redesign-foundation:frontend-client/app/globals.css` and `app/layout.tsx` |
| The owner has already chosen Tajawal over IBM Plex Sans Arabic. | comment in `frontend-client/app/layout.tsx` ("the owner preferred it to IBM Plex Sans Arabic") |
| The current identity ("v2 الهوية الموحّدة") was approved by the owner on 2026-12-05 and is already live in tokens in all three web apps and both mobile apps. | `docs/DESIGN_SYSTEM.md` line 3; `frontend-client/app/globals.css` header |

Consequence: the brand problem is **not "we lack an identity"**. A v2 identity exists and is approved. The problem is that it is applied in some places, documented in conflicting places, and absent in the ERP. The honest audit finding is "consolidate and finish", not "transform".

---

## 1. Inventory: where the brand is expressed

### 1.1 Logo and icon assets

| Place | File(s) | What it is |
|---|---|---|
| Marketplace master set (v2) | `branding/v2/*` (13 SVG + `png/`); `branding/montra-logo-v2/*` is byte-identical (`diff -rq` empty); `branding/v2/montra-brand-sheet.html` | Mark (duotone fills `#0A7BE8` wings + `#0A3F8F` shafts), mono mark, wordmark (outlined), horizontal/vertical lockups + reversed, app icon, favicon |
| Marketplace legacy set | `branding/montra-mark.svg`, `montra-mark-mono.svg`, `montra-app-icon.svg`, `montra-lockup.svg`, `branding.PNG`, `montra_logo.PNG` | Different bytes from the v2 files of the same name (md5 differs for mark, mono, app-icon). Older generation still sitting at the folder root. |
| Marketplace social | `branding/social/` (Facebook cover/profile PNG, `posts/`) | Not inspected visually |
| Web apps, React | `frontend-{client,trader,admin}/components/brand/MontraLogo.tsx` + `montra-glyphs` | Identical across the three (`diff` empty). Inline SVG; fills hard-coded `fill-[#0A7BE8] dark:fill-[#4FA8FF]` and `fill-[#0A3F8F] dark:fill-[#1F74DB]` |
| Web favicon | `frontend-{client,trader,admin}/app/icon.png` | Same file in all three (md5 `7bf75e55…`), 256x256 |
| Web standalone logo | `frontend-client/public/montra-logo.svg` | 512 square, white rounded rect `rx=96`, mark `#0A7BE8` / `#0A3F8F`. Used for JSON-LD Organization (`lib/seo/site.ts` `LOGO_URL`) |
| Trader/admin `public/` | `file.svg globe.svg next.svg vercel.svg window.svg` | Next.js scaffold leftovers, no brand assets |
| Mobile app icons | `mobile/apps/customer/assets/icon.png`, `mobile/apps/business/assets/icon.png` (1024) | **Two different treatments**, both different from the master app icon: customer = blue-gradient mark on **white**; business = blue-gradient mark on **navy** (`#0B1B3A`-like); master `branding/v2/png/montra-app-icon-1024.png` = **white mark on blue-gradient squircle**. Viewed directly. |
| Mobile adaptive-icon bg | customer `#FFFFFF`; business `#0B1B3A` (`mobile/apps/*/app.config.ts`) | |
| ERP master set | `montra-erp/branding/*` (SVG + `png/`, `montra-brand-sheet.html`) | **Byte-identical to marketplace `branding/v2`** (md5 equal for mark, duotone, mono, wordmark, horizontal lockup, app icon, favicon, brand sheet). This is the one real shared asset. |
| ERP web favicon | `montra-erp/apps/web/public/favicon.svg` | Own variant: rect `rx=7.5` with gradient `#2A9BFF` to `#0B3A86`, white mark; titled "Montra ERP". Not the master favicon (md5 differs). |

### 1.2 Colour (light theme)

| Token | Marketplace / trader / admin web (`app/globals.css`) | Mobile (`mobile/packages/core/src/ui/theme.ts`) | ERP web (`apps/web/src/app/globals.css`, hex = calc) | ERP Flutter (`apps/mobile/lib/theme.dart`) |
|---|---|---|---|---|
| Ink / foreground | `#0B1B3A` | `#0B1B3A` | `222 45% 10%` = `#0E1525` | `#0F1629` |
| Primary / action | `#0A6FD8` (action = primary = electric) | `#0A6FD8` | primary `224 62% 40%` = `#2748A5` (indigo); electric `213 94% 46%` = `#076AE4` | primary `#2D55C8`; electric `#1A8FFF`; action `#0B66D5` |
| Link text on white | `#0A5FC2` | `#0A5FC2` | (accent-foreground `224 62% 32%`) | none |
| Signal / amber | `#F5A524` (attention only, text on it always ink) | `#F5A524` | warning `34 90% 44%` = `#D57E0B` | warning `#D97A0B` |
| Background | `#F3F4F7` | `#F3F4F7` | `220 28% 98%` = `#F8F9FB` | `#F5F7FB` |
| Border | `#E1E4EB` / strong `#C9D1DE` | same | `220 16% 88%` | `#DDE1EC` |
| Success | `#14652F` | `#14652F` | `152 52% 34%` = `#2A845A` | `#298157` |
| Danger | `#A12828` | `#A12828` | `0 70% 46%` | `#C72424` |
| Dark canvas | `221 62% 8%` = `#081021` (calc) | derived | `222 34% 8%` = `#0D121B` | n/a |
| Brand-sheet colours | `--blue:#0A84F0; --blue-deep:#0050B0; --ink:#0F1B33; --dark:#0B1120` (`branding/v2/montra-brand-sheet.html`) | | | |
| Mobile splash bg | `mobile/apps/*/app.config.ts`: light `#F8F9FB`, dark `#0D121B` | | = ERP web values | |

Observation: **seven different "Montra blues"** appear: logo `#0A7BE8`/`#0A3F8F`, brand sheet `#0A84F0`/`#0050B0`, marketplace action `#0A6FD8`, link `#0A5FC2`, ERP web electric `#076AE4` (calc), ERP primary `#2748A5` (calc), ERP Flutter `#1A8FFF`/`#0B66D5`. Mobile splash backgrounds use the ERP-era `#F8F9FB`/`#0D121B`, not the v2 `#F3F4F7`.

### 1.3 Type

| App | Face | Where defined | Weights |
|---|---|---|---|
| Marketplace, trader, admin | **Tajawal** (Arabic + Latin) via `next/font/google` | `app/layout.tsx` (`--font-tajawal`), `globals.css` `--font-sans` | 400/500/700/800 (no 600; `--font-weight-semibold: 500` in each `globals.css`) |
| Mobile (both apps) | **Tajawal** bundled TTF | `mobile/packages/core/assets/fonts/` (Regular, Medium, Bold, ExtraBold) | same |
| ERP web | **Inter** (Latin) + Tajawal (Arabic) + `tajawalLatin`, self-hosted from `@fontsource` | `apps/web/src/lib/fonts.ts`, `globals.css` lines 160-161 | 400/500/700 |
| ERP Flutter | Tajawal | `apps/mobile/pubspec.yaml`, `theme.dart` `_font` | 400/500/700 |
| ERP brand sheet | IBM Plex Sans + IBM Plex Mono (document only) | `montra-brand-sheet.html` line 3 | |
| Rejected Oct redesign | IBM Plex Sans + Plex Sans Arabic | branch `feature/redesign-foundation` | |

### 1.4 Shape, depth, icons, motion

| | Marketplace / trader / admin / mobile | ERP web | ERP Flutter |
|---|---|---|---|
| Radii | badge 6, thumb 8, **button/field 12**, **card 16**, hero 20, sheet 24 (`--radius: 0.75rem` etc.; `docs/DESIGN_PREMIUM.md` ق٣) | **6px** controls and cards, 4 tags, 8 large ("Enterprise corners") | 6 / 4 / 8 |
| Elevation | `shadow-1/2/3`, cards shadow **without border** (ق٢) | `--shadow-sm`, `--shadow-lg`, bordered cards | bordered + soft shadow |
| Gradients | banned (`check-ui-tokens.mjs` rule `gradient`) except cabin light | n/a | `MontraDecor.header` is a navy gradient |
| Icons | Lucide, stroke 1.75, no emoji (ق٨); `docs/DESIGN_SYSTEM.md` says stroke 1.8 | not inspected | Material |
| Digits | Latin 0-9 only (ق٦); `INTL_LOCALE.ar = "ar-EG-u-nu-latn"` in `frontend-client/lib/utils.ts` | Arabic-Indic in copy (see BR-5) | not inspected |
| Signature component | `FloorIndicator` (floors as order status; amber glow = current floor) in `frontend-client/components/v2/FloorIndicator.tsx`, and `CallButton` tab on mobile | none | none |
| Photography | Product photos on `surface-sunken` wells, 1:1 (ق٧); customer illustrations "flat, identity colours, 1.5 stroke, no faces" (`frontend-client/components/home/v2/art.tsx`); home hero uses first active admin banner as background | `apps/web/public/product/` only | |

### 1.5 Design-system documents (the "brand rulebook")

| File | Lines | Describes | Status vs live tokens |
|---|---|---|---|
| `docs/DESIGN_SYSTEM.md` | 63 | v2 Dec-5 palette, Tajawal, radii 12/16/20/24, FloorIndicator | **Matches live tokens.** `globals.css` names it source of truth |
| `docs/DESIGN_PREMIUM.md` | 124 | 12 premium rules (ق١..ق١٢) + checklist; "Latin digits"; wins on conflict | Matches live; partly enforced by CI |
| `frontend-client/MONTRA_DESIGN_SYSTEM.md` | 184 | **"Elevated Premium Industrial"**, "refined indigo-blue primary", reserved `electric` CTA, `rounded` = 10px, `rounded-md` 12, `rounded-lg` 16, says `MONTRA_REDESIGN_CONTRACT.md` wins | **Stale** (June/Oct generation; restored by the revert `64a4786e`) |
| `MONTRA_REDESIGN_CONTRACT.md` (root) | 3 | "Superseded. The design contract now lives in frontend-client/MONTRA_DESIGN_SYSTEM.md" | Circular with the row above |
| `frontend-admin/ADMIN_DESIGN_SYSTEM.md` | 279 | Admin token usage; "electric = at most one main CTA per page"; tokens "copied by hand from trader, which comes from frontend-client" | Consistent with tokens, but frames them in the pre-v2 vocabulary |
| `docs/design/montra-v2/*.dc.html` | 16 files | Pixel reference screens (A-*, S-*, T-*) | Reference for v2 |
| `docs/UX_GLOSSARY.md` (45), `frontend-admin/GLOSSARY.md` (75), `frontend-trader/lib/i18n/GLOSSARY.md` (110) | | Three glossaries | See BR-4 |
| `docs/MARKETING_PILLARS.md` | | Messaging guide, **Egyptian colloquial** copy | See section 4 |
| `montra-erp/apps/web/src/app/globals.css` header | | "ported from the Montra brand system ('Elevated Premium Industrial', elevator-ecommerce/frontend-admin)" | ERP is frozen on the pre-v2 system |
| `branding/v2/montra-brand-sheet.html` (= ERP copy) | | Logo construction, swatches, IBM Plex type | Colours disagree with tokens (1.2) |

### 1.6 Voice and naming in UI (quoted)

| Surface | Product name as shown | File |
|---|---|---|
| Marketplace page title / OG | «مونترا ماركت بليس — قطع غيار المصاعد والكبائن والمشاريع» ; `SITE_NAME_EN = "Montra Marketplace"`; org `ORG_NAME_AR = "مونترا"` | `frontend-client/app/layout.tsx`, `lib/seo/site.ts` |
| Marketplace tagline | «سوق المصاعد المفتوح: قطع، فنيون، كبائن ومشروعات من جهات موثّقة.» | `lib/i18n/v2.ts:93` |
| Marketplace footer | «© {year} Montra Marketplace.» | `components/layout/Footer.tsx:253` |
| Legal/loyalty pages | «مكافآت مونترا — Montra Rewards \| Montra Marketplace»; «ضمان مونترا — Montra Guarantee \| Montra Marketplace» | `app/rewards/page.tsx`, `app/warranty/page.tsx` |
| Cabin designer | «استوديو الكابينة» (nav/home) vs «Montra Studio» / «استوديو مونترا» (brand strings, share text, exports) | `lib/i18n/home.ts`, `lib/cabin/studio-i18n.ts:60`, `lib/cabin/export/brand.ts` |
| Customer mobile app | `name: 'مونترا'` | `mobile/apps/customer/app.config.ts:104` |
| Business mobile app | `name: 'مونترا للأعمال'` | `mobile/apps/business/app.config.ts:98` |
| Trader portal | «مونترا — بوابة الموردين» / "Montra — Supplier portal" | `frontend-trader/app/layout.tsx:30` |
| Admin | «لوحة الإدارة - مونترا» | `frontend-admin/app/layout.tsx:23` |
| Business guide | `<title>Montra Lifts · منصّة مونترا — دليل الأعمال` | `BUSINESS_OVERVIEW.html` |
| ERP | "Montra ERP"; landing title «Montra ERP \| منصة إدارة عمليات الصيانة للمؤسسات في مصر والسعودية»; description ends «من مونترا.» | `montra-erp/apps/web/src/messages/ar.json` |
| Domain | `montralift.com` | `lib/seo/site.ts` |

---

## 2. Consistency findings

Severity: **P0** breaks trust or blocks a stated goal, **P1** visible inconsistency a customer/partner can notice, **P2** internal inconsistency that will cause drift, **P3** hygiene.

| ID | Sev | Finding | Evidence | Recommendation | Implementation implication |
|---|---|---|---|---|---|
| BR-1 | **P1** | **The ERP is visually a different brand** from the marketplace. Same logo, but a different blue/indigo, ink, background, radius (6 vs 12/16), border-vs-shadow depth, and an Inter+Tajawal pairing instead of Tajawal alone. The ERP's own header says it was ported from the pre-v2 system, so it was left behind when v2 was approved on 2026-12-05. | Section 1.2-1.4: ERP primary `#2748A5` (calc) vs `#0A6FD8`; radius `--radius: 6px` (`montra-erp/apps/web/src/app/globals.css:66`) vs 12/16; ERP Flutter `ink #0F1629`, `primary #2D55C8` (`theme.dart`) | Option A: one token source consumed by both repos. For the ERP, *token values* (colour, font) can move to v2 while *density* (6px, bordered) can stay as a deliberate "dense" density profile, which is exactly how `docs/DESIGN_SYSTEM.md` already treats traders ("كثيف"). | ERP is a separate repo with its own deploy; changing its tokens is a separate PR there. Needs a screenshot pass (ERP e2e in `apps/web/e2e`). |
| BR-2 | **P1** | **Six design-system documents with conflicting claims**; the one most developers open first is stale. `frontend-client/MONTRA_DESIGN_SYSTEM.md` still says "refined indigo-blue primary", "`rounded` (10px default)", and "Where the two ever disagree, the root contract wins"; the root contract is now a 3-line "Superseded" stub pointing back at it (circular). Live tokens and `docs/DESIGN_SYSTEM.md` say action `#0A6FD8`, radius 12. `ADMIN_DESIGN_SYSTEM.md` and the ERP header still use the "Elevated Premium Industrial" name. | Section 1.5 | Collapse to: `docs/DESIGN_SYSTEM.md` (tokens) + `docs/DESIGN_PREMIUM.md` (rules) as the only two normative files; mark `frontend-client/MONTRA_DESIGN_SYSTEM.md` and root stub as superseded with a pointer; keep `ADMIN_DESIGN_SYSTEM.md` as an *app usage* guide that links up. Docs only. | Zero visual risk. Highest value-for-effort item in this audit. |
| BR-3 | **P1** | **No single colour source; "Montra blue" has at least seven values.** Logo fills, brand sheet, marketplace action, link blue, ERP electric/primary, Flutter electric/action all differ (1.2). Logo `#0A7BE8` is hard-coded as `fill-[#0A7BE8]` in `MontraLogo.tsx` (not a token, and not caught by the token CI rule). Mobile splash bg uses `#F8F9FB`/`#0D121B` while v2 canvas is `#F3F4F7`. | `components/brand/MontraLogo.tsx`; `mobile/apps/*/app.config.ts:157-160`; `branding/v2/montra-brand-sheet.html:7` | Decide which blue is "the logo blue" vs "the action blue" and document the relationship (they can legitimately differ: logo fill vs AA-safe button blue, see `8e2f8e1f "AA-safe primary, exact-brand logo tokens"`). Fix only values that are wrong by mistake (splash bg, brand-sheet swatches). | Splash/brand-sheet are low risk. Changing the web action blue is a visible restyle and is **not** recommended without a preview. |
| BR-4 | **P1** | **Terminology: "verified" is said two ways, plus supplier/trader drift.** `موثّق` is the dominant term (web 125, trader 13, admin 24, mobile 68 lines). `معتمد` is used for the same trust concept in the legacy block of `translations.ts`: «مورد معتمد», «موردون معتمدون», «أصلية ومعتمدة من مونترا», «مُصنّع معتمد» (web 16, trader 2, admin 1, mobile 19 lines; some are legitimately different, e.g. «وكيل معتمد» = authorised agent, «معتمدة في» = confirmed on). Also `موثوق` (4/1/6/3). `docs/UX_GLOSSARY.md` says customer-facing text should say «المورّد» not «التاجر», yet the home hero says «من تجار موثّقين» and «انضم كتاجر». The glossary lists «الأسانسير» as discouraged; 37 line hits remain in `frontend-client/lib` + `app` (some are SEO keywords, which the glossary allows). | `lib/i18n/home.ts:13,28,74`; `lib/i18n/translations.ts:112,147,189,670,853`; `docs/UX_GLOSSARY.md` rows "المورّد"/"التاجر" | Pick one trust word. Recommended: «موثّق» (already ~85% of use and tied to a real process), and reserve «معتمد» for "authorised/approved by a manufacturer". Add one row to `docs/UX_GLOSSARY.md`. Needs an owner call on «تاجر» vs «مورّد» for customer copy because the SEO hero is built around "تجار". | Copy-only change in i18n files; no visual risk. Do via a grep-guided list, owner reviews the Arabic. |
| BR-5 | **P1** | **Digit system conflict, between docs and between products.** `docs/DESIGN_PREMIUM.md` ق٦: "Latin digits (0-9) everywhere". `docs/UX_GLOSSARY.md` last line: «أرقام العربية تُكتب كما هي في الواجهة». Marketplace code follows ق٦ (`ar-EG-u-nu-latn`; I found **no** Arabic-Indic digit literals in marketplace/trader/admin/mobile UI source other than tests, digit-normalisers and code comments). The **ERP landing/app copy uses Arabic-Indic**: «تجربة مجانية لمدة ١٤ يومًا», «كلمة المرور ٨ حروف على الأقل», «١٫٥ = الساعة الإضافية»; 65 lines of `ar.json` contain `٠-٩`. | `montra-erp/apps/web/src/messages/ar.json:90,121,124,475,1618-1625`; `frontend-client/lib/utils.ts:26` | Keep ق٦ (Latin) as the Montra rule, delete the contradicting glossary line, and normalise the ERP copy. | ERP copy edit (one file, 65 lines) + decide whether ERP *prices/numbers rendered at runtime* follow suit (not checked: needs ERP code review). |
| BR-6 | **P2** | **Token enforcement covers only three web apps and only some rules.** `scripts/ci/check-ui-tokens.mjs` (wired in `.github/workflows/ci.yml:118`) scans `frontend-client|trader|admin` `app/ components/ lib/` + `packages/used-market`. Rules: off-grid spacing, text under 12px, `rounded-3xl`, gradients, raw Tailwind palette. It does **not** scan `mobile/`, `montra-erp/`, arbitrary hex (`fill-[#0A7BE8]` passes), fonts, digits, or terminology. It is a ratchet with **145 allowlisted legacy files** (client 90, trader 22, admin 33), so enforcement is partial. | `check-ui-tokens.mjs` header and `ALLOWLIST` | Do not widen CI until a preview/consolidation decision is made; first shrink the allowlist inside existing design (that is "fix inside the old design", consistent with the owner rule). | CI-only; low risk but touches many files if the allowlist is burned down. |
| BR-7 | **P2** | **Three icon treatments for one mark, and legacy assets are still shipped.** Customer app icon = gradient mark on white; business = gradient mark on navy; master/ERP = white mark on blue-gradient squircle; web = flat duotone. `branding/` root still holds a legacy generation that shares filenames with the v2 files but has different bytes (`montra-mark.svg`, `montra-mark-mono.svg`, `montra-app-icon.svg`), and `branding/v2` and `branding/montra-logo-v2` are duplicates. | Section 1.1 (images viewed) | Pick the canonical app-icon (one per audience is fine: customer = light, business = navy is a defensible system; just document it). Archive root legacy files; remove the duplicate folder. | Asset swap in mobile needs an EAS build; do not change store icons without owner sign-off. |
| BR-8 | **P2** | **Product naming is inconsistent for the same product.** The marketplace is «مونترا ماركت بليس» (a transliteration of English "Marketplace") in titles but «سوق المصاعد المفتوح» in taglines; the app is just «مونترا»; trader portal says "Supplier portal / بوابة الموردين" although it also serves cabin factories (`frontend-trader/lib/i18n/GLOSSARY.md`: "serves suppliers and cabin factories"); the cabin designer is «استوديو الكابينة» in navigation and «Montra Studio» / «استوديو مونترا» in share/export. See section 3. | Section 1.6 | Adopt the naming system in section 3. | Copy/metadata only; SEO titles need care (title template change affects search snippets: coordinate with the SEO plan). |
| BR-9 | **P2** | **Tone differs by surface.** UX glossary mandates simple Modern Standard Arabic, bans «مش/مفيش/هـ/بيـ/عشان». `docs/MARKETING_PILLARS.md` is written in Egyptian colloquial («مش قادر تقوله», «هيتأخر عليك», «اطلب وانت مطمّن»). ERP is semi-colloquial («تجربة مجانية ١٤ يوم، من غير بطاقة دفع», «ساعة ونص», «٨ حروف على الأقل»). Storefront `home.ts` follows the glossary ("MSA Arabic + English, Latin digits"). | `docs/UX_GLOSSARY.md` rules; `docs/MARKETING_PILLARS.md` §2-3; `ar.json:90,475` | Choose a two-register rule (see section 5) rather than forcing one. | Docs decision first; copy edits later. |
| BR-10 | **P2** | **"Source of truth" cycles and hand-copied tokens.** Three web `globals.css` files are copied by hand (`frontend-admin/app/globals.css` header: "Keep the three copies (client → trader → admin) in sync by hand"); mobile has its own TS copy (`theme.ts`) and the business app another (`dense/tokens.ts`: "kept in the business app so @montra/core stays untouched until the lead promotes these values"); ERP has two more (CSS + Dart). Today they happen to agree for marketplace apps (spot-checked `--ink`, `--action`, `--signal`, `--radius`), but nothing prevents drift. | headers of those files | Generate all of them from one JSON/TS token file (Option A). A drift-check script is a cheaper first step. | Build tooling; no visual change if values are copied verbatim. |
| BR-11 | **P3** | Dead scaffold assets in trader/admin `public/` (`next.svg`, `vercel.svg`, ...), and `app/icon.png` is a 256px raster favicon (no SVG/`apple-touch` set verified). | `ls frontend-{trader,admin}/public` | Delete scaffold files; confirm icon set later. | Trivial. |
| BR-12 | **P3** | `docs/DESIGN_SYSTEM.md` says icon stroke **1.8**, `docs/DESIGN_PREMIUM.md` ق٨ says **1.75**. | both files | Pick 1.75 (the later, binding file). | Docs only; check Lucide `strokeWidth` usage before editing code. |

Strengths worth keeping (so the next step does not damage them): one logo component identical in three apps; Tajawal everywhere except the ERP web Latin face; tokens in marketplace/trader/admin/mobile match each other; FloorIndicator is a genuinely ownable Montra device (order status as floors, amber = "current floor"); the premium rules (ق١-ق١٢) are specific and testable; AA-safe colour decisions are documented in source.

---

## 3. Brand architecture assessment

### 3.1 What exists in the UI today

| Name in use | Where | Is the product real? |
|---|---|---|
| مونترا / Montra | parent, domain, logo, customer app, JSON-LD org | yes |
| مونترا ماركت بليس / Montra Marketplace | `SITE_NAME_AR/EN`, footer, legal titles | yes (live) |
| سوق المصاعد المفتوح | tagline | yes (marketplace requests flow) |
| استوديو الكابينة / Montra Studio | home, `/studio`, share, exports | yes (live) |
| مناقصات المصاعد | home, nav | yes |
| سوق المستعمل | home | yes |
| فنيون وشركات موثّقون / خدمات | home, `/services` | yes (Montra does not perform the work: «مونترا لا تنفّذ الأعمال», `home.ts`) |
| أدلة صيانة المصاعد / Guides | `/guides`, fault codes | yes |
| مونترا للأعمال | business mobile app | yes |
| بوابة الموردين | trader portal | yes (name too narrow) |
| لوحة الإدارة | admin | internal, not a brand |
| Montra Rewards / Montra Guarantee | legal page titles | features, not products |
| Montra ERP | separate repo + landing; ERP copy says «من مونترا» | yes (separate repo) |
| Montra Lifts | `BUSINESS_OVERVIEW.html` title | internal doc name only |
| "Montra Intelligence" | **not found anywhere** (`grep` over client/trader/admin/mobile/docs) | **does not exist; do not introduce** |

I found **no mention of Montra ERP** in the customer, trader, admin or mobile sources (case-sensitive grep for "Montra ERP"/"مونترا ERP"), so the marketplace and the ERP do not currently acknowledge each other in the UI.

### 3.2 Assessment

- The structure is closer to a **branded-house** (Montra + descriptor) than a house of brands. That is the right shape for a young company with a single trusted name and a single logo.
- Problems are naming hygiene, not structure: a transliterated "ماركت بليس" that no customer says, an English-only product label "Montra Studio" next to an Arabic one, a portal named for one of its two audiences, and a mobile app called plain «مونترا» (which will be ambiguous the day a second customer-facing product appears).
- Because Arabic users search «قطع غيار مصاعد», «فني مصاعد», «مناقصات مصاعد» (see `home.ts` header comment), **descriptors should be generic Arabic nouns that match search**, with the English product name as secondary.

### 3.3 Proposed naming system (only products that exist today)

| Layer | Proposed AR | EN | Status / rule |
|---|---|---|---|
| Master | مونترا | Montra | Always first; logo = mark + wordmark |
| Marketplace | مونترا ماركت *(or «سوق مونترا»: owner choice)* | Montra Market | Live. Owner decides if «ماركت بليس» stays (it is in titles and OG today) |
| Cabin designer | استوديو مونترا | Montra Studio | Live. Use the *same* name in nav and exports (today it is split) |
| Services / Technicians | خدمات مونترا | Montra Services | Live as a section; use as a section label, not a separate logo |
| Projects & Tenders | مشروعات ومناقصات مونترا | Montra Projects | Live as a section |
| Used market | سوق المستعمل | (descriptor only) | Keep descriptive, no product name needed |
| Business app | مونترا للأعمال | Montra Business | Live; keep. Customer app stays «مونترا» |
| Supplier/factory portal | بوابة الشركاء *(or «مونترا للموردين والمصانع»)* | Montra Partner portal | Rename only if the owner agrees; current title is narrower than its audience |
| Maintenance SaaS | مونترا ERP | Montra ERP | Live in a separate repo. Mention only where there is a real link (see below) |
| Not live: AI / analytics / "Intelligence" | none | none | **Do not add to nav, titles, footers, or decks until shipped** |

Rules: (1) a sub-brand name appears only if a user can open that product today; (2) the descriptor is always «مونترا» + generic Arabic noun; (3) one name per product across nav, titles, exports and share text; (4) the ERP is cross-referenced from the marketplace only on the maintenance-services page, as "from Montra", not as part of the shopping navigation.

---

## 4. Positioning check: "engineering-first industrial technology / digital infrastructure for the elevator industry"

| Test | Evidence in current copy | Verdict |
|---|---|---|
| Does public copy say "infrastructure" / "technology platform" / engineering-first? | No hit for هندس* (as a positioning claim) or "infrastructure" in `lib/i18n/home.ts`, `v2.ts`. The only "engineer" use is an audience label: «للعملاء: ملاك ومهندسون وشركات» (`translations.ts:776`) | **Not supported** |
| What does it say instead? | Hero «قطع غيار المصاعد بأفضل سعر، من تجار موثّقين» (`home.ts:13`); «اطلب عروض أسعار»; «سوق المصاعد المفتوح: قطع، فنيون، كبائن ومشروعات من جهات موثّقة.» (`v2.ts:93`); `MARKETING_PILLARS.md` position line: «أول منصّة متخصصة في قطع غيار المصاعد في مصر» and pillar «اعرف السعر فورًا» | **Price-led parts marketplace** |
| Evidence that engineering substance exists in the product? | Yes: `FAULT_CODES.md` + `lib/fault-codes`, `BOM_TOOL.md` (BOM with OR-alternatives), cabin Studio with 3D dimensions («صمّم كابينة مصعدك بالأبعاد الثلاثية», `home.ts`), maintenance guides («أدلة صيانة المصاعد … الأعراض، والأسباب المحتملة»), sealed-bid tenders, price calculator, the maintenance ERP | **Substance is real but under-claimed** |
| Does the copy over-claim? | The «كل ما يحتاجه مصعدك في منصة واحدة» block (`home.ts` `power.title`) is already a platform claim and each item is backed by a live feature. «مونترا لا تنفّذ الأعمال» is an honest scope limit, which supports a *platform/infrastructure* framing | Good; keep that honesty |

Conclusion: the copy supports **"the open market and tools for the elevator industry"**, not yet "engineering-first industrial technology". The gap is closable with **evidence-led wording** (fault codes, BOM, 3D cabin dimensions, sealed tenders) rather than adjectives. Suggested wording to test with the owner, only after checking each claim against the live product: «منصة مونترا: سوق وأدوات لصناعة المصاعد في مصر» (platform: market and tools). Avoid «البنية التحتية الرقمية» in customer copy until the ERP link and API/data story are user-visible; it is investor language today.

---

## 5. Arabic / English identity

| Topic | Finding | Evidence |
|---|---|---|
| Direction | Arabic-first: default `ar`, `<html lang/dir>` static Arabic; English via client toggle. RTL rules are written (logical `ms-/me-/start-/end-`, flipped arrows) | `frontend-client/app/layout.tsx` comment; `MONTRA_DESIGN_SYSTEM.md` §5 |
| Typeface | Tajawal for both scripts on web + mobile. Strengths: modern geometric, readable at UI sizes, self-hosted on mobile. Constraints: **no 600 weight** (semibold renders 700, so hierarchy has fewer steps than the design rules assume: `--font-weight-semibold: 500` hack in each `globals.css`); Latin glyphs are Tajawal's own (acceptable, not distinctive); ERP uses a different Latin face (Inter) so mixed-script UI differs by product. Owner explicitly rejected the IBM Plex alternative in Oct; **do not reopen unless the owner asks** | `layout.tsx`; `theme.ts:211`; `docs/DESIGN_SYSTEM.md` الخط |
| Numerals | One system on marketplace: Latin 0-9, tabular, LTR price (`4,150` + «ج.م»). ERP: Arabic-Indic in copy (BR-5). The glossary line contradicting ق٦ should be removed | ق٦; `utils.ts:26`; `ar.json` |
| Wordmark | Latin "MONTRA" only (outlined path). There is **no Arabic wordmark/lockup** (`branding/v2` has no Arabic logotype), although the Arabic UI says «مونترا» everywhere and is the default language | `branding/v2/*` listing |
| Tone | Glossary: simple MSA, friendly, no exclamation marks (ق١٠). Storefront follows it. Marketing guide and ERP drift colloquial. Recommended two-register rule: **product UI and public pages = simple MSA** (as glossary); **WhatsApp, social, sales one-pagers = Egyptian colloquial allowed**, but the same key terms (موثّق, عرض سعر, مناقصة) | `UX_GLOSSARY.md`; `MARKETING_PILLARS.md` |
| Terminology | See BR-4 | |
| Bilingual SEO labels | Titles use «Arabic — English \| Montra Marketplace» (`app/privacy/page.tsx`): fine for search, but mixes three names | `app/rewards`, `app/warranty` |

---

## 6. Recommended path (options for the owner)

Guiding rule from the Oct rollback: **evolve inside the existing design; no restyle; preview small before any visual change.** All options below leave the approved v2 palette, Tajawal, the FloorIndicator and the page layouts of the customer site as they are.

| | **Option A: Consolidate only** | **Option B: Refine** | **Option C: Extend to a "dense/enterprise" profile** |
|---|---|---|---|
| What changes | (1) Collapse design docs to two normative files and mark the rest superseded (BR-2). (2) One token source file; generate web CSS, mobile TS, ERP CSS/Dart from it with values copied verbatim (BR-10). (3) Bring ERP to the v2 **colour and font values**, keeping its 6px dense geometry as a named density (BR-1). (4) Fix mistakes: splash bg, brand-sheet swatches, digits in ERP copy, one trust word, naming hygiene (BR-3/4/5/8). (5) Archive legacy `branding/` files. | A + typographic and tonal tuning inside the same system: an Arabic wordmark/lockup drawn to match the Latin mark; a 600-equivalent via a heavier/lighter pairing plan for Tajawal (or documented 500/700 only); evidence-led positioning copy from section 4; tidy colour roles (logo blue vs action blue documented). | B + a documented **second density** "Montra Pro" (ERP, trader, admin: 6-8px radii, bordered tables, denser type) that shares tokens and logo with the customer density; sub-brand lockup pattern (mark + descriptor) for Market/Studio/Business/ERP |
| What stays | Everything customers see on montralift.com; logo; palette values; Tajawal; screens | Same, plus customer layouts | Customer site unchanged; only the supply/ERP side formalises what it already does |
| Risk | Very low. Docs/tooling; the ERP re-token is the only visible part and affects only ERP | Low-medium: Arabic wordmark is new brand art (taste risk) and copy edits touch SEO titles | Medium: changes how three internal products look; needs owner review of admin/trader screens |
| Effort | 3-5 working days (docs 0.5d, token pipeline 1-2d, ERP re-token 1-2d, copy fixes 0.5d, asset cleanup 0.5d) | A + 3-4 days (design time for the Arabic lockup is the unknown) | B + 4-6 days |
| Small preview first | (a) Docs and glossary edits need no preview. (b) For the ERP re-token: apply to one ERP page behind a local branch, screenshot light/dark/RTL, owner approves before merge. (c) For the token pipeline: prove "generated output equals today's files byte for byte on the marketplace apps" before touching any value. | Arabic lockup: 3 static SVG/PNG options on one sheet (`branding/` only, not shipped) next to the current Latin lockup; owner picks or declines. Copy: before/after table for hero and meta titles, no code change. | One ERP list screen and one trader table in the dense profile as static mockups beside current screenshots |
| Owner approval needed for | ERP visual change, any change to a store icon | Arabic wordmark, any hero/title copy change | Dense-profile adoption |

### Recommendation: **Option A now, then decide on B after the previews.**

Reasons: it fixes everything in section 2 that a partner or customer can actually notice (ERP looking like another company, mixed digits, two words for "verified"), it deletes the conflicting rulebooks that will otherwise cause the next accidental restyle, and it changes **nothing** on the customer site, which is the surface the owner rejected a redesign on. "Premium enterprise brand transformation" is then achievable as *credibility through consistency and evidence* (one logo system, one token set, honest naming, engineering proof points in copy), not as a new look.

Suggested sequence (all subject to owner approval):

1. Owner decisions needed (no code): trust word («موثّق»), customer-facing «تاجر» vs «مورّد», keep or drop «ماركت بليس», the name for the trader portal, ERP density profile yes/no.
2. Docs consolidation (BR-2, BR-12, glossary digit line) and a section on naming in `docs/UX_GLOSSARY.md`.
3. Drift-check script for the four hand-copied token files (read-only CI check) before any generator.
4. ERP re-token preview, then merge in the ERP repo.
5. Copy and naming normalisation in small i18n PRs.
6. Only then: Arabic lockup and positioning copy previews (Option B items).

### Explicitly not recommended

- Any new primary colour, new typeface, new radius scale, or re-layout of the customer site (this is the pattern that was rolled back on 2026-10-07).
- Adding "Montra Intelligence" or any sub-brand without a shipped product.
- Reviving anything from `feature/redesign-foundation`.

---

## 7. Verification notes and limits

- Not inspected: social post art, `docs/design/montra-v2/*.dc.html` visuals, live production site, ERP runtime number formatting, ERP/web screenshots, Lucide stroke usage in code, whether `apple-touch-icon` exists.
- Counts for terminology are line counts from `grep`, restricted to `.ts`/`.tsx`; JSON locale files in `mobile/apps/*/locales` and `.json` messages were not included for the marketplace apps.
- ERP hex values marked "calc" are my HSL-to-hex conversions, not quoted from source.
- A working-tree change to `docs/MONTRA_PRODUCT_AUDIT.md` was already present from another session and is untouched by this audit.
