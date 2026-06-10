# MONTRA — Elevated Premium Industrial · Redesign Contract (v2)

**This file is the AUTHORITATIVE design contract for the June 2026 redesign of both apps (frontend-client marketplace + frontend-landing).** Every redesign agent must read it and follow it exactly. Direction: refined, engineered, premium, calm — a large Middle-East/Gulf B2B marketplace for elevator/lift spare parts & equipment. Full light + dark mode. Marketplace defaults light.

---

## 1. TOKENS — "Elevated Premium Industrial"

All tokens live in `:root` / `.dark` blocks in CSS. Tailwind v4 `@theme inline` maps each to a `--color-*` / `--shadow-*` / `--radius-*` utility. Values are bare HSL channels (no `hsl()` wrapper) so Tailwind opacity modifiers like `bg-primary/10` work. NEVER hardcode hex, slate-*, or blue-* in components — use these tokens only.

### LIGHT theme (`:root`) — marketplace default

```css
/* Canvas & Ink */
--background:        220 28% 98%;    /* #F7F8FC — off-white with a cool tint */
--foreground:        222 45% 10%;    /* #0F1629 — deep navy ink */

/* Elevation Surfaces (low -> high) */
--surface:           220 24% 96%;    /* #EFF1F8 — recessed section bands */
--surface-raised:    220 20% 94%;    /* #E8EBF4 — one step above surface */
--card:              0   0%  100%;   /* #FFFFFF — raised cards */
--card-foreground:   222 45% 10%;
--popover:           0   0%  100%;
--popover-foreground: 222 45% 10%;

/* Brand Primary — refined indigo-blue */
--primary:           224 62% 40%;    /* #2D55C8 — confident, not garish */
--primary-hover:     224 62% 33%;    /* #2445A8 */
--primary-foreground: 0  0%  100%;

/* Navy "Ink" — deep authority surface / hero depths */
--ink:               222 52% 14%;    /* #111C3E */
--ink-foreground:    210 22% 94%;    /* #EDF0F5 */

/* Electric Accent — RESERVED for primary CTAs, focus rings, price tags, "new" badges */
--electric:          213 94% 55%;    /* #1A8FFF */
--electric-hover:    213 94% 47%;    /* #0E7CE8 */
--electric-foreground: 0 0% 100%;

/* Soft Accent — chips, active nav, tonal highlights */
--accent:            222 66% 95%;    /* #EDF0FD */
--accent-foreground: 224 62% 32%;    /* #1E3EA3 */

/* Neutrals */
--muted:             220 18% 94%;
--muted-foreground:  220 12% 44%;
--secondary:         220 20% 95%;
--secondary-foreground: 222 38% 18%;

/* Lines */
--border:            220 16% 88%;
--border-strong:     220 14% 78%;
--input:             220 16% 86%;
--ring:              213 94% 55%;    /* matches --electric */

/* Semantic signals */
--success:           152 52% 34%;   --success-foreground: 0 0% 100%;   --success-soft:     152 46% 94%;
--warning:           34  90% 44%;   --warning-foreground: 0 0% 100%;   --warning-soft:     38  90% 94%;
--destructive:       0   70% 46%;   --destructive-foreground: 0 0% 100%; --destructive-soft: 0 76% 95%;
--info:              205 78% 42%;   --info-foreground: 0 0% 100%;      --info-soft:        205 76% 94%;

/* Geometry */
--radius:            0.625rem;   /* 10px — default; inputs, buttons, chips */
--radius-sm:         0.375rem;   /*  6px */
--radius-md:         0.75rem;    /* 12px — cards, dialogs */
--radius-lg:         1rem;       /* 16px — hero panels, feature cards */
--radius-xl:         1.25rem;    /* 20px — large media */
--radius-full:       9999px;

/* Elevation — single light source, restrained */
--shadow-xs: 0 1px 2px 0 hsl(222 45% 10% / 0.04);
--shadow-sm: 0 1px 3px hsl(222 45% 10% / 0.06), 0 1px 2px hsl(222 45% 10% / 0.04);
--shadow-md: 0 4px 14px -2px hsl(222 45% 10% / 0.09), 0 2px 4px -2px hsl(222 45% 10% / 0.05);
--shadow-lg: 0 12px 32px -6px hsl(222 45% 10% / 0.13), 0 4px 10px -4px hsl(222 45% 10% / 0.07);
--shadow-primary: 0 6px 20px -4px hsl(var(--primary) / 0.35);
--shadow-electric: 0 4px 16px -4px hsl(var(--electric) / 0.28);
```

