# Montra Design System — "Architectural Blue" (2026-10-05)

Contract for every page in `frontend-client`. Spec: `docs/superpowers/specs/2026-10-05-client-redesign-design.md`.
Rule of thumb: **tokens, not values; primitives, not hand-built divs; templates, not bespoke layouts.**

## 1. Brand & audience
- Montra is a **full elevator company**: new-elevator installation, maintenance (one-off repair + monthly contract),
  Cabin Studio, and spare parts. It is no longer "a parts marketplace" — never lead a page with the parts story only.
- Owner brief: **easy, confident, premium, professional**. Calm, engineered, generous whitespace, one clear action per screen.
- Most clients are on **phones** (Egypt/Gulf, mid-range Android, 4G). Design at 390px first, then scale up.
- Arabic is primary (RTL). Naming: قطع الغيار · مصعد (headings) · عقد صيانة vs طلب خدمة · مشاريعي vs مشاريع نفذناها.

## 2. Color tokens (`app/globals.css`, HSL channels, light + `.dark`)
Use only Tailwind token classes (`bg-primary`, `text-muted-foreground`, `border-border` ...). Never hex, `rgb()`, or palette classes (`bg-blue-500`, `text-white`).

| Token | Use |
|---|---|
| `background` / `foreground` | page canvas / body text |
| `surface`, `surface-raised` | recessed section bands (`Section tone="surface"`), table heads |
| `card` / `card-foreground`, `popover` | raised cards, menus, dialogs |
| `primary` / `primary-hover` / `primary-foreground` | logo blue `#0A7BE8` (dark: `#4FA8FF`): links, default buttons, active states |
| `logo-wing` / `logo-shaft` | the logo duotone at exact brand values (`#0A7BE8`/`#0A3F8F`, dark `#4FA8FF`/`#1F74DB`). **Only** `MontraLogo` uses them; UI `primary` is the logo blue darkened to `#0974D7` so white text passes AA |
| `navy` / `navy-foreground` | hero bands, footer, feature panels. **Navy in both themes.** Children on navy use `text-navy-foreground`, never `text-foreground` |
| `ink` / `ink-foreground` | **deprecated alias of navy.** Do not use in new code; migrate to `navy` when touching a file |
| `electric` / `electric-hover` / `electric-foreground` | **Reserved:** ONE primary CTA per screen (`Button variant="electric"`) + focus ring. Not for decoration |
| `scrim` / `scrim-foreground` | fixed dark wash for text over photography |
| `accent` / `accent-foreground` | soft tonal chips, active nav |
| `muted`, `muted-foreground`, `secondary` | neutral fills, secondary text |
| `border`, `border-strong`, `input`, `ring` | hairlines (always `border-border`), input borders, focus ring |
| `success`, `warning`, `destructive`, `info` (+ `-soft`, `-foreground`) | status only; get them through `StatusBadge`, not by hand |

Shadows: `shadow-xs|sm|md|lg`, `shadow-primary`, `shadow-electric`. Banned: `shadow-xl`, `shadow-2xl`.

## 3. Typography
- Fonts via `next/font` in `app/layout.tsx`: **IBM Plex Sans Arabic** (400/500/600/700) + **IBM Plex Sans** (Latin), exposed as `--font-sans`. Don't load other fonts.
- Type-scale utilities (fixed on phones, `clamp()` up to desktop). **Use only these; `text-[Npx]` is banned.**

| Class | Size (mobile → desktop) | Use |
|---|---|---|
| `text-display` | 34 → 56px | home/landing hero only |
| `text-h1` | 28 → 44px | the one page title (`PageHeader`/`PageHero` set it) |
| `text-h2` | 22 → 32px | section titles (`SectionHeader`) |
| `text-h3` | 18 → 22px | card/panel titles |
| `text-body` | 16px | paragraphs (min input text is also 16px) |
| `text-small` | 14px | secondary text, table cells |
| `text-caption` | 12px | meta, legal |

- **Never letter-space Arabic.** `:lang(ar)` already resets tracking on headings and `tracking-*`; don't fight it.
- Weights: 400/500/600/700 only (`font-semibold` is real now).

## 4. Geometry, depth, spacing
- Radius: `rounded` = 10px (buttons, inputs, chips; `--radius-base`) · `rounded-md` 12px (cards, dialogs) · `rounded-lg` 16px (hero/media panels) · `rounded-xl` 20px max · `rounded-full` for pills/avatars. **`rounded-2xl|3xl` banned.**
- Depth: hairline `border border-border`; cards rest at `shadow-sm`, hover `shadow-md`. Blur only on the sticky header.
- Spacing: `Section` = `py-14 md:py-24`; cards `p-5 md:p-6`; container gutters `px-4 sm:px-6 lg:px-8`.
- Dark mode is class-based (`.dark`, `dark:` variant follows the class). Every page must work light + dark with tokens alone.

