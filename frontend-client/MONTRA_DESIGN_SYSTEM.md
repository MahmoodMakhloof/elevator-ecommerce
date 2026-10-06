# Montra Marketplace — Design System (v2)

> **Read this fully before editing any page.** Every redesigned page MUST follow this
> contract so the storefront feels like one cohesive, billion-dollar product. When in
> doubt, choose restraint.
>
> **This is the page-author summary of the v2 system.** The full, authoritative
> token tables (light + dark), primitive APIs, composition patterns, motion, and RTL
> rules live in `../MONTRA_REDESIGN_CONTRACT.md` (repo root). Read that file for exact
> values; this file is the day-to-day cheat sheet. Where the two ever disagree, the
> root contract wins.

Montra is a **B2B marketplace for elevator spare parts** (Gulf / Egypt). The audience is
procurement engineers, contractors, and maintenance companies. The experience must read
**trustworthy, engineered, premium, and calm** — not flashy. The v2 direction is
**"Elevated Premium Industrial"**: a refined indigo-blue primary, a reserved **electric**
accent for primary CTAs / focus / price tags, deep navy **ink** hero surfaces, and full
**light + dark mode** (marketplace defaults light, class-based via `html.dark`).

---

## 1. Design language: "Elevated Premium Industrial"

| Principle | Do | Don't |
|---|---|---|
| **Restraint** | One accent (refined indigo-blue) on neutral canvas | ❌ Multi-color gradients (blue→purple→pink→orange), rainbow sections |
| **Structure** | Strong grid, generous whitespace, consistent rhythm | ❌ Cramped, inconsistent spacing |
| **Depth via tone & hairlines** | `border` hairlines + `shadow-sm/md`, flat surfaces | ❌ `shadow-2xl`, heavy glass/`backdrop-blur` everywhere |
| **Editorial type** | Clear scale, tight tracking on headings | ❌ Everything bold, no hierarchy |
| **Purposeful motion** | Quiet fade/lift on scroll-in & hover | ❌ `hover:-translate-y-2` bounces, springy scale-110 |
| **Sharp geometry** | `rounded-lg`/`rounded-xl` (10–18px) | ❌ `rounded-2xl`/`rounded-3xl` blobs everywhere |

The litmus test: *would this look at home on Stripe, Linear, or a premium industrial OEM
site?* If it looks like a generic AI-generated SaaS template, redo it.

---

## 2. Color tokens — ALWAYS use these utilities (never hardcode hex / `slate-*` / `blue-600`)

Defined in `app/globals.css`. Tailwind utilities resolve automatically and support opacity
modifiers (e.g. `bg-primary/10`, `text-foreground/70`):

| Utility | Use for |
|---|---|
| `bg-background` / `text-foreground` | Page canvas / primary text |
| `bg-surface` / `bg-surface-raised` | Recessed section bands; one step above surface |
| `bg-card` / `text-card-foreground` | Raised cards, panels, modals |
| `bg-popover` / `text-popover-foreground` | Dropdowns, menus, popovers |
| `bg-ink` / `text-ink-foreground` | Deep navy hero / feature panels (authority depth) |
| `bg-primary` / `text-primary` / `text-primary-foreground` | Brand actions, key accents |
| `hover:bg-primary-hover` | Primary button hover |
| `bg-electric` / `text-electric` / `text-electric-foreground` | **Reserved** primary CTAs, focus rings, price tags, "new" badges |
| `bg-accent` / `text-accent-foreground` | Soft brand-tint chips, active nav, highlights |
| `bg-muted` / `text-muted-foreground` | Secondary text, quiet fills, placeholders |
| `bg-secondary` / `text-secondary-foreground` | Secondary buttons / neutral chips |
| `border-border` / `border-border-strong` | Hairlines / emphasized lines |
| `border-input` | Input borders |
| `ring-ring` | Focus rings (matches `--electric`) |
| `text-success` `bg-success` `bg-success-soft` | In-stock, paid, approved, completed |
| `text-warning` `bg-warning` `bg-warning-soft` | Pending, processing, attention |
| `text-destructive` `bg-destructive` `bg-destructive-soft` | Errors, cancelled, out-of-stock, returns |
| `text-info` `bg-info` `bg-info-soft` | Neutral informational states |

