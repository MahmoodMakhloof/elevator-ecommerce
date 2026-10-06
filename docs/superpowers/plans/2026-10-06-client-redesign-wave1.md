# Client Redesign — Wave 1 (Pages) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax. Three tracks run in **parallel worktrees** (FE-1, FE-2, FE-3); tasks inside a track run sequentially.

**Goal:** Rebuild every customer page on the Wave 0 foundation so the whole site reads as one premium, mobile-first Montra — without changing any behaviour, API call, URL or SEO output.

**Architecture:** Pages are recomposed from the Wave 0 primitives and six templates in `frontend-client/MONTRA_DESIGN_SYSTEM.md`. Business logic stays where it is; only JSX structure/classes change. Each track owns a disjoint file set; shared files are changed only in Task W1-0 (lead) or via the owner listed in "Shared file ownership".

**Tech Stack:** Next.js 16.3 App Router, React 19, Tailwind 4.1, Radix, lucide-react, framer-motion, vitest (node).

**Spec:** `docs/superpowers/specs/2026-10-05-client-redesign-design.md` (§4 homepage, §5 templates, §10 known follow-ups). **Design rules (binding, read fully):** `frontend-client/MONTRA_DESIGN_SYSTEM.md`.

**Note on plan form:** these are restyle tasks on existing pages — each task specifies the target structure, the primitives to use, the behaviour that must not change, and the verification. Code is not pre-written because the work is recomposition of existing JSX; implementers must read the current file first.

## Global Constraints

- Base: branch `feature/redesign-foundation` @ c6117bde. Tracks branch from it: `feature/redesign-fe1` (worktree `../elevator-redesign-fe1`), `feature/redesign-fe2` (`../elevator-redesign-fe2`), `feature/redesign-fe3` (`../elevator-redesign-fe3`). Never work in `/Users/mahmoodmakhloof/Projects/elevator-ecommerce`. Stage explicit paths only. Do not push; do not merge to master (master auto-deploys).
- Read `node_modules/next/dist/docs/` before using any Next API you are unsure of (this Next version has breaking changes).
- **No behaviour changes:** no API/store/business-logic edits; no URL changes; keep `revalidate`, `generateMetadata`, `generateStaticParams`, canonicals, every JSON-LD component, `notFound`/redirects, sr-only/visible h1 text, print/PDF/iframe logic, auth gates (`useRequireAuth`, login redirects).
- Do NOT edit `lib/i18n/translations.ts`. New copy: `locale === "ar" ? "…" : "…"` inline, professional Egyptian Arabic.
- Tokens only. The drift guard (`lib/design-lint/guard.test.ts`) must pass and every touched file's count must go DOWN to 0 where possible; after each task run `UPDATE_DESIGN_BASELINE=1 npx vitest run lib/design-lint` and commit the lowered `baseline.json` (it only writes min(old,new)). `bg-ink` → `bg-navy` + `text-navy-foreground` (nested muted text `text-navy-foreground/75`). No `dir="rtl"` literals — use `dir` from `useI18n()`; `dir="ltr"` only on phone/number/email runs.
- Primitives first: `PageHero`, `PageHeader` (`size="detail"` on detail pages), `Section`, `SectionHeader`, `MediaCard`, `TrustRow`, `StickyActionBar`, `BottomSheet`, `Table/THead/TBody/TR/TH/TD`, `CardGridSkeleton`, `StatusBadge` (+ `statusTone`), `EmptyState`, `ErrorState`, `Stat`, `Button` (`electric` = the ONE primary CTA per screen; `touch` size in sticky bars), `Card`. No raw `<button>` where `Button` fits; no hand-built card divs where `Card` fits; no local status maps.
- Mobile-first at 390px: tap targets ≥ 44px, inputs ≥ 16px, no horizontal page scroll (`document.documentElement.scrollWidth <= innerWidth`), primary action in `StickyActionBar` on service/product/flow pages, filters/sorts in `BottomSheet` on phones, grids 2 columns on phones for products/media tiles.
- Every data view has loading (skeleton matching layout), empty, and error (`ErrorState` with retry) states.
- Type scale only (`text-display/h1/h2/h3/body/small/caption`); no `text-[Npx]`; radius ≤ `rounded-xl` (cards `rounded-md`, media `rounded-lg`); shadow ≤ `shadow-lg`.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Per-task verification (paste real output in the report): `npx tsc --noEmit`; `npx vitest run`; `npx eslint <changed files>` (no NEW errors); `npx next build` (prerender fetch errors from a missing backend are expected); screenshots of every touched route at 390×844 and 1440×900 in ar-light, plus 390 en (localStorage `preferred-locale`='en') and 390 ar-dark (localStorage `montra-theme`='dark') via Chrome DevTools MCP on the dev server (`npx next dev -p <port>`; FE-1 3011, FE-2 3012, FE-3 3013; stop it after). If the local backend (:4422) is down, verify what renders and say so.

