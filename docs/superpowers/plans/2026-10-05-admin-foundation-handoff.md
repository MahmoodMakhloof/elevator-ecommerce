# Admin Foundation — Hand-off to Sub-projects 2–4

Branch `feature/admin-foundation` (sub-project 1) delivered tokens, dark mode, UI kit, nav model, primitive kit,
shell, Cmd+K palette, design docs and 3 pilot pages. This file carries what the next sub-projects must pick up.

## Open before/at merge
- **Superadmin pages not browser-checked** (`/dashboard/admins`, `/dashboard/danger-zone`): no local superadmin
  account exists. Check once with a superadmin login at 1440 light + dark (render, confirm dialogs open/cancel,
  both entries visible in sidebar + palette).

## Deferred minors (safe to wait)
- ~~`usePrompt`: a second `prompt()` while one is open orphans the first promise.~~ **Done (sub-project 2 final sweep):** the superseded prompt now resolves `null`.
- `useAsync`: no explicit unmount guard (harmless on React 19).
- `formatRelativeTime` rounds before thresholds ("٦٠ دقيقة"); `normalizeArabic` doesn't fold ؤ/ئ or digits.
- Nav: palette-only pages (`/returns/analytics`) don't highlight their parent sidebar item; trailing-slash paths lose breadcrumbs.
- Shell: clicking the header of the group holding the active page writes collapsed state; MobileNav keeps a zoom-out close animation.
- Palette "/" shortcut ignores modifier keys / IME composition.
- `ResponsiveTable` has no `flush` prop — the overview uses child selectors to drop its frame.
- Overview fetches the full `getOrders()` list for 8 rows → needs a limited endpoint (sub-project 4).
- The same unlayered `*:focus-visible` rule and Radix `dir` default likely exist in frontend-trader / frontend-client.

## Sub-project 2 hand-off (from the browser sweep) — status after sub-project 2
Sub-project 2 migrated 61 pages onto the admin kit; `lib/design/legacy-pages.ts` now lists only the 10 sub-project-3 pages
(analytics, orders/[id], cabin-orders/[id], cabin-catalog, bom-patterns new/[id]/[id]/edit, projects/[id], projects/[id]/offers,
traders/[id]). The hygiene test enforces tokens + logical direction on every other page.

**Dark-mode offenders:**
- [x] /dashboard/financial/traders money pills — migrated (Money + tokens).
- [ ] /dashboard/orders/[id] badges and text-purple-600 commission figures — sub-project 3 (page + `components/orders/OrderTimelineCard.tsx`, `SubOrderControls.tsx`).
- [x] /dashboard/cabin-orders list — StatusBadge with `lib/cabin-orders.ts` tones. [ ] /cabin-orders/[id] — sub-project 3.
- [x] /dashboard/cabin-manufacturers badges — migrated.
- [x] /dashboard/traders reliability badge + commission-balance pill — token tones.
- [ ] /dashboard/traders/[id] legacy classes + gradient H1 — sub-project 3.
- [x] text-red-600 numbers on /dashboard/projects and /dashboard/stock — token colours. [ ] /dashboard/analytics (+ `components/analytics/OperationsAnalytics.tsx` `text-emerald-600`/`text-red-600`) — sub-project 3.
- [x] Gradient H1s / private headers on activity, support, stock, categories, brands, traders, users, notifications, traders/new — all on PageHeader. Only traders/[id] keeps one (sub-project 3).
- [x] /dashboard/projects legacy gradient KPI cards — StatCard.

**Mobile / tables:**
- [x] No page-level horizontal scroll at 375 or 1440, light or dark, on any migrated route (final sweep).
- [ ] ItemsTable (/dashboard/items) is still a table that scrolls inside its own bordered container at 375 (tokens/direction are clean; card layout not done). Convert to ResponsiveTable cards when the items page is next touched.
- [x] /dashboard/traders filter selects — kit Select (`h-9 sm:w-[160px]`).
- [ ] Items page header at 375: electric CTA still wraps to its own row after تصدير/استيراد (acceptable; unchanged).

**Other observations (unchanged, outside sub-project 2):** palette ranking of label vs keyword matches; dev "N" indicator at
375 (dev only); frontend-trader / frontend-client `*:focus-visible` + Radix-dir sync; local DB is thin (banners, brands, support,
maintenance, wallet transactions and order deposits are empty locally, so their dense/detail states were checked only as
empty / not-found states).