New shadows: `shadow-primary` (brand-tinted lift) and `shadow-electric` (CTA glow). Radii:
`rounded` (10px default), `rounded-md` (12px cards/dialogs), `rounded-lg` (16px hero/feature),
`rounded-xl` (20px large media), `rounded-full`.

**Status color mapping (use consistently across orders/returns/payments):**
- `success` → paid, delivered, completed, approved, in-stock
- `warning` → pending, processing, awaiting, shipped/in-transit
- `info` → submitted, info-only
- `destructive` → cancelled, failed, rejected, out-of-stock

**Dark mode** is automatic via tokens (class strategy: `html.dark`, localStorage key
`montra-theme`, default light). A no-flash inline script in `app/layout.tsx` applies the
class before paint; `AppProvider` syncs the class from the theme store; the header exposes a
sun/moon toggle via `useTheme()` from `@/lib/theme`. **Never write `dark:` color overrides**
for the tokens above — they already flip themselves. Use `dark:` only for rare structural
tweaks (e.g. image overlay opacity).

---

## 3. Geometry, elevation, spacing

- **Radius:** cards/inputs/buttons `rounded-lg` (default 10px) or `rounded-xl` (18px) for hero panels. Pills/avatars `rounded-full`. Avoid `rounded-2xl`+ except large media.
- **Shadows:** `shadow-xs` (chips), `shadow-sm` (resting cards), `shadow-md` (raised/hover), `shadow-lg` (popovers/modals/hover-lift). **Never `shadow-2xl`.**
- **Borders:** default every card/input to a `1px solid border-border`. Hairlines do the structural work, not shadows.
- **Section padding:** `py-16 md:py-20` for content sections; `py-20 md:py-28` for hero. Horizontal: wrap in `.container` + `px-4 sm:px-6 lg:px-8`.
- **Card padding:** `p-5` (compact) to `p-6` (standard). Be consistent within a page.

---

## 4. Component patterns

### Primitives (use them, don't reinvent — keep all public props backward-compatible)
- `Button` (`@/components/ui/button`): variants `default | electric | secondary | outline | ghost | link | destructive | success`; sizes `sm | default | lg | xl | icon`. Use **`electric`** for the page's primary CTA, `default` for standard brand actions, `outline` for secondary, `ghost` for tertiary/icon.
- `Card` (`@/components/ui/card`): raised `bg-card` surface, hairline border, `shadow-sm`. Add `className="hover-lift"` for interactive cards; media cards `rounded-lg overflow-hidden`; hero panels `rounded-lg bg-ink text-ink-foreground`. `CardHeader/Title/Description/Content/Footer` available.
- `Badge` (`@/components/ui/badge`): variants `default | primary | secondary | outline | success | warning | destructive | info | electric`. Use for statuses & tags.
- `Input`, `Select`, `Textarea`, `Checkbox`, `RadioGroup`, `Tabs`, `Dialog`, `Skeleton` — all token-based; restyle usages to match but keep APIs.

### Helper primitives (compose pages from these)
- `SectionHeader` (`@/components/ui/section-header`): `{ eyebrow?, eyebrowVariant?, title, description?, align?, className? }` — eyebrow badge → h2 → muted p. Pass already-translated strings.
- `Stat` (`@/components/ui/stat`): `{ value, label, delta?, deltaPositive?, icon?, className? }` — compact metric for dashboards / trust bands.
- `EmptyState` (`@/components/ui/empty-state`): `{ icon?, title, description?, action?, className? }`.
- `ErrorState` (`@/components/ui/error-state`): `{ title?, description?, onRetry?, className? }`.
- `PageHeader` (`@/components/ui/page-header`): `{ title, description?, breadcrumb?, actions?, className? }` — top of functional pages.

