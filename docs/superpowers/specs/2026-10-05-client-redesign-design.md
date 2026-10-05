# Montra customer site — unified redesign & restructure

**Date:** 2026-10-05 · **App:** `frontend-client` · **Status:** approved in brainstorming (sections 1–4)

## 1. Why

Montra is no longer a parts-only marketplace. It now sells new-elevator installation,
maintenance (one-off + monthly contracts), Cabin Studio, project quotes (BOM), a price
calculator, guides and a blog — but the site still tells the parts story, and many agents
built pages independently. Audits (2026-10-05) found:

- **IA:** ~10 orphan pages (`/services`, `/prices`, `/elevator-price/*`, `/brands`,
  `/projects-gallery`, `/returns`, `/cabin-orders`, `/project-orders`, `/studio/designs`);
  no account hub (13 standalone account pages); "projects" and "support" each mean two
  things; three separate order lists; footer tagline is parts-only; Studio linked twice.
- **Design drift:** ~10 page-hero styles, 12 h1 size combos, `--radius-DEFAULT` is dead
  v3 syntax (default `rounded` = 4px, Button base uses it), `--ink` is near-white in light
  mode (agents hardcoded `#0B1226`), logo blue `#0A7BE8` ≠ site primary `#2D55C8`,
  Tajawal loaded without 600 while `font-semibold` is used 329×, status→badge map
  re-implemented 11×, no Table primitive (10 hand-rolled tables), 125 raw `<button>`,
  ~92 hand-built card divs, 16 hardcoded `dir="rtl"`.

## 2. Goals & success criteria

Owner brief: **easy, confident, premium, professional** — "a 10-billion company".

1. Montra reads as **one full elevator company**: install · maintain · cabins · parts.
2. Every page is built from one token set, one set of primitives, and one of six templates.
3. **Mobile-first**: designed at 390px; LCP < 2.5 s, CLS < 0.1 on mid-range Android/4G for
   home, product, installation, checkout.
4. No public URL changes (SEO preserved); every orphan gets an entry point.
5. Drift can't return: a lint guard blocks hex/palette colors, `rounded-2xl`+, `shadow-xl`+,
   and hardcoded `dir`.

## 3. Information architecture

### Header
- **Utility bar (desktop):** phone · WhatsApp · مركز المساعدة (`/help`) · من نحن · language · theme.
- **Main bar:** logo · search (prominent; icon→full-screen sheet on mobile) · favorites · cart ·
  account · **[احجز معاينة]** (the single electric CTA, → `/services/book`).
- **Nav (6 intent groups):**

| Label | Contents |
|---|---|
| قطع الغيار ▾ | opens the existing `CategoriesMenu` photo mega menu directly (الماركات `/brands` and أسعار قطع الغيار `/prices` live in its footer strip) — not a dropdown wrapping it |
| تركيب مصعد ▾ | تركيب مصعد جديد `/services/installation` · حاسبة السعر `/elevator-price-calculator` · مشاريع نفذناها `/projects-gallery` (the `/elevator-price/*` scenario pages are linked from a section on the calculator page — FE-2) |
| الصيانة ▾ | إصلاح عطل الآن `/services/book?type=REPAIR` · عقود الصيانة الشهرية `/services/maintenance` · أدلة الصيانة `/guides` |
| استوديو الكبائن | `/studio` (appears once) |
| للشركات والمقاولين ▾ | طلب عرض سعر لمشروع `/projects/new` · كيف يعمل مونترا `/how-it-works` |
| المعرفة ▾ | الأدلة `/guides` · المدونة `/blog` |

Rewards leaves the main nav (account + footer).

### Page changes
- `/services` → real services hub (service-landing template).
- **New `/help`** (public): FAQ, contact, warranty/returns policy summaries, link to tickets.
- `/support` = logged-in ticket inbox only.
- `/design-cabin/review` is **not** redirected: it is the Cabin Studio's live order-review/submit step (StudioTopBar `goOrder` → `submitCabinDesign`). It stays; Wave 1 restyles it with the Flow template.
- No other URL changes. Blog/guides keep URLs.

### Footer
Columns: الخدمات · قطع الغيار · الشركة · المساعدة والسياسات + contact block, and a trust band
(rating · ضمان مكتوب · توصيل لكل المحافظات · دفع آمن بالتحويل). Tagline:
"مونترا — كل ما يحتاجه مصعدك، من التركيب للصيانة لقطع الغيار."

### Mobile drawer
Leads with 5 photo intent tiles (قطع · تركيب · صيانة · كبائن · مشروع), then account, then
company/help, then phone/language/theme.

### Naming (one term per concept)
قطع الغيار (not المنتجات/توريد) · مصعد in headings (أسانسير allowed in SEO copy) ·
عقد صيانة (subscription) vs طلب خدمة (one-off) · مشاريعي (my RFQs) vs مشاريع نفذناها (gallery).

## 4. Homepage (mobile-first)