## Deferred from sub-project 2
**Kit-level fixes (do once in the kit, not per page):**
- `useAsync` (`lib/use-async.ts`) keeps the previous deps' data when deps change: after a failed fetch, server-filtered lists
  (cabin-orders, cabin-manufacturers, and likely every server-filtered list) show the previous filter's rows. Expose
  `isStale`/clear on deps change, and add a loading cue while `loading && data` (dim the list). Fold in the finance pages that
  swap the table for ErrorState on a failed reload instead of keeping data + toast.
- `SearchInput` clear (×) does not cancel a pending debounce — the old query can fire after clearing.
- Add a `--qr-surface` token (white in both themes) for the WhatsApp QR box and the company-logo preview; InstaPay QR `marginSize` 4.
- Money / number precision: Money rounds sub-pound review prices; pricing band edges and their validation message go through
  `formatNumber` rounding (use `decimals`); wallet ignores the transaction currency (EGP-only); `formatPercent` lives in
  `lib/projects.ts` and should move to `lib/format`; returns/analytics approval rate rounded to 0 decimals.
- Light-mode `warning` Badge (`text-warning` on `bg-warning-soft`) measures ~2.8:1 (e.g. the overview count badge) — darken
  `--warning` for text use or add a `--warning-text` token.
- Lint hygiene test does not enforce `dark:` overrides or raw `<button>`/private status maps (§6/§8).

**Owner decisions needed:**
- Trader activate/deactivate has no confirmation (kept as before) — add `useConfirm`?
- Wallet debit amounts show no minus sign — OK to show `−`?
- Finance trader-detail cards: له − عليه ≠ الصافي (backend semantics) — what should the cards mean?

**Per-page polish (low severity):**
- returns/analytics StatusBadge lacks `RETURN_STATUS_TONES` override + PROCESSING label.
- order-deposits: dead reason toast; support/[id]: error toast leaves a dangling colon when the server sends no message (adopt `apiErrorText`).
- cabin-manufacturers/[id]: delete error drops the backend counts; stale "verbatim" comment; silent failed refresh after save;
  currency row beside EGP-only Money; `lib/cabin-orders.ts` header comment inaccurate.
- projects: cancelled StatCard lacks emphasis; total hint flashes 0 while loading; coverage retry has no feedback; signals mobile "—" badge.
- `CATEGORY_NOT_LEAF` error string is colloquial (`lib/i18n`); stock min-stock Enter can double-submit.
- Blog editor focus returns to the link button after the dialog; sections name placeholder duplicates the Arabic example.
- notifications row buttons not disabled while another row is marking; activity mobile title truncation; danger-zone
  archive column unlabeled on mobile; colloquial long copy in CalculatorTab / WhatsApp cards.
- Intermediate commit 8184d4ae fails the hygiene test (matters only for bisect).
- Not browser-checked with data locally: maintenance/[id], support/[id], order-deposits table, banners/brands edit, wallet transactions.

## Sub-project 3 notes
- The 10 heavy pages are the only `LEGACY_PAGES` entries; remove each in the commit that migrates it (the hygiene test then enforces it).
- cabin-orders/[id] must import the status tones/labels from `lib/cabin-orders.ts` (the list page already does) — no private map.
- Feature components still carrying raw palette classes are used only by heavy pages: `components/orders/OrderTimelineCard.tsx`
  and `components/orders/SubOrderControls.tsx` (orders/[id], ~29 hits each), `components/analytics/OperationsAnalytics.tsx`
  (analytics, `text-emerald-600`/`text-red-600`). Migrate them with their pages.
- Intentional exceptions (leave): `components/brand/MontraLogo.tsx` + `montra-glyphs.ts` brand hex fills;
  `components/shell/MobileNav.tsx` `!left-auto` override of the base Dialog's physical offset (paired with `!start-0`).
- Reuse the sub-project-2 patterns: Money `decimals` only on reconciliation figures; failed reload with data → toast once and keep
  the data; settings-style "load failed → ErrorState, hide the form" for anything that saves money settings; UI must not offer
  actions the backend always refuses (see users/[id]).