## 5. Primitives (`components/ui/*`) — use these, don't hand-build
| Primitive | Usage |
|---|---|
| `Button` | `variant`: `default` (primary) · `electric` (the one CTA) · `secondary` · `outline` · `ghost` · `link` · `destructive` · `success`. `size`: `sm` · `default` · `lg` · `xl` · `touch` (h-11, text-base: **use on mobile-primary actions**) · `icon`. `asChild` wraps `Link`. Never a raw `<button>` |
| `Card` (+`CardHeader/Title/Description/Content/Footer`) | any boxed content. No hand-built `rounded border bg-card` divs |
| `Badge` | generic pill: `default primary secondary outline success warning destructive info electric` |
| `StatusBadge` | `<StatusBadge status={order.status} label={t(..)} />`. Colour comes from `statusTone()` in `lib/status.ts` (`success\|warning\|info\|destructive`; unknown → `info`). **Never write a local status→colour map**; add new statuses to `lib/status.ts` |
| `PageHero` | page-top hero. `variant="video"` (home; `video={{poster, sources}}`, poster is the LCP image, video mounts after idle, off for reduced-motion/saveData) · `"photo"` (`image={{src,alt}}`) · `"navy"` · `"compact"` (no media, surface band). Props: `eyebrow title description actions children` |
| `PageHeader` | title block for catalog/account/flow pages. `size="page"` (h1) or `"detail"` (h2-size, for detail pages). Props: `title description breadcrumb actions` |
| `Section` | the one section wrapper: `tone="default"\|"surface"\|"navy"`, includes container + rhythm. One `Section` per page band |
| `SectionHeader` | in-section heading: `eyebrow eyebrowVariant title description align="start"\|"center"` |
| `MediaCard` | photo tile link: `href image={{src,alt}} title description meta sizes`. Intent tiles, categories, guides, gallery |
| `TrustRow` | icon + label proof row: `items={[{icon,label}]} tone="default"\|"onNavy"` (ضمان مكتوب · توصيل لكل المحافظات ...) |
| `StickyActionBar` | mobile-only (hidden `md+`) fixed bottom bar with safe-area padding and a spacer; children share width. Primary action of service/product/flow pages |
| `BottomSheet` | `open onOpenChange title footer closeLabel` — filters, sorts, selects on mobile (not inline dropdowns) |
| `Table`, `THead`, `TBody`, `TR`, `TH`, `TD` | the only table. Wrap in an `overflow-x-auto` container; on phones prefer cards for primary lists |
| `CardGridSkeleton` | `count media className` — `loading.tsx` for any card grid |
| `EmptyState` | `icon title description action` — every list needs one |
| `ErrorState` | `title description onRetry retryLabel` — every fetch needs one |
| `Stat` | KPI tile: `value label delta deltaPositive icon` |

Also available: `Input`, `Select`, `Textarea`, `Checkbox`, `Dialog`, `Tabs`, `Alert`, `Skeleton`, `DropdownMenu`. Keep existing public APIs; don't fork primitives per page.

## 6. Page templates — every page is one of six
| Template | Pages | Structure |
|---|---|---|
| Service landing | services hub, installation, maintenance, studio landing | photo `PageHero` → benefits → steps → starts-from price → FAQ → `StickyActionBar` (mobile) |
| Catalog | items, categories, brands, prices | `PageHeader` → filter bar (`BottomSheet` on mobile) → product grid (2 cols mobile) |
| Detail | product, guide, blog post, gallery item | media → content → related; product: sticky add-to-cart bar on mobile |
| Flow | cart, checkout, services/book, projects/new, returns/new, `/design-cabin/review` | focused layout, step indicator, single column, sticky primary action |
| Account | all logged-in pages | inside `AccountShell` (see §8) |
| Editorial | about, how-it-works, help, warranty, terms, privacy | photo/navy hero, 68ch measure, desktop TOC |

## 7. Mobile rules (390px first)
- Tap targets ≥ 44px (`Button size="touch"`/`lg`+); inputs ≥ 16px text (no iOS zoom).
- Primary action on service/product/flow pages lives in `StickyActionBar`.
- Filters/sorts/selects open in `BottomSheet`.
- **No horizontal page scroll.** Only snap carousels scroll sideways. Max 1 video per page.
- LCP < 2.5s, CLS < 0.1: the hero poster/first image gets `priority`; reserve image aspect ratios; use skeletons, not spinners.
- Known: floating WhatsApp/chat buttons can overlap `StickyActionBar` (Wave 1 follow-up).