## Shared file ownership (only the owner edits; others request via the lead)

| File(s) | Owner |
|---|---|
| `components/ui/*`, `app/globals.css`, `lib/navigation/*`, `components/layout/*`, `components/account/AccountShell.tsx`, `lib/utils.ts`, `lib/design-lint/rules.ts` | Lead (W1-0) |
| `components/product/ProductCard.tsx`, `ProductGrid.tsx`, `ProductImagePlaceholder.tsx`, `components/cart/PriceChangeNotice.tsx` | FE-2 |
| `components/projects-gallery/*`, `components/home/*`, `components/guides/*`, `components/blog/*`, `components/services/booking/*`, `components/how-it-works/*`, `components/services/EmergencyCallout*`, `GuideFaq` | FE-1 |
| `components/projects/*` (ProjectCard for account, QuoteCard, BOMTable, ProjectForm, PrintProjectTemplate untouched), `components/services/request/*`, `components/cabin/CabinDepositCard*`, `components/orders/*`, `components/payments/*`, `components/wallet/*`, `components/loyalty/*`, `components/auth/*` | FE-3 |
| `lib/design-lint/baseline.json` | each track lowers only its own files' entries; conflicts resolved at integration by taking the per-file minimum |

## Review Focus

1. **Logic preserved inside restyled files** (checkout totals/drift guard, cart drift, returns splits, deposits, BOM/quote actions, calculator maths) — reviewers diff logic lines, not only classes.
2. **SEO output unchanged** — metadata, JSON-LD, h1 text, revalidate on every catalog/product/content page.
3. **English/LTR** on every restyled page (no hardcoded rtl; arrows flip).
4. **390px** — no horizontal scroll; sticky bars don't cover content or floating buttons.
5. **Print/PDF** paths: `project-orders/[id]` popup, `projects/[id]` printElement, `orders/[id]/invoice`, `/invoice/[id]` iframe.

---

## Task W1-0 (Lead, before tracks start): shared prerequisites

**Files:** `components/layout/WhatsAppButton.tsx`, `components/chat/ChatWidget.tsx`, `components/ui/sticky-action-bar.tsx`, `app/globals.css`, `components/layout/Footer.tsx`, `app/robots.ts`, `components/layout/PageContainer.tsx`, `components/account/AccountShell.tsx`, `components/ui/table.tsx`, `components/ui/bottom-sheet.tsx`