### DARK theme (`.dark`) — class strategy

```css
.dark {
  --background:        222 34%  8%;    /* #0D1220 */
  --foreground:        210 20%  92%;
  --surface:           222 30%  12%;
  --surface-raised:    222 26%  15%;
  --card:              222 28%  11%;
  --card-foreground:   210 20%  92%;
  --popover:           222 28%  11%;
  --popover-foreground: 210 20% 92%;
  --primary:           217 84%  62%;   /* lighter, legible on dark */
  --primary-hover:     217 84%  70%;
  --primary-foreground: 222 48%  9%;
  --ink:               222 34%  8%;
  --ink-foreground:    210 20%  92%;
  --electric:          213 90%  62%;
  --electric-hover:    213 90%  70%;
  --electric-foreground: 222 48% 9%;
  --accent:            222 38%  18%;
  --accent-foreground: 217 84%  74%;
  --muted:             222 22%  16%;
  --muted-foreground:  220 14%  62%;
  --secondary:         222 24%  14%;
  --secondary-foreground: 210 20% 88%;
  --border:            222 18%  20%;
  --border-strong:     222 16%  28%;
  --input:             222 18%  22%;
  --ring:              213 90%  62%;
  --success:           152 46% 48%;  --success-foreground: 222 48% 9%;  --success-soft:     152 38% 14%;
  --warning:           38  88% 55%;  --warning-foreground: 222 48% 9%;  --warning-soft:     38  55% 14%;
  --destructive:       0   68% 58%;  --destructive-foreground: 0 0% 100%; --destructive-soft: 0 46% 16%;
  --info:              205 78% 58%;  --info-foreground: 222 48% 9%;     --info-soft:        205 46% 14%;
  --shadow-xs: 0 1px 2px 0 hsl(0 0% 0% / 0.35);
  --shadow-sm: 0 1px 3px hsl(0 0% 0% / 0.45), 0 1px 2px hsl(0 0% 0% / 0.35);
  --shadow-md: 0 4px 14px -2px hsl(0 0% 0% / 0.50), 0 2px 4px -2px hsl(0 0% 0% / 0.35);
  --shadow-lg: 0 12px 32px -6px hsl(0 0% 0% / 0.60), 0 4px 10px -4px hsl(0 0% 0% / 0.40);
  --shadow-primary: 0 6px 20px -4px hsl(var(--primary) / 0.50);
  --shadow-electric: 0 4px 16px -4px hsl(var(--electric) / 0.40);
}
```

### `@theme inline` mapping (Tailwind v4) — add/extend in globals.css