1. **Static video hero** — no carousel. 6–8 s muted loop (`playsinline`), navy gradient
   overlay. Poster image is the LCP element (`priority`); video mounts after idle and fades
   in when `canplay`. Two encodes (720p ≈1 MB mobile, 1080p ≈2.5 MB desktop; WebM + MP4).
   No video when `prefers-reduced-motion` or `navigator.connection.saveData`. Pause button.
   Content: headline "مصعد يليق بمبناك." · sub "تركيب · صيانة · كبائن · قطع غيار — بضمان
   مكتوب" · full-width [احجز معاينة] · [واتساب] [ابحث عن قطعة] · trust row. ~85svh on mobile.
2. "محتاج إيه؟" — 4 photo intent tiles (2×2 mobile).
3. Promo strip (admin banners, previously the hero carousel).
4. Installation: photo + 3 steps + calculator teaser.
5. Cabin Studio: 3D preview on desktop, photo + CTA on mobile.
6. Maintenance: repair-now vs monthly contract.
7. Spare parts: swipeable category row + 8 curated best-sellers (items with real photos).
8. Proof: reviews, projects gallery, stats.
9. For contractors: BOM quote.
10. Knowledge: 3 guide cards.
11. Final CTA: inspection + WhatsApp.

## 5. Page templates

| Template | Pages | Structure |
|---|---|---|
| Service landing | services hub, installation, maintenance, studio landing | photo `PageHero` → benefits → steps → starts-from pricing → FAQ → `StickyActionBar` (mobile) |
| Catalog | items, categories(+slug), brands(+slug), prices | `PageHeader` → filter bar (`BottomSheet` on mobile) → `ProductGrid` (2 cols mobile) |
| Detail | product, guide, blog post, gallery item | media → content → related; product gets sticky add-to-cart bar on mobile |
| Flow | cart, checkout, services/book, projects/new, returns/new | focused layout, step indicator, single column, sticky primary action |
| Account | all logged-in pages | §7 |
| Editorial | about, how-it-works, help, warranty, terms, privacy | photo/navy hero, 68ch measure, desktop TOC |

### Mobile rules
390px first · tap targets ≥ 44px · inputs ≥ 16px text · primary action in a sticky bottom
bar on service/product/flow pages · filters/sorts/selects as bottom sheets · no horizontal page
scroll (snap carousels only) · max 1 video per page.

## 6. Visual system — "Architectural Blue"

### Color tokens (`app/globals.css`, HSL channels, light + `.dark`)
- `--primary` = logo blue `#0A7BE8` (+ `--primary-hover`), dark mode `#4FA8FF`-derived.
- **New `--navy` `#0B1B33`** (+ `--navy-foreground`) — hero bands, footer, feature panels;
  stays navy in both themes. `--ink` is kept as a deprecated alias of `--navy` (fixes the
  near-white ink); `.blueprint-grid` keeps working on navy.
- `--electric` reserved for one primary CTA per screen + focus ring.
- Neutrals: white canvas, cool stone surfaces, hairline borders. Status colors unchanged.
- Logo, print templates, `barcode.tsx`, `SpecSheet.tsx` move onto these tokens.

### Typography
- **IBM Plex Sans Arabic** (400/500/600/700) + **IBM Plex Sans** (Latin) via `next/font`,
  replacing Tajawal/Inter.
- Scale tokens + utilities: `text-display`, `text-h1`, `text-h2`, `text-h3`, `text-body`,
  `text-small`, `text-caption` — fixed mobile values growing via `clamp()` (display 34→56px,
  h1 28→44px, h2 22→32px, h3 18→22px, body 16px, small 14px, caption 12px).
- No letter-spacing on Arabic (`:lang(ar)` resets tracking). Arbitrary `text-[Npx]` removed.

### Geometry & depth
Radius: `--radius` fixed (Tailwind 4 `--radius` / `rounded` = 10px) for buttons/inputs;
cards `rounded-md` 12px; media/hero panels `rounded-lg` 16px; nothing above `rounded-xl`.
Hairline borders, `shadow-sm` rest / `shadow-md` hover; blur only on the sticky header.
Sections `py-14 md:py-24`; cards `p-5 md:p-6`.

### Photography & video
- Art direction: late-afternoon warm light vs cool navy shadows; Egyptian/Gulf architecture
  (Cairo residential towers, New Capital offices, villas); brushed stainless and glass;
  technicians in navy Montra uniform; human scale, no faces to camera; **no text in images**.
- Set (~24 stills + 2 video encodes): hero poster + video, 4 intent tiles, 2 installation,
  3 maintenance, 3 cabin interiors, about/team/HQ, contractors site, help, category tile
  backgrounds, empty-state art.
- Tooling: OpenAI gpt-image-1 for stills, Sora 2 for video (`OPENAI_API_KEY`); `sharp` → one 2400px WebP
  master per image (next/image serves responsive WebP sizes; AVIF stays off for security —
  see `next.config.ts`); ffmpeg for video encodes. Script lives in `scripts/media/`.
- **Owner approves a contact sheet before any page uses the set.**
- `lib/media.ts` is the only place image/video paths live (swap to real photos = one file).

