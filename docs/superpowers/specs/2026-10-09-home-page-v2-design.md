# Home page v2 — full-screen hero, core services, reordered sections

Date: 2026-10-09. Owner decisions recorded from the conversation of 2026-10-09.
Scope: the customer marketplace home page (`frontend-client/app/page.tsx` and
`components/home/**`). Style: the **current** site identity (tokens, fonts,
ink/electric palette, existing section headers, cards, buttons). No restyle.
A separate spec will cover the mobile audit of every other page.

## Goals

1. First screen sells the whole offer: the hero fills the viewport, shows the
   admin banner photo + copy, a compact search, and the four core services
   with their own SVG illustrations.
2. Every important action is reachable from the home page with a clear
   call to action: search, browse categories, price calculator, create a
   project (one quote), design a cabin, book installation/maintenance,
   emergency repair, ask the assistant, WhatsApp.
3. Mobile first: the home page on a 390 px phone drops from ~12,200 px to
   roughly half, with two-column grids for categories and products.

## Non-goals

- No new visual language, no new fonts or colours, no new component library.
- No changes to the API or admin app (the hero keeps reading the first active
  admin banner, added 2026-10-09).
- Fabricated content: no fake projects, numbers or reviews. Every number is
  fetched; sections with no data render nothing.

## Page order (top to bottom)

| # | Section | Component | Data | CTA |
|---|---------|-----------|------|-----|
| 1 | Hero (full viewport) | `HomeHero` (rewrite) | first active banner | search, 4 service tiles, banner link |
| 2 | Trust strip | `TrustStrip` (new) | static | popular searches |
| 3 | Categories | `CategoriesSection` (adjust) | categories | "عرض الكل" |
| 4 | Know your elevator price | `PriceToolsSection` (new) | static | calculator, create project |
| 5 | Most requested parts | `FeaturedProductsSection` (adjust) | featured items | "عرض الكل" |
| 6 | New elevator in 4 steps | `InstallationSection` (keep, mobile tweaks) | config | book survey |
| 7 | Cabin studio | `CabinShowcaseSection` (keep) | static photos | start designing |
| 8 | Maintenance & repair | `MaintenanceSection` (keep, mobile tweaks) | config | book, emergency |
| 9 | Our work | `CompletedProjectsSection` (new) | completed projects | gallery |
| 10 | Brands & numbers | `BrandsStatsSection` (new) | brands, counts | brands page |
| 11 | Reviews | `MontraReviewsSection` (keep) | review summary | — |
| 12 | Need help? | `HelpSection` (replaces `FinalCtaSection`) | config | assistant, WhatsApp, book survey |

### 1. Hero

- Height: `min-h-[calc(100dvh-var(--header-h))]` on every size; `--header-h`
  is already published in `globals.css` (3.5rem, 6.5rem from `lg`) by the
  sticky header. Content is vertically centred; on phones it is allowed to
  exceed the viewport rather than clip.
- Background: banner image via `next/image` (`fill`, `priority`, `sizes="100vw"`)
  under the existing scrim (`bg-scrim/70` + gradient). No banner → ink surface
  with the current light pools and watermark.
- Copy (centred column, max 3xl): eyebrow badge, H1 (banner title or default),
  description (banner description or default, `whitespace-pre-line`).
- Search: the existing form, compact (`h-11`), max-w-xl. Shares the
  hero-search store. Popular-search chips move to the trust strip.
- Core services ("خدماتنا الأساسية" label above the tiles):
  1. توريد قطع غيار → `/items`
  2. تركيب مصعد جديد → `/services/installation`
  3. الصيانة → `/services/maintenance`
  4. صمّم واطلب كابينتك → `/studio`
  Grid: 2×2 on phones, 4 across from `md`. Each tile: SVG illustration
  (new, drawn in `components/home/illustrations/CoreServiceArt.tsx` on the
  same 160×120 line-art canvas and token rules as `ServiceIllustrations.tsx`,
  but using the scrim foreground + electric accent because they sit on the
  photo), title (bold), one-line hint, arrow. Glass tile style:
  `border-ink-foreground/15 bg-ink-foreground/[0.08] backdrop-blur`.
- Banner link (if any): one `electric` button under the description.
- Trust row and popular searches leave the hero.

### 2. Trust strip