- [ ] Floating buttons vs sticky bar: `StickyActionBar` sets `document.documentElement.style.setProperty('--sticky-bar-h', '<px>')` via a ResizeObserver on mount (clears on unmount); WhatsApp and Chat launchers use `bottom-[calc(var(--sticky-bar-h,0px)+1.5rem)]` (and the WhatsApp offset above the chat). Pure helper `stickyOffset(px)` tested if extracted.
- [ ] `--primary` light lightness 43% (link AA on `--background` ≥ 4.5:1); update `lib/design-tokens.test.ts`; verify ratios numerically.
- [ ] Footer bottom bar: replace "Montra Marketplace" / "سوق قطع غيار المصاعد" with "مونترا" / full-company line from `FOOTER_TAGLINE` wording.
- [ ] `robots.ts`: make the `/projects` disallow exact (it currently prefix-blocks `/projects-gallery`); add a vitest test for the generated rules (gallery allowed, `/projects` and `/projects/` blocked).
- [ ] `PageContainer`: when rendered inside AccountShell it must not add container/padding. Implement via a React context `InsideAccountShell` provided by AccountShell; `PageContainer` renders `<div className="space-y-6">` when inside. Then remove the `[&_.container]:px-0 [&_.container]:py-0` stopgap from AccountShell (hand-written containers in account pages are FE-3's job — list them in the FE-3 brief).
- [ ] Table: `THead`/`TBody` merge `className` via `cn`; `Table` accepts `wrapperClassName`; `TH` defaults `scope="col"`. BottomSheet title `min-w-0`.
- [ ] Verify (tsc, vitest, build, screenshots of `/items/<any>` style sticky page later) and commit. Then create the three worktrees/branches from the resulting head.

---

## Track FE-1 — Public & brand (worktree `../elevator-redesign-fe1`)

### FE1-1: Service landing template — `/services`, `/services/installation`, `/services/maintenance`
**Files:** `app/services/ServicesContent.tsx`, `app/services/installation/InstallationContent.tsx`, `app/services/maintenance/MaintenanceContent.tsx` (+ page.tsx untouched except imports), `components/services/EmergencyCallout*`, `GuideFaq` (classes only).
- Structure per spec §5 Service landing: `PageHero variant="navy"` (photo variant later in FE1-8) with eyebrow, h1, one-line value prop, actions (`electric` احجز معاينة → existing booking href with its `?type=`; `outline` واتساب) → benefits (3–4 `Card`s, icon + title + one line) → process steps (numbered, horizontal on md+, vertical on phones) → "starts from" pricing block where the current page already shows a price/fee (do not invent numbers) → FAQ (existing `GuideFaq`) → `StickyActionBar` on phones with the same two actions.
- `/services` hub: intent grid of the three services + calculator + Cabin Studio + project quote using `Card` tiles (MediaCard once media lands), each with one-line benefit and CTA.
- Keep `ServiceJsonLd`, metadata, existing hrefs, site-config phone. Remove hardcoded `dir={…}` root attr if it duplicates `<html dir>`; remove `min-h-screen pb-20`.
- [ ] Implement · [ ] verify (global list) · [ ] lower baseline · [ ] commit

### FE1-2: Editorial template — `/about`, `/warranty`, `/terms`, `/privacy`
**Files:** `app/about/page.tsx` (split into server `page.tsx` with `metadata` + `AboutContent.tsx` client, keeping copy), `app/warranty/WarrantyContent.tsx`, `app/terms/*Content.tsx`, `app/privacy/*Content.tsx`.
- `PageHero variant="navy"` (about) / `variant="compact"` (warranty/terms/privacy); body in `max-w-[68ch]` measure, `text-body`; desktop TOC (sticky, `hidden lg:block`, anchors from section ids) on terms/privacy/warranty; `Section` rhythm; remove `overflow-x-hidden` masks after fixing the real overflow.
- About adds the company story bands with `Stat` trust numbers ONLY if the numbers already exist in the page or site config (do not invent).
- [ ] Implement · [ ] verify · [ ] baseline · [ ] commit

### FE1-3: How it works — `/how-it-works`
**Files:** `app/how-it-works/page.tsx` (1071 lines → split into `HowItWorksContent.tsx` + section components under `components/how-it-works/`), `FlowDiagram.tsx`, `AfterYouOrder.tsx`.
- Keep every anchor id and the sticky in-page nav (restyle as a horizontal chip bar with `scroll-snap`, ≥ 44px chips). Navy hero via `PageHero`. Each section via `Section` + `SectionHeader`. Mixed ink/foreground fixed.
- [ ] Implement · [ ] verify (anchors still scroll correctly under the sticky header) · [ ] baseline · [ ] commit

### FE1-4: Proof — `/projects-gallery`, `/projects-gallery/[id]`
**Files:** both pages, `components/projects-gallery/*`.
- Remove hardcoded `dir="rtl"` (use a client wrapper or rely on `<html dir>`). Hero `PageHero variant="navy"`; grid of project cards 1→2→3 columns with photo-first cards (`rounded-lg`, `aspect-[4/3]`). Detail: gallery + facts list + CTA "ابدأ مشروعك" (electric) + StickyActionBar on phones. Keep `generateMetadata`, `JsonLd`, `BreadcrumbJsonLd`, ISR.
- [ ] Implement · [ ] verify · [ ] baseline · [ ] commit

### FE1-5: Knowledge — `/blog`, `/blog/[slug]`, `/guides`, `/guides/[slug]`
**Files:** blog pages, `components/blog/*`, guides pages, `components/guides/*` (GuideArticle, GuideHubGrid, GuideHubHero, GuideExplorer, etc.).
- Remove every hardcoded `dir="rtl"` in guides components. Blog index: `PageHero variant="compact"` + category chips (scroll-snap) + `BlogCard` grid; add `ErrorState`. Article pages: editorial measure, related cards. Guides hub keeps the 3D explorer but loads it only on md+ (phones get a static illustration/fallback to protect performance); filter chips ≥ 44px. Keep `BlogJsonLd`, `GuideJsonLd`, `generateStaticParams`, metadata.
- [ ] Implement · [ ] verify · [ ] baseline (GuideArticle 7, GuideHubHero 2, GuideHubGrid 1, guides page 1 → 0) · [ ] commit

### FE1-6: Flows — `/services/book`, `/design-cabin/review`
**Files:** `app/services/book/BookServiceContent.tsx`, `components/services/booking/*`, `app/design-cabin/review/page.tsx`.
- Flow template: minimal focus layout, clear step indicator (current/complete/upcoming, ≥ 44px targets, labels visible on md+, "خطوة ٢ من ٤" on phones), single column on phones, `StickyActionBar` holding Back/Next/Submit. **Do not change** step order, payloads, draft hook, auth redirect (`LOGIN_REDIRECT`), fee/payment-details loading, receipt upload; cabin review: store hydration, quote throttling, `submitCabinDesign`, login redirect.
- [ ] Implement · [ ] verify (walk the booking flow to the review step with the backend if available) · [ ] baseline (BookServiceContent 1, StepElevator 2 → 0) · [ ] commit

### FE1-7: Homepage structure (spec §4) — without final media
**Files:** `app/page.tsx` (keep metadata/ISR/fetches), `components/home/**`.
- Order: hero → "محتاج إيه؟" 4 intent tiles (2×2 on phones) → promo strip (admin banners from the existing `/banners` fetch, slim, swipeable; reuse/rename `BannersCarousel`) → installation (3 steps + calculator teaser link) → Cabin Studio (3D viewer md+ only; phones get a static poster image from `/materials/...` or a token panel + CTA) → maintenance (repair now vs monthly contract) → spare parts (category snap row + `FeaturedProductsSection`) → proof (`MontraReviewsSection` + gallery teaser + stats that already exist) → for contractors (BOM CTA) → knowledge (3 guide cards from `content/guides`) → final CTA (navy; inspection + WhatsApp).
- Hero now: `PageHero variant="navy"` with headline "مصعد يليق بمبناك.", sub "تركيب · صيانة · كبائن · قطع غيار — بضمان مكتوب", actions (electric احجز معاينة full-width on phones; outline واتساب; ghost ابحث عن قطعة → opens search or links `/items`), `TrustRow tone="onNavy"` (rating only if `hasPublicRating`, ضمان مكتوب, توصيل لكل المحافظات). Intent tiles use `Card` + icon until media lands.
- Fix CabinShowcaseSection (27 violations), HomeHero (7), etc. Delete dead code only if no importers.
- [ ] Implement · [ ] verify (Lighthouse mobile on `/`: record LCP/CLS) · [ ] baseline · [ ] commit

### FE1-8 (after media Tasks 11–12 land): video hero + photos
- Home hero → `PageHero variant="video"` with `HERO_VIDEO`; intent tiles → `MediaCard` with `media(...)`; service landings and gallery/about heroes → `variant="photo"` with their media ids; drawer tiles already handled in Wave 0 Task 12.
- [ ] Implement · [ ] verify Lighthouse mobile LCP < 2.5 s, CLS < 0.1 · [ ] commit

---

## Track FE-2 — Commerce (worktree `../elevator-redesign-fe2`)

### FE2-1: ProductCard + ProductGrid (shared — announce changes in report)
**Files:** `components/product/ProductCard.tsx`, `ProductGrid.tsx`, `ProductImagePlaceholder.tsx`.
- Grid: `grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 xl:grid-cols-4` (phones 2 columns). Card: compact mobile layout (image `aspect-square` on phones, `aspect-[4/3]` md+), name `text-small font-medium line-clamp-2`, price `text-h3 text-foreground` (electric is reserved for the CTA), favourite button `h-11 w-11` `Button variant="ghost" size="icon"`, add-to-cart `Button` (`electric` only on product detail; `default` in grids), stock badge via `Badge`. Remove `hover:-translate-y-1` (use `hover-lift`). Keep props `{item, priority}`, `isUnpriced`, availability disable rule, favourites mounted-gate, image `onError` placeholder, `productPath`.
- [ ] Implement · [ ] verify on `/items`, `/` (featured), `/favorites` · [ ] baseline (ProductCard 3 → 0) · [ ] commit

### FE2-2: Catalog browser — `/items`, `/categories/[slug]` browsing
**Files:** `components/catalog/CatalogBrowser.tsx` (split: `CatalogToolbar`, `CatalogFilters`, `CatalogResults` in `components/catalog/`), `app/items/page.tsx` (add visible `PageHeader` "قطع الغيار" keeping the sr-only→visible h1 text identical), `app/categories/[slug]/page.tsx` (breadcrumb + `PageHeader` with the same `content?.h1Ar ?? name` h1).
- Phones: toolbar row (search, Filter button with active count `Badge`, sort) → filters in `BottomSheet` with "عرض النتائج" footer `Button`; desktop keeps the sticky sidebar. Active filter chips (`Button size="sm" variant="secondary"`, removable). List view keeps working. Keep: Suspense around `useSearchParams`, `initialItems` seeding, debounce, load-more, `lockedCategoryId`, all API calls.
- [ ] Implement · [ ] verify filter → results on phones and desktop · [ ] baseline (CatalogBrowser 4 → 0) · [ ] commit

### FE2-3: Categories, brands, prices
**Files:** `app/categories/CategoriesClient.tsx` (polish only), `app/brands/page.tsx`, `app/brands/[slug]/page.tsx`, `app/prices/page.tsx`, `components/catalog/CategoryGuide.tsx`, `CategoryMarketSnapshot.tsx`.
- Categories: photo-first tiles (existing category images) 2-col phones. Brands: `PageHeader` + logo/name tiles; brand page uses `ProductGrid` instead of its own grid. Prices: `PageHeader`, per-category `Table` (wrapped scroll on phones or stacked rows ≤ md), "last updated" kept. Keep all JSON-LD/metadata/revalidate.
- [ ] Implement · [ ] verify · [ ] baseline · [ ] commit

### FE2-4: Product detail — `/items/[slug]`
**Files:** `components/product/ItemDetailClient.tsx` (split gallery / buy box / specs / related into `components/product/detail/*`).
- Gallery `rounded-lg`, thumbnails as `Button variant="ghost"` ≥ 44px; buy box: name `text-h1`, price `text-display`, availability `Badge`, lead time, quantity stepper (≥ 44px), electric add-to-cart, trust row (`montraRating`, governorates, warranty); specs as a `dl` card; related as a snap row of `ProductCard`. Replace the hand-rolled mobile buy bar with `StickyActionBar` (stepper + total + electric add). Keep `isUnpriced`, availability, `handleAddToCart`, `ProductJsonLd` (in page), redirects.
- [ ] Implement · [ ] verify · [ ] baseline (ItemDetailClient 8 → 0) · [ ] commit

### FE2-5: Calculator — `/elevator-price-calculator`, `/elevator-price/[slug]`
**Files:** `components/calculator/CalculatorLanding.tsx`, `ElevatorCalculator.tsx`.
- `PageHero variant="navy"` + calculator card; inputs as `Select`/segmented `Button`s ≥ 44px; result card with range in `text-display`, breakdown `Table`; CTA electric "احجز معاينة" + `StickyActionBar` on phones; add a "أسعار حسب نوع المبنى" section linking every `/elevator-price/*` scenario (spec §3). `ink-foreground` → `navy-foreground`. **Estimate maths untouched.**
- [ ] Implement · [ ] verify both routes · [ ] baseline · [ ] commit

### FE2-6: Cart — `/cart`, `/cart/share/[token]`
**Files:** `app/cart/page.tsx` (split into `components/cart/*`), `app/cart/share/[token]/CartShareClient.tsx`.
- `PageHeader`; line items as `Card` rows (image, name, price, stepper ≥ 44px, remove `Button variant="ghost" size="icon"` with aria-label); summary `Card` (sticky on lg); `StickyActionBar` on phones with total + electric "إتمام الطلب"; `PriceChangeNotice` kept. Share page: remove `dir="rtl"` literal. **Totals, drift, loyalty logic untouched.**
- [ ] Implement · [ ] verify · [ ] baseline · [ ] commit

### FE2-7: Checkout, completion, public invoice
**Files:** `app/checkout/page.tsx` (930 lines → split presentational sections into `components/checkout/*`, logic stays in the page or a `useCheckout` hook moved verbatim), `app/checkout/complete/page.tsx`, `app/invoice/[id]/page.tsx` (classes only).
- Flow template: step indicator (العنوان · الشحن · الدفع · المراجعة) reflecting the existing numbered sections; single column on phones; order summary collapsible on phones; `StickyActionBar` with total + electric "تأكيد الطلب". Payment copy must match the no-COD model (bank transfer full or deposit; balance on delivery). **Do not change**: `createOrder` payload, shipping estimate, section gating, loyalty, transfer/deposit amounts, `checkAvailability` + price-drift guard, `orderSubmitted`. Invoice: classes only; iframe/print/PDF untouched.
- [ ] Implement · [ ] verify (place a test order end-to-end if the backend is up; otherwise walk UI states) · [ ] baseline · [ ] commit

---

## Track FE-3 — Account (worktree `../elevator-redesign-fe3`)

Common to all FE-3 tasks: pages inside AccountShell must not render their own `container`/padding (W1-0 makes `PageContainer` shell-aware; replace hand-written `container mx-auto …` wrappers with `PageContainer` or nothing). Replace local status maps with `<StatusBadge status label={existingLabel} />` (keep each page's label text). Delete in-page sub-nav that duplicates shell tabs. Detail pages: `PageHeader size="detail"` with a back link (`ArrowRight` + `ltr:rotate-180`). Add missing `ErrorState`s.

### FE3-1: Overview + Wave-0 deferrals — `/account`
- Add (from existing endpoints only): next maintenance visit (from contracts' visit data if present in `MaintenanceSubscription`), project orders in "active orders", per-row counts on the mobile menu rows. Fix inline h1 → `PageHeader`.
- [ ] Implement · [ ] verify · [ ] commit

### FE3-2: Orders — `/orders`, `/orders/[id]`, `/orders/[id]/review`
- List: remove header sub-nav buttons (shell tabs cover them); metric tiles → `Stat`; status segments as `Button` chips ≥ 44px; rows as `Card`s with `StatusBadge`. Detail (866 lines — split into `components/orders/detail/*`): timeline, items, payment (`OrderPaymentReceiptCard` untouched), totals; `ErrorState`. Review: star rating as accessible radio group (`role="radiogroup"`, ≥ 44px stars).
- Keep `cancelOrder`, `orderPaymentLabel`, `createReview`.
- [ ] Implement · [ ] verify · [ ] commit

### FE3-3: Cabin & project orders — `/cabin-orders`(+[id]), `/project-orders`(+[id])
- Remove duplicate "my account" breadcrumb badges/back-links; `PageHeader`; `StatusBadge`; project-order detail table → `Table`. **The print popup (`handlePrint`, `#print-order-content`) must remain byte-identical in output** — do not touch its markup or styles. `CabinDepositCard`/`CabinDesignSummary` logic untouched.
- [ ] Implement · [ ] verify (trigger print preview) · [ ] commit

### FE3-4: Projects — `/projects`, `/projects/new`, `/projects/[id]`
- List: `PageHeader` + actions (electric "طلب عرض سعر جديد"); cards. New: Flow template (bare route) with step indicator and `StickyActionBar`; `ProjectForm` behaviour untouched. Detail (644 lines → split): lifecycle, quotes, BOM; table → `Table` with mobile stacked rows; `printElement`/`PrintProjectTemplate` untouched; quote accept/reject + BOM confirm untouched; baseline 2 → 0.
- [ ] Implement · [ ] verify (print) · [ ] commit

### FE3-5: Returns — `/returns`, `/returns/[id]`, `/returns/new/[orderId]`
- List/detail: `StatusBadge` with existing labels; split-return groups as nested `Card`s; refund section clear. New (bare flow, 844 lines → split): step indicator, item selection cards ≥ 44px, quantity steppers, reason `Select`, `StickyActionBar` submit; raw buttons → `Button`. Keep split logic, refund method labels, `createReturnRequest` + error mapping, `cancelReturn`.
- [ ] Implement · [ ] verify · [ ] baseline (returns page 1 → 0) · [ ] commit

### FE3-6: Services — `/service-requests`(+[id]), `/maintenance`
- `STATUS_META` → `StatusBadge` (keep labels/tones semantics); detail: timeline + quote + visit + report cards consistent `Card`s; `ErrorState`. Maintenance: contract cards, invoices `Table`, receipt upload untouched. Keep cancel/accept/decline/receipt/renewal calls and "covered by deposit".
- [ ] Implement · [ ] verify · [ ] commit

### FE3-7: Money & profile — `/wallet`, `/rewards`, `/favorites`, `/profile`
- Wallet: balance hero card (navy), transactions as list/`Table`; `WalletTopUpCard` untouched. Rewards: `RewardsContent` inline h1 → `PageHeader`; container removed when inside shell (rewards is public — keep it looking right when logged out, bare). Favorites: `ProductGrid` (now 2-col phones). Profile: sections as `Card`s with forms ≥ 16px inputs; `updateUserProfile`, `WhatsAppLinkCard` untouched.
- [ ] Implement · [ ] verify (logged out `/rewards` and `/favorites` too) · [ ] commit

### FE3-8: Support — `/support`, `/support/new`, `/support/[id]`
- `statusConfig` → `StatusBadge`; ticket thread as chat-style bubbles (start/end aligned by author, logical props); new ticket = Flow (bare) with `StickyActionBar`; `ErrorState`s. Keep `createTicket` and reply logic.
- [ ] Implement · [ ] verify · [ ] commit

### FE3-9: Auth — `/login`, `/register`, `/forgot-password`, `/reset-password`
**Files:** pages + `components/auth/*` (+ `auth-experience.module.css` → move to Tailwind tokens if simple, else tokens-only CSS).
- Split layout on lg (form + navy brand panel with full-company value props), form-only on phones (showcase hidden); inputs ≥ 16px; password toggle `Button variant="ghost" size="icon"` with aria-label; electric submit; `ErrorState`/inline errors. Keep redirects (`safe-redirect`), auth calls, reset token handling. Baseline `business-showcase` 2 → 0.
- [ ] Implement · [ ] verify · [ ] commit

---

## Wave 2 — Integration & QA (lead)

- [ ] Merge FE-1, FE-2, FE-3 branches into `feature/redesign-foundation` (resolve `baseline.json` by per-file minimum); full `tsc`, vitest, eslint (no new errors vs master), build.
- [ ] Screenshot matrix: every route × 390/768/1440 × ar-light/ar-dark/en-light → publish a gallery artifact for the owner.
- [ ] Lighthouse mobile on `/`, `/items/<slug>`, `/services/installation`, `/checkout`: LCP < 2.5 s, CLS < 0.1.
- [ ] Playwright e2e (repo `e2e/`) green; fix selectors that relied on old copy.
- [ ] SEO diff: for 20 representative URLs compare `<title>`, meta description, canonical, h1, JSON-LD between master build and branch build — must be identical except intended copy (homepage title/description per Wave 0).
- [ ] Whole-branch final review (most capable model) → one fix wave → owner approval → merge to master (owner's go; auto-deploys).