### Primitives (Wave 0)
- New: `PageHero` (variants `video | photo | navy | split | compact`), `Section`,
  `SectionHeader` (kept API), `MediaCard`, `StickyActionBar`, `BottomSheet`, `Table`,
  `StatusBadge` + `lib/status.ts` (replaces 11 local maps), `CardGridSkeleton`,
  `TrustRow`, `AccountShell`.
- Fixed: `Button` (base radius), `Card`, `Input`, `PageHeader` (+ `size="detail"`).
- Lint guard: `scripts/lint-design.mjs` (run in `npm run lint`) fails on hex/rgb literals,
  Tailwind palette color classes, `rounded-2xl|3xl`, `shadow-xl|2xl`, `dir="rtl"` literals,
  `text-[Npx]` — outside an allowlist (`lib/cabin/*`, `components/cabin/*` 3D materials,
  print templates until migrated).

## 7. Account hub

Route group `app/(account)/` wrapping the existing account routes — **URLs unchanged**.
`AccountShell` layout: start-side sidebar (desktop); on mobile `/account` is a menu-style
overview (large rows, icons, counts) and each page has a back arrow + horizontal tab strip.

| Item | Routes / tabs |
|---|---|
| نظرة عامة | **new** `/account` — active orders, open service request, next maintenance visit, wallet balance, points, quick actions |
| طلباتي | tabs: `/orders` · `/cabin-orders` · `/project-orders` · `/returns` |
| مشاريعي وعروض الأسعار | `/projects` |
| تصميماتي | link to `/studio/designs` (stays in studio shell) |
| خدماتي | tabs: `/service-requests` · `/maintenance` |
| المحفظة والمكافآت | tabs: `/wallet` · `/rewards` |
| المفضلة | `/favorites` |
| الدعم | `/support` |
| الملف الشخصي | `/profile` |

Detail pages render inside the shell; print/invoice pages stay outside. Header account
menu: Overview · My orders · My services · Sign out. Overview uses existing endpoints only.

**Wave 0 vs Wave 1:** the Wave 0 overview shows active orders, open service requests, active contracts, wallet and tier. The fields "next maintenance visit", "points", per-row counts on mobile, and project orders in "active orders" are delivered by FE-3 in Wave 1.

## 8. Delivery (Approach A)

- **Wave 0 — foundation (lead), `feature/redesign-foundation` worktree:** tokens, fonts,
  type scale, primitives, lint guard, media pipeline + approved set, header/footer/drawer,
  `(account)` layout + `/account`, `/help`, redirect, rewritten `MONTRA_DESIGN_SYSTEM.md`
  (and `MONTRA_REDESIGN_CONTRACT.md` brought in line or retired). Merged to master first.
- **Wave 1 — 3 engineers, parallel worktrees off Wave 0;** each edits only its cluster;
  shared files frozen (changes requested via the lead):
  - **FE-1 public:** home + video hero, services hub, installation, maintenance, studio
    landing, about, how-it-works, help content, projects-gallery, blog & guides indexes.
  - **FE-2 commerce:** items, categories, brands, product, prices, calculator,
    elevator-price, cart, checkout(+complete), shared cart.
  - **FE-3 account:** all `(account)` pages and their detail pages, auth screens.
  - Per-page DoD: template-based · 390px-first · light/dark · ar/en (no hardcoded `dir`) ·
    loading/empty/error states · passes lint guard · no behaviour/API changes.
- **Wave 2 — integration & QA:** screenshot matrix (every route × 390/768/1440 ×
  light/dark × ar/en) reviewed by lead + gallery artifact for owner; Lighthouse mobile on
  home/product/installation/checkout; vitest + Playwright + `tsc` green; sitemap unchanged,
  redirect + JSON-LD verified. Deploy only on owner's go.

## 9. Constraints & out of scope

- No backend/API/store/business-logic changes; keep all component public APIs.
- Do not add keys to `lib/i18n/translations.ts`; new strings use inline `locale` ternaries
  or per-feature string files.
- Admin dashboard, trader portal untouched. Cabin Studio tool panels: token migration only.
- New deps allowed only: none at runtime (fonts via `next/font`); ffmpeg used locally.
- Overlapping open branches (`feature/mobile-perf`, `feature/arabic-fuzzy-search`,
  `feature/deferred-shipping`, `feature/seo-brands-catalog`) rebase onto Wave 0 after it
  merges; Wave 0 keeps its diff to shared files minimal to ease that.
- Other Claude sessions share the main worktree: stage explicit paths only.

## 10. Known follow-ups for Wave 1

- Floating WhatsApp/chat buttons overlap `StickyActionBar` on phones.
- `AccountShell` `[&_.container]:px-0` is a stopgap; remove it once account pages are restyled.
- `robots.ts` `/projects` disallow also blocks `/projects-gallery` (prefix match); use `/projects$`-style rules.
- `CategoriesMenu` "مش لاقي القطعة؟" link should go to `/help`.
- ~15 pages using `bg-ink` now render navy; nested `text-foreground` children must switch to `text-navy-foreground`.