```css
@theme inline {
  --color-background: hsl(var(--background));
  --color-foreground: hsl(var(--foreground));
  --color-surface: hsl(var(--surface));
  --color-surface-raised: hsl(var(--surface-raised));
  --color-card: hsl(var(--card));
  --color-card-foreground: hsl(var(--card-foreground));
  --color-popover: hsl(var(--popover));
  --color-popover-foreground: hsl(var(--popover-foreground));
  --color-ink: hsl(var(--ink));
  --color-ink-foreground: hsl(var(--ink-foreground));
  --color-primary: hsl(var(--primary));
  --color-primary-hover: hsl(var(--primary-hover));
  --color-primary-foreground: hsl(var(--primary-foreground));
  --color-electric: hsl(var(--electric));
  --color-electric-hover: hsl(var(--electric-hover));
  --color-electric-foreground: hsl(var(--electric-foreground));
  --color-accent: hsl(var(--accent));
  --color-accent-foreground: hsl(var(--accent-foreground));
  --color-muted: hsl(var(--muted));
  --color-muted-foreground: hsl(var(--muted-foreground));
  --color-secondary: hsl(var(--secondary));
  --color-secondary-foreground: hsl(var(--secondary-foreground));
  --color-border: hsl(var(--border));
  --color-border-strong: hsl(var(--border-strong));
  --color-input: hsl(var(--input));
  --color-ring: hsl(var(--ring));
  --color-success: hsl(var(--success));
  --color-success-foreground: hsl(var(--success-foreground));
  --color-success-soft: hsl(var(--success-soft));
  --color-warning: hsl(var(--warning));
  --color-warning-foreground: hsl(var(--warning-foreground));
  --color-warning-soft: hsl(var(--warning-soft));
  --color-destructive: hsl(var(--destructive));
  --color-destructive-foreground: hsl(var(--destructive-foreground));
  --color-destructive-soft: hsl(var(--destructive-soft));
  --color-info: hsl(var(--info));
  --color-info-foreground: hsl(var(--info-foreground));
  --color-info-soft: hsl(var(--info-soft));
  --radius-sm: var(--radius-sm);
  --radius-DEFAULT: var(--radius);
  --radius-md: var(--radius-md);
  --radius-lg: var(--radius-lg);
  --radius-xl: var(--radius-xl);
  --radius-full: var(--radius-full);
  --shadow-xs: var(--shadow-xs);
  --shadow-sm: var(--shadow-sm);
  --shadow-md: var(--shadow-md);
  --shadow-lg: var(--shadow-lg);
  --shadow-primary: var(--shadow-primary);
  --shadow-electric: var(--shadow-electric);
  --font-sans: var(--font-tajawal), var(--font-inter), system-ui, -apple-system, sans-serif;
}
```

**CRITICAL for foundation:** PRESERVE all existing globals.css utilities (`.container`, `.hover-lift`, status `-soft` helpers, keyframes/animations, RTL helpers, font wiring, `prefers-reduced-motion` block). Merge the new tokens in; do not delete working utilities. Keep existing token NAMES that pages depend on functional.

### Landing-site token deltas (richer feel — SAME names, different values)

In `frontend-landing/app/globals.css` `:root`, use a cooler/tinted light + deeper dark:
```
--background: 218 26% 96%;   --surface: 218 22% 93%;   --ink: 222 56% 11%;   --electric: 213 96% 52%;
```
Landing `.dark` `--background: 222 38% 6%` (near-black navy). All other token names identical so primitives stay portable.

### Status color mapping (mandatory, consistent everywhere)

| State | Tokens | Examples |
|---|---|---|
| success | `text-success bg-success-soft` | paid, delivered, completed, approved, in-stock |
| warning | `text-warning bg-warning-soft` | pending, processing, awaiting, shipped/transit |
| info | `text-info bg-info-soft` | submitted, informational |
| destructive | `text-destructive bg-destructive-soft` | cancelled, failed, rejected, out-of-stock |

### Typography ramp

| Role | Classes |
|---|---|
| Display / Hero | `text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight` (landing hero only) |
| Page title (h1) | `text-3xl md:text-4xl font-bold tracking-tight` |
| Section heading (h2) | `text-2xl md:text-3xl font-semibold tracking-tight` |
| Sub-heading (h3) | `text-xl md:text-2xl font-semibold` |
| Body | `text-base leading-relaxed` |
| Small / Meta | `text-sm text-muted-foreground` |
| Tiny | `text-xs font-medium` |

`h1–h4` get `letter-spacing: -0.025em`; landing display headings `-0.03em`. Fonts: Tajawal (Arabic/default) + Inter (English).

---

## 2. DARK MODE — class strategy (`html.dark`, localStorage key `montra-theme`)

Dark mode toggles the `dark` class on `<html>`. Both apps default **light** and share the `montra-theme` key. `<html>` already has (or must get) `suppressHydrationWarning`.

### No-flash inline script — add as FIRST child of `<head>` in BOTH `app/layout.tsx`
```tsx
<head>
  <script
    dangerouslySetInnerHTML={{
      __html: "(function(){try{var s=localStorage.getItem('montra-theme');if(s==='dark')document.documentElement.classList.add('dark');}catch(e){}})();",
    }}
  />
</head>
```
Landing layout currently hardcodes `style={{ backgroundColor: '#09090b' }}` on `<html>`/`<body>` and `bg-darker-bg` — REMOVE those (they fight the token system); keep only the font className.