### Section header pattern (reuse on every list/section)
```tsx
<div className="mb-10 max-w-2xl">
  <Badge variant="outline" className="mb-3">{eyebrow}</Badge>
  <h2 className="text-2xl md:text-3xl font-semibold tracking-tight">{title}</h2>
  <p className="mt-2 text-muted-foreground leading-relaxed">{description}</p>
</div>
```
(Center it only on the homepage; keep left-aligned/`text-start` on functional pages.)

### Product card
Keep the existing `ProductCard` component API. It is being aligned to this system — do not
fork it. Reuse `ProductGrid` for any product listing.

### Empty / loading / error states
Every data view needs all three:
- **Loading:** token skeletons (`<Skeleton>` or `.skeleton`) matching final layout — no spinners-as-primary.
- **Empty:** centered icon in a `bg-accent` circle + heading + muted subtext + primary CTA.
- **Error:** quiet `bg-destructive-soft` panel with retry.

---

## 5. Internationalization & RTL — NON-NEGOTIABLE

The app is **Arabic-first (default `ar`, RTL)** + English. Preserve this everywhere.

- Get translations + locale: `const { t, locale, dir } = useI18n()` from `@/lib/i18n`.
- **Never hardcode user-facing strings.** Reuse existing keys via `t.section.key`.
  **Do NOT edit `lib/i18n/translations.ts`** (shared file — concurrent edits corrupt it).
  For a genuinely new label, use an inline ternary in your own file:
  `{ locale === 'ar' ? '…' : '…' }`. Never add keys to `translations.ts`.
- **Direction-aware spacing:** use logical utilities or `ltr:`/`rtl:` pairs:
  - margins/padding: `ms-*`/`me-*` (margin-inline-start/end) and `ps-*`/`pe-*` preferred; or `ltr:mr-2 rtl:ml-2`.
  - never use bare `ml-`/`mr-`/`left-`/`right-` for layout that must flip. Use `start-*`/`end-*` or `ltr:`/`rtl:` pairs.
  - icons that imply direction (arrows/chevrons) must flip: `rtl:rotate-180` or swap the icon.
- Numbers/currency: use `formatCurrency` from `@/lib/utils`.
- Test mentally in BOTH directions before finishing.

---

## 6. Motion (framer-motion is available)

- Entrance: `initial={{ opacity: 0, y: 12 }}` → `whileInView={{ opacity: 1, y: 0 }}`, `viewport={{ once: true }}`, `transition={{ duration: 0.4, ease: "easeOut" }}`. Stagger lists by `delay: i * 0.04` (cap the delay).
- Hover: prefer the `.hover-lift` utility or subtle `shadow`/`border` change. Avoid scale > 1.03 and large transl(`-translate-y-2`).
- Respect `prefers-reduced-motion` (global CSS already neutralizes animations).
- Keep it subtle — motion should feel like quality, not decoration.

---

## 7. Brand

- Wordmark: **Montra** (and "Montra Marketplace" where a full name fits, e.g. footer/print).
- Tagline meaning (keep): *"the smart way to source elevator parts."*
- Use the shared brand strings/components from the header/footer — don't invent new logos per page.

---

## 8. Hard scope rules

- **UI/UX only.** Do NOT change API calls, data shapes, `lib/api/*`, stores, route names, or business logic. Keep all existing props, data fetching, handlers, and form submission behavior.
- Keep all existing functionality working (cart, favorites, auth, forms, toasts).
- Keep imports valid; the app uses Next 16 App Router + `"use client"` where needed.
- If a page imports a component you also touched, keep the API stable.
- Don't add new npm dependencies.

---

## 9. Definition of done (per page)

- [ ] No rainbow/multi-hue gradients; single accent + neutrals via tokens
- [ ] No hardcoded `slate-*`/`blue-*`/hex for themeable color — tokens only
- [ ] Hairline borders + `shadow-sm/md`; no `shadow-2xl`; radius ≤ `rounded-xl`
- [ ] Loading + empty + error states present where data is fetched
- [ ] Fully RTL-correct and bilingual (`t.*`, logical spacing, flipped icons)
- [ ] Subtle, purposeful motion only
- [ ] Responsive: mobile, tablet, desktop
- [ ] No functional/behavior/API changes; builds clean