## 8. Navigation & IA
- **Never hardcode nav links in pages.** Single sources: `lib/navigation/site-nav.ts` (`MAIN_NAV`, `PRIMARY_CTA`, `INTENT_TILES`, `UTILITY_LINKS`, `FOOTER_COLUMNS`, `FOOTER_TAGLINE`; bilingual `L = {ar,en}` + `pick(l, locale)`) and `lib/navigation/account-nav.ts` (`ACCOUNT_NAV`, `activeAccountItem`, `shouldShowAccountShell`).
- Header: 6 intent groups (قطع الغيار · تركيب مصعد · الصيانة · استوديو الكبائن · للشركات والمقاولين · المعرفة) + the single electric CTA "احجز معاينة" → `/services/book`. Cross-links to other pages use these constants.
- Account: `app/(account)/layout.tsx` wraps account routes in `components/account/AccountShell.tsx` (sidebar on desktop; back arrow + tab strip on mobile). URLs unchanged. Pages inside the shell render only their content: no own sidebar, no outer `container` padding games. Print/invoice pages stay outside the group. Routes that render **bare** (no shell, focused flows/print): `/projects/new`, `/returns/new/*`, `/support/new`, `*/invoice`, `*/print`.
- To add an account page: add it to `ACCOUNT_NAV` (or as a `tabs` entry); don't edit the shell.

## 9. Media
- All image/video paths live in **`lib/media.ts`** and nowhere else (swap stock for real photos = one file). *(Added by the media-pipeline plan; until it lands, import existing `public/images/*` paths from one place and don't scatter new literals.)*
- Always `next/image` with explicit `sizes`; AVIF stays off (see `next.config.ts`). **No text baked into images.**
- Photo direction: warm late-afternoon light vs cool navy shadows; Egyptian/Gulf architecture; brushed steel and glass; technicians in navy uniform; no faces to camera.

## 10. i18n / RTL
- Direction comes from the root `<html dir>`; **no `dir="rtl"` / `dir: 'rtl'` literals** in pages or components (lint-enforced).
- Use logical utilities: `ms-* me-* ps-* pe-* start-* end-* text-start`, not `ml/mr/left/right`. Mirror directional icons (chevrons, arrows) under RTL.
- Do **not** add keys to `lib/i18n/translations.ts`; use inline `locale === 'ar' ? ... : ...` or per-feature string files. Arabic copy: Egyptian professional, never machine-literal.
- Numbers/prices: keep existing formatters; wrap LTR runs (phones, SKUs) with `dir` only via the root rules, not literals.

## 11. Drift guard (`lib/design-lint`)
- `rules.ts` flags: hex, `rgb()/hsl()` literals, palette classes (`bg-blue-500`, `text-white`/`black`), `rounded-2xl|3xl|4xl`, `shadow-xl|2xl`, `dir="rtl"`, `text-[Npx]`.
- `guard.test.ts` (runs in `npm test`) scans `app/` + `components/` and compares per-file counts to `lib/design-lint/baseline.json`. It is a **ratchet**: a file may never exceed its baseline; new files have baseline 0.
- Allowlisted: `components/cabin/*`, `lib/cabin/*` (3D materials), `components/studio/SpecSheet*`, `components/projects/PrintProjectTemplate*`, `app/studio/print/*`, `app/layout.tsx`.
- **After cleaning a file's violations, lower the baseline:** `UPDATE_DESIGN_BASELINE=1 npx vitest run lib/design-lint/guard.test.ts` (can only lower or drop entries, never raise), then commit `baseline.json`.
- A failing guard means you added a violation: use a token/primitive instead; don't raise the baseline.

## 12. Definition of done (per page)
1. Built from a template (§6) and primitives (§5); no raw `<button>`, hand-built cards/tables, local status maps.
2. Tokens only; typography only from §3; radius/shadow within §4; the guard passes and the file's baseline is lowered if it had violations.
3. Verified at 390px, 768px, 1440px; light + dark; ar (RTL) + en; no horizontal scroll.
4. Loading (`CardGridSkeleton`/skeleton), empty (`EmptyState`) and error (`ErrorState`) states present.
5. Nav links come from `lib/navigation/*`; media paths from `lib/media.ts`.
6. Text on `bg-navy` uses `text-navy-foreground`; one electric CTA at most.
7. No behaviour/API/store changes; `tsc`, vitest, lint green.