### `frontend-client/lib/store/theme.store.ts` and `frontend-landing/lib/store/theme.store.ts`
Zustand `persist` store, key `montra-theme`, default `theme: 'light'`. Expose `{ theme, isDark, toggle, setTheme }` (landing also keep a `toggleTheme` alias if existing code references it — check before removing). Example:
```typescript
"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
type Theme = "light" | "dark";
interface ThemeState { theme: Theme; isDark: boolean; toggle: () => void; setTheme: (t: Theme) => void; }
export const useThemeStore = create<ThemeState>()(persist((set, get) => ({
  theme: "light",
  isDark: false,
  toggle: () => { const next: Theme = get().theme === "dark" ? "light" : "dark"; set({ theme: next, isDark: next === "dark" }); },
  setTheme: (t: Theme) => set({ theme: t, isDark: t === "dark" }),
}), { name: "montra-theme" }));
```

### `frontend-client/lib/theme.ts` (NEW) — stable import surface
```typescript
"use client";
export { useThemeStore as useTheme } from "@/lib/store/theme.store";
```

### Provider wiring — `components/providers/app-provider.tsx` (BOTH apps)
**Do NOT replace the whole provider.** PRESERVE every existing provider (AuthProvider, I18nProvider, cart/favorites, Toaster, etc.) exactly as they are. ONLY add a `useEffect` that syncs the `dark` class + persists the theme:
```tsx
const { theme } = useThemeStore();
useEffect(() => {
  const root = document.documentElement;
  if (theme === "dark") root.classList.add("dark"); else root.classList.remove("dark");
  try { localStorage.setItem("montra-theme", theme); } catch {}
}, [theme]);
```
Keep the existing mounted/null-until-hydrated pattern if present.

### Header toggle
Header (next phase) adds a sun/moon toggle:
```tsx
import { useTheme } from "@/lib/theme";
const { toggle, isDark } = useTheme();
// <Button variant="ghost" size="icon" onClick={toggle}>{isDark ? <Sun/> : <Moon/>}</Button>
```

### SSR safety
`suppressHydrationWarning` on `<html>`; no-flash script runs sync before paint; SSR default `theme:'light'` matches the no-flash default → no mismatch. Keep `I18nProvider` null-until-mounted pattern.

---

## 3. SHARED PRIMITIVES — implement (next phase) & consume (pages). Keep all existing props backward-compatible.

### Button — `@/components/ui/button`
Variants: `default` (bg-primary, +shadow-primary on hover), **`electric`** (PRIMARY CTA: `bg-electric text-electric-foreground shadow-electric hover:bg-electric-hover active:translate-y-px`), `secondary`, `outline` (`border-border-strong bg-card`), `ghost`, `link`, `destructive`, `success`. Sizes: `sm` h-9, `default` h-10, `lg` h-11, `xl` h-12 px-7 text-base, `icon` h-10 w-10. All: `transition-all duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`. Props: `variant`, `size`, `asChild`, native button attrs.

### Card — `@/components/ui/card`
Base: `rounded-md border border-border bg-card text-card-foreground shadow-sm`. Interactive: add `hover-lift`. Media cards: `rounded-lg overflow-hidden`. Hero panels: `rounded-lg bg-ink text-ink-foreground`. Sub-components: CardHeader (`flex flex-col gap-1.5 p-6`), CardTitle (`text-lg font-semibold leading-tight tracking-tight`), CardDescription (`text-sm text-muted-foreground leading-relaxed`), CardContent (`p-6 pt-0`), CardFooter (`flex items-center p-6 pt-0`).

### Badge — `@/components/ui/badge`
Base: `inline-flex items-center gap-1.5 rounded-full border border-transparent px-2.5 py-0.5 text-xs font-semibold transition-colors [&_svg]:size-3`. Variants: `default` (bg-accent), `primary`, `secondary` (bg-muted), `outline`, `success` (bg-success-soft text-success), `warning`, `destructive`, `info`, **`electric`** (`bg-electric/10 text-electric font-semibold`).