Thin band directly under the hero on `bg-surface` with a bottom border:
three trust items (genuine parts, delivery across Egypt, engineer support)
and the five popular-search chips. On phones the row scrolls horizontally
(start-aligned); from `sm` it wraps and centres.

### 3. Categories

Keep the section and header. Grid becomes `grid-cols-2` on phones (compact
tile: image 4:3, name, count badge), `sm:grid-cols-3`, `lg:grid-cols-4`
(currently 1 / 2 / 3). Card copy unchanged.

### 4. Price tools ("اعرف سعر أسانسيرك")

Two equal cards on `bg-surface`:
- **حاسبة الأسعار** — "تقدير فوري في دقيقة" + three bullets (type, floors,
  finish) → button "احسب دلوقتي" → `/elevator-price-calculator`.
- **أنشئ مشروع** — "عرض سعر واحد ودقيق من مونترا لمشروعك كله" + three
  bullets (BOM auto-generated, one quote, Montra handles suppliers) → button
  "ابدأ مشروعك" → `/projects/new`.
Illustrations reuse `QuoteArt`-style line art (two new drawings in
`CoreServiceArt.tsx`). Stacked on phones, side by side from `md`.

### 5. Featured products

`ProductGrid` gains an optional `columns="dense"` prop used by the home page:
`grid-cols-2 sm:grid-cols-3 lg:grid-cols-4`, tighter gap on phones. The
product card itself is unchanged; the home page shows 8 items.

### 6–8. Installation, cabin, maintenance

Kept as they are, with mobile-only adjustments where screenshots show waste:
installation steps stay 2×2 on phones; maintenance cards get a smaller
illustration height on phones. No copy changes.

### 9. Our work (completed projects)

Reads `fetchCompletedProjects()`. Renders **nothing** unless ≥ 3 projects
have at least one image. Shows up to 6 cards (cover photo, title, governorate,
floors, elevators) in a horizontal scroll on phones and a 3-column grid from
`lg`, with "شوف كل شغلنا" → `/projects-gallery`. Reuses `ProjectCard`.

### 10. Brands & numbers

- Numbers row: products (`/client/items?limit=1` total), categories (count of
  top-level categories), brands (`/brands/public` length), governorates
  served ("27" from static config). Arabic digits in Arabic. Any number that
  fails to load is omitted, never shown as 0.
- Brands row: the 12 brands with the most products, as chips (logo if it
  exists, else the name) linking to the brand page; "كل الماركات" → `/brands`.
  Renders nothing with fewer than 4 brands.

### 12. Need help?

Replaces `FinalCtaSection` with three actions in one card: **اسأل مساعد
مونترا** (opens the chat widget), **كلمنا واتساب**, **احجز معاينة**. Opening
the chat is done by dispatching a `montra:open-chat` window event that
`ChatWidget` listens to (no store, no prop drilling).

## Data flow

`app/page.tsx` (ISR 300 s) fetches in parallel, each wrapped in `safeFetch`:
banner, featured items, categories, review summary, completed projects,
brands, items total. It passes plain props to `HomeContent`, which stays a
client component composing sections. Counting and selection helpers live in
`lib/home/*.ts` as pure functions with unit tests (`vitest`, node env).

## Error handling

Every fetch degrades to its empty fallback; the sections that depend on it
render nothing. The home page never blanks because one endpoint failed
(existing rule, kept).

## Accessibility

Service tiles are links with the title as accessible name; illustrations are
`aria-hidden`. The hero keeps one `h1`. Contrast on the photo is guaranteed
by the scrim, as today.

## Testing

- Unit (vitest): `lib/home/hero-banner` (exists), `lib/home/stats.ts`
  (number parsing/omission), `lib/home/brands.ts` (top-12 selection),
  `lib/home/projects.ts` (≥3-with-image rule).
- Type-check, lint, `next build` against the production API.
- Playwright screenshots (phone 390, desktop 1366, light and dark) of the
  whole page; the phone page height must be under 7,000 px with real data.
- Interaction checks: a service tile navigates; "اسأل مساعد مونترا" opens the
  chat; the hero search routes to `/items?search=`.

## Rollout

One branch (`feat/home-v2`) in a worktree, small commits per section, one
merge to master, deploy via the usual push. Owner sees phone + desktop
previews before the merge.