### Input — `@/components/ui/input`
`h-11 w-full rounded-md border border-input bg-card px-4 py-2 text-sm shadow-xs placeholder:text-muted-foreground transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-electric/50 disabled:cursor-not-allowed disabled:opacity-60`. Align Select, Textarea, Checkbox, RadioGroup, Tabs, Dialog, Skeleton to the same token language.

### NEW helper primitives to implement (pages rely on these)
- **SectionHeader** `@/components/ui/section-header` — props `{ eyebrow?, eyebrowVariant?='outline', title, description?, align?='start'|'center', className? }`. Renders Badge(eyebrow) → h2 → muted p. Receives already-translated strings.
- **Stat** `@/components/ui/stat` — `{ value, label, delta?, deltaPositive?, icon?, className? }`. Compact metric for dashboards/landing trust bands.
- **EmptyState** `@/components/ui/empty-state` — `{ icon?, title, description?, action?, className? }`. Icon in `bg-accent rounded-full p-4` circle → title → muted desc → CTA.
- **ErrorState** `@/components/ui/error-state` — `{ title?, description?, onRetry?, className? }`. `bg-destructive-soft rounded-md p-6` + retry.
- **PageHeader** `@/components/ui/page-header` — `{ title, description?, breadcrumb?, actions?, className? }`. Top of functional pages; `border-b border-border pb-6 mb-8`.

Dark mode is automatic via tokens — do NOT add `dark:` color overrides in components (tokens flip themselves). `dark:` only for rare structural tweaks (e.g. image overlay opacity).

---

## 4. COMPOSITION PATTERNS

- **Page header:** `PageHeader` (title + description + actions + optional breadcrumb).
- **Section header:** `SectionHeader` (eyebrow badge → h2 tracking-tight → muted description).
- **Cards:** raised `bg-card`, hairline `border-border`, `shadow-sm`, `hover-lift` if interactive. Media uses `rounded-lg overflow-hidden`.
- **Hero/feature panels:** `bg-ink text-ink-foreground` with optional `blueprint-grid` motif + tasteful gradient scrim over imagery.
- **Sticky commerce CTA:** product detail / cart keep a sticky add-to-cart / checkout bar on mobile.
- **Premium B2B data tables:** orders, BOM, invoices — quiet hairlines, `bg-surface` header row, comfortable padding, status badges, right-aligned numerics (logical end-aligned), zebra optional via `bg-surface/50`.
- **Status timeline:** orders & returns use a horizontal step tracker (completed=success, current=primary/electric, upcoming=muted).
- **States (every data view):** Loading = token `Skeleton`s matching layout (not spinners-as-primary). Empty = `EmptyState`. Error = `ErrorState` with retry.
- **Section rhythm:** content `py-16 md:py-20`, hero `py-20 md:py-28`; horizontal `.container` + `px-4 sm:px-6 lg:px-8`. Card padding `p-5`–`p-6`.

## 5. MOTION (Framer Motion)
Entrance: `initial={{opacity:0,y:12}}` → `whileInView={{opacity:1,y:0}}`, `transition={{duration:0.4, ease:'easeOut'}}`, stagger `delay:i*0.04`. Hover: `.hover-lift` or subtle shadow/border shift; avoid scale > 1.03. Respect `prefers-reduced-motion` (global CSS neutralizes).

## 6. RTL (Arabic-first, `dir=rtl` default)
Logical utilities ONLY: `ms-/me-`, `ps-/pe-`, `start-/end-`, `text-start/text-end`, `inset-inline`. NEVER `ml/mr/pl/pr/left/right/text-left/text-right` for directional layout. Flip directional icons with `rtl:rotate-180`. Verify both directions.

## 7. HARD RULES (every agent)
Presentation only — preserve all data/API/auth/zustand/react-hook-form/routing logic. Tokens only — zero hardcoded colors. Do NOT edit `lib/i18n/translations.ts` (use inline `locale==='ar'?…:…` for new labels). Keep shared subcomponents' public props backward-compatible. Only edit assigned files. Keep it building (Next 16 App Router, Tailwind v4, React 19; Framer Motion + lucide-react available; no new deps).
