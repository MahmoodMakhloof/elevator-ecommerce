# Montra Cabin Studio — design

Date: 2026-09-27 · Branch: `feature/montra-cabin-studio` · Status: approved by delegation
(the owner asked for the recommended option on every open question and went offline;
each such choice is marked **[rec]** so it can be revisited).

## 1. Intent

Turn the 3-step cabin configurator at `/design-cabin` into **Montra Cabin Studio**: an
open, easy "AutoCAD for elevator cabins" that anyone can use, and that engineers and
companies come back to daily.

What the owner said:

- A Montra-branded studio in the spirit of the KONE design studio.
- Two modes: **Simple** for ordinary clients who start from ready references, and
  **Pro** for engineers and companies who want precise, advanced control.
- Many customisations, including whole-look **styles**.
- Open to all users, like AutoCAD but easy.
- A redesigned design page with the tools and visuals laid out properly.
- Suitable for all elevator types.

Decisions taken in the conversation:

| Question | Answer |
|---|---|
| Purpose of Pro mode | Both a sales channel (order through Montra) **and** a standalone daily tool (export drawings/spec sheets without ordering) |
| Elevator types in v1 | Passenger, Hospital/Bed, Freight/Goods, Home lift; type system open so Panoramic, Car lift, Dumbwaiter slot in later **[rec]** |
| Access | Open to design in both modes anonymously; **free login required to save, share and export**; login still required to order **[rec]** |

Success looks like: a first-time visitor can go from "I need a passenger lift" to a
priced, good-looking cabin in under a minute without touching a number; an engineer
can set exact dimensions, rated load, door types and panel position, see EN 81-20
compliance live, and walk away with a dimensioned PDF sheet and a DXF drawing.

## 2. What exists and what changes

Today (`frontend-client`): wizard `app/design-cabin/{page,configure,review}`,
`components/cabin/*` (three.js `Cabin3DView`, SVG `CabinPlanView`/`CabinElevationView`,
`CabinConfigurator`, `MaterialPalette`), zustand `lib/store/cabinDesign.store.ts`
(persisted to localStorage), `lib/cabin/geometry.ts`. Backend `backend/src/cabin/*`
with public catalog/models/quote, customer design CRUD + submit, market pricing that
never reveals the manufacturer.

Kept as-is: pricing/assignment/escrow/order pipeline, the review/submit page, the
geometry engine (doors, COP), the 3D renderer core, supplier anonymity.

Changed:

1. **Elevator type** becomes a first-class property of designs and reference models.
2. **Rated load, door opening type and door height** become design properties.
3. **Look is data, not regex**: options carry appearance specs; groups carry a render slot.
4. **Reference designs** (existing `CabinModel`) gain type, style and featured flag, and
   the seed grows from 3 to a curated library across all four types.
5. **New workspace** at `/studio` replaces the wizard's first two steps.
6. **Saved designs, share links, exports** (PDF spec sheet, DXF, SVG, PNG).
7. **Undo/redo**.

## 3. Elevator types (backend is the source of truth)

`backend/src/cabin/elevator-types.ts` exports a constant profile per type and the
public endpoint `GET /cabin/elevator-types` serves it. The frontend never hard-codes
limits again (the current `DIMENSION_LIMITS` becomes a fallback only while loading).

```ts
type ElevatorType = 'PASSENGER' | 'BED' | 'FREIGHT' | 'HOME';
type DoorOpening = 'CENTER' | 'SIDE_2' | 'SIDE_3' | 'VERTICAL_BIPARTING' | 'SWING';

interface ElevatorTypeProfile {
  code: ElevatorType;
  name: string; nameAr: string; description: string; descriptionAr: string;
  limits: { minWidthMm; maxWidthMm; minDepthMm; maxDepthMm; minHeightMm; maxHeightMm;
            maxDoors; minDoorWidthMm; maxDoorWidthMm; minDoorHeightMm; maxDoorHeightMm };
  defaults: { widthMm; depthMm; heightMm; doorWidthMm; doorHeightMm; opening: DoorOpening; ratedLoadKg };
  openings: DoorOpening[];          // allowed door opening types
  loadSteps: number[];              // rated loads offered in the picker
  sizePresets: Array<{ code; name; nameAr; widthMm; depthMm; heightMm; ratedLoadKg }>; // ISO 4190 style
  ordersEnabled: boolean;           // all four true in v1
}
```

Values (mm / kg) **[rec]**, anchored on ISO 4190-1 nominal sizes:

| Type | W | D | H | Doors | Door W | Openings | Loads | Presets |
|---|---|---|---|---|---|---|---|---|
| PASSENGER | 800–2500 | 800–3000 | 2100–3000 | 1–4 | 700–1400 | CENTER, SIDE_2, SIDE_3 | 320–2000 | 630 (1100×1400), 800 (1350×1400), 1000 (1600×1400), 1275 (2000×1400) |
| BED | 1000–2000 | 2000–3000 | 2100–3000 | 1–2 | 900–1400 | SIDE_2, SIDE_3, CENTER | 1275–2500 | 1275 (1200×2300), 1600 (1400×2400), 2000 (1500×2700) |
| FREIGHT | 1100–4000 | 1400–6000 | 2100–3500 | 1–2 | 1000–3000 | SIDE_2, CENTER, VERTICAL_BIPARTING | 1000–5000 | 1600 (1400×2400), 2000 (1500×2700), 3000 (2000×3000) |
| HOME | 700–1400 | 700–1600 | 2000–2400 | 1–3 | 650–900 | SWING, SIDE_2 | 150–400 | 250 (900×1100), 320 (1000×1250), 400 (1100×1400) |

Backend enforcement: quote, create and update validate dimensions, door count, door
width, door height and opening against the design's type profile and answer **422 with
a message naming the field and the allowed range**, the same pattern the quote already
uses for unbuildable designs. `elevatorType` defaults to `PASSENGER` when omitted so
every existing client and test keeps working.

Pricing is unchanged in v1: types affect limits and validation, not price formulas.
Factories already price by m³/wall area, so bigger freight/bed cabins cost more
naturally. Type-specific surcharges are out of scope.

## 4. Engineering checks (frontend, advisory)

`frontend-client/lib/cabin/engineering.ts`, pure and unit-tested:

- **Available car area** = W × D (m²).
- **EN 81-20 Table 6** — maximum available car area for a rated load (100 kg → 0.37 m²
  … 2500 kg → 5.00 m², then +0.16 m² per extra 100 kg). A cabin larger than the
  maximum for its rated load is an **error** (overload risk).
- **EN 81-20 Table 7** — persons = ⌊load / 75⌋, with the minimum area per persons count
  (1 → 0.28 m² … 20 → 3.13 m², then +0.115 m²). Shown as "N persons".
- **Recommended load for this area** — smallest Table 6 load whose max area ≥ car area;
  in Simple mode the load is set automatically to this.
- Door clear width vs type minimum, door height vs cabin height (door ≤ cabin − 100 mm),
  bed lift depth ≥ 2100 for a stretcher, home lift area ≤ 1.6 m² and load ≤ 400 kg
  (EN 81-41-style), freight advisory that goods lifts may exceed Table 6 only under
  controlled loading (warning, not error).

Output: `{ level: 'ok' | 'warning' | 'error', code, message: {ar,en}, detail }[]` plus
summary numbers. Checks never block pricing or saving; an `error` blocks **ordering**
with a clear reason (the review page refuses to submit). Labelled "advisory — the
installing engineer remains responsible". Freight Table-6 overage is a warning only.

## 5. Data model changes (one migration)

`CabinDesign`: `name String?`, `elevatorType ElevatorType @default(PASSENGER)`,
`ratedLoadKg Int?`, `shareToken String? @unique` (random 22-char url-safe, created on
first share), `sharedAt DateTime?`.

`CabinModel` (reference designs): `elevatorType ElevatorType @default(PASSENGER)`,
`styleCode String?` (e.g. `MODERN`), `isFeatured Boolean @default(false)`,
`ratedLoadKg Int?`.

`CabinOptionGroup`: `renderSlot CabinRenderSlot @default(NONE)` —
`WALL | CEILING | FLOOR | DOOR | COP | HANDRAIL | MIRROR | LIGHTING | NONE`.
The renderer finds groups by slot, falling back to today's code match; this is what
lets an admin-created group change the drawing.

`doorPlacements` JSON gains optional `opening` (DoorOpening) and keeps `heightMm`;
the DTO declares both (global `forbidNonWhitelisted`).

`CabinOption.specs` (already JSON) gets a documented appearance contract:
`{ colorHex, finish: 'METAL'|'WOOD'|'STONE'|'PAINT'|'GLASS'|'MIRROR'|'LAMINATE'|'FABRIC',
metalness, roughness, textureUrl, pattern }`. No migration needed.

Styles: a fixed list `lib/cabin/styles.ts` / `backend/src/cabin/cabin-styles.ts` —
`MODERN, CLASSIC, LUXURY, MINIMAL, NATURE, HEALTHCARE, INDUSTRIAL` with ar/en names and
an accent swatch. A style is a label on reference models, not a table **[rec]**.

## 6. Seeds

Idempotent, following the existing `seed-cabin-catalog-content.ts` style:

- Every existing option gets appearance specs (colour, finish, metalness, roughness,
  texture where one of the four textures fits). Every group gets its render slot.
- Around 8 new options to make styles distinct: wall `LAMINATE_WHITE_GLOSS`,
  `STAINLESS_HAIRLINE_BLACK`, `WOOD_OAK_LIGHT`, `PAINTED_HOSPITAL_WHITE` (antibacterial),
  `STAINLESS_CHECKER_HEAVY` (freight); floor `RUBBER_STUD_GREY`, `VINYL_HOSPITAL`,
  `CHECKER_PLATE_ALU`; ceiling `FLAT_PANEL_LED`. Prices for these are added to the
  seeded price books with the same "indicative 2026 EGP" note, so quotes still work.
- About 14 reference designs: passenger × {Modern, Classic, Luxury, Minimal, Nature},
  bed × {Healthcare ×2}, freight × {Industrial ×2}, home × {Modern, Luxury, Minimal},
  each with its own dimensions, door placements and openings, load, style and a featured
  flag. The existing 3 models are updated in place (type PASSENGER plus a style), not
  deleted, because orders reference them.
- Prod note: seeds are not run by deploy (see `catalog-asset-seeding-prod`); the
  runbook section lists the migration plus seeder commands.

## 7. The studio workspace (`/studio`)

Route `app/studio/page.tsx`, a client component shell with a server `metadata` export
(SEO: "Montra Cabin Studio — design your elevator cabin"). `/design-cabin` and
`/design-cabin/configure` redirect to `/studio`. `/design-cabin/review` stays as the
ordering step. Header, footer, mobile drawer, home showcase, sitemap, services and
how-it-works links move to `/studio`.

Desktop layout (≥1024px), full-viewport app shell, no marketing header:

```
┌ Top bar ─────────────────────────────────────────────────────────────────────────┐
│ Montra Studio │ Type ▾ │ [Simple|Pro] │ ↶ ↷ │ design name ✎ │ Save Share Export │ price · Order │
├──────┬──────────────────────────────────────────────────────────┬───────────────┤
│ Tool │  View tabs: 3D · Top · Front · Side  (Pro: Split)          │  Inspector     │
│ rail │                                                            │  (active tool) │
│      │                 canvas                                     │                │
│ ▣ Ref│                                                            │                │
│ ▣ Siz│                                                            ├───────────────┤
│ ▣ Dor│   camera: Outside · Inside · X-ray · Explode · Reset        │  Checks (Pro)  │
│ ▣ Wal│                                                            │  / Summary     │
│ ▣ Cei├──────────────────────────────────────────────────────────┴───────────────┤
│ ▣ Flo│ Status (Pro): W×D×H · area m² · load kg · persons · doors · ✓/⚠/✕ checks        │
│ ▣ COP│                                                                            │
│ ▣ Acc│                                                                            │
└──────┴────────────────────────────────────────────────────────────────────────────┘
```

Tools (the left rail), each opening its panel in the inspector:

| Tool | Simple | Pro |
|---|---|---|
| **References** | Gallery of reference designs filtered by type, style chips; one tap applies a whole design | Same, plus "Apply finishes only" (keeps geometry) |
| **Size** | Size presets for the type as cards ("Fits 8 persons") | Numeric W/D/H with limits, rated-load picker, presets, live area and load readout |
| **Doors** | Door opening type as picture cards; doors count locked to 1 unless type allows through-car ("Front + back") | Full door list: wall, offset, width, height, opening, add/remove, click-to-place on canvas |
| **Walls / Ceiling / Floor** | Material swatches with large previews | Same, plus the finish specs (finish, colour hex, thickness) as read-only detail |
| **Control panel** | Panel style swatches | Panel style + wall + offset slider + reset |
| **Accessories** | Handrail, mirror, lighting as swatches | Same; any other catalog group appears here generically |
| **Engineering** | hidden; a friendly "Fits N persons · ✓ safe" pill | Full check list with codes and details |

The inspector shows the selected object when the user clicks in the canvas: clicking a
door selects it (door panel), a wall opens the walls tool, the floor opens floor, and so on.

Simple versus Pro is a **presentation switch over one design state**. Switching never
loses data. Anything set in Pro stays when you go back to Simple; Simple only hides
controls. Mode is remembered per browser. New visitors start in Simple; a `?mode=pro`
link opens Pro.

First run in Simple mode shows a short start screen over the canvas: choose the lift
type (4 illustrated cards), then choose a reference (gallery), then the studio. Pro
skips it and opens on the last design or the type's default.

Mobile (<1024px): the canvas sits on top at 55vh. The tool rail becomes a horizontally
scrolling tab strip under the canvas, and the inspector is the content below it. The
top bar collapses to type, mode, price and a "⋯" menu (undo, redo, save, share, export).
RTL mirrors the rail and inspector sides.

Visual language: Montra "Elevated Premium Industrial" tokens from
`MONTRA_DESIGN_SYSTEM.md`, light and dark. The canvas has a neutral studio backdrop
and the chrome is quiet so the cabin is the hero. Studio strings live in
`lib/cabin/studio-i18n.ts` (ar/en dictionary) rather than more inline `L()` pairs.

## 8. Renderer upgrades (`Cabin3DView`, plan and elevation views)

- Appearance comes from `lib/cabin/appearance.ts`: specs first, then the legacy regex
  fallback. Both the 3D view and the 2D swatches use it, and `swatch.ts` delegates to it.
- Groups are picked by `renderSlot`, falling back to code.
- Door opening type is drawn:
  - CENTER: two leaves meeting in the middle.
  - SIDE_2 / SIDE_3: 2 or 3 telescopic leaves with seam lines.
  - VERTICAL_BIPARTING: a horizontal seam.
  - SWING: one leaf with a handle.
  - The plan view draws the matching symbol: leaves, plus a swing arc for SWING.
- Door height is drawn from `heightMm`.
- A **Side** elevation (LEFT wall) is added. Plan and elevations get **dimension lines**
  (overall W/D/H, door widths and offsets, COP offset) in a CAD style, shared by screen
  and export.
- The canvas exposes `captureSnapshot(): Promise<string>` (PNG data URL) through a ref,
  using a one-off render with `preserveDrawingBuffer` behaviour emulated by rendering and
  reading back in the same frame. PNG and PDF export use it.

## 9. Store changes

`cabinDesign.store.ts` gains:
- `elevatorType`, `ratedLoadKg`, `designName`, `savedDesignId`.
- `setElevatorType(type)`: resets to the type's defaults and re-fits doors and COP.
- `setRatedLoad(kg)`.
- Door `opening` and `heightMm` setters.
- `applyModel(model, {finishesOnly})`.
- Type profiles loaded from the API.
- **History**: a snapshot stack of the design state (type, load, dimensions, doors,
  selections, COP) with `undo` and `redo`. Snapshots are captured on committed actions,
  not per drag frame, so a drag commits one entry on pointer-up. Capped at 50 entries,
  not persisted. Keyboard: Ctrl/⌘+Z and Ctrl/⌘+Shift+Z.
- `mode: 'simple' | 'pro'`, persisted in its own small store so it isn't in history.
- Limits come from the active type's profile.
- Persisted keys grow by `elevatorType`, `ratedLoadKg`, `designName` and `savedDesignId`.
  An older persisted state rehydrates as PASSENGER with no load, and the load is then
  auto-derived.

## 10. Save, share, export (login-gated) and "My designs"

- **Save**: logged-in customers get `POST/PATCH /cabin/designs` (existing endpoints),
  now carrying `name`, `elevatorType`, `ratedLoadKg`, door `opening`. An anonymous
  click on Save, Share or Export opens a "Create a free account to save and export"
  dialog that links to `/login?redirect=/studio`. The local design survives the round
  trip because it is persisted.
- **My designs** at `/studio/designs`: cards with a thumbnail (a stored PNG is out of
  scope, so a live mini plan-view SVG is used), name, type, size, updated date. Actions:
  Open, Duplicate, Delete, Share.
- **Share**: `POST /cabin/designs/:id/share` returns `{ token, url }` (idempotent).
  `DELETE /cabin/designs/:id/share` revokes it. Public `GET /cabin/shared/:token`
  returns the design, **with no user or manufacturer fields and no price**. The page
  `/studio/shared/[token]` shows a read-only studio with "Open a copy in Studio",
  which loads it into the local design. Shared tokens are random, unguessable and
  revocable.
- **Export** (client-side, login-gated):
  - **PDF spec sheet**: route `/studio/print` renders a print-optimised A4 page: a
    branded header, the 3D snapshot, dimensioned plan, front and side drawings, a spec
    table (type, dimensions, area, rated load, persons, doors with opening, width,
    height and offset, COP, every selected finish), the checks list, and the date plus
    design name. It then calls `window.print()`. The price is included only when a
    quote exists, and marked "indicative".
  - **DXF** (AutoCAD R12 ASCII) of plan, front and side, placed side by side in mm,
    with LINE, ARC and TEXT entities and layers `CABIN`, `DOORS`, `COP`, `DIMS`, `TEXT`,
    from `lib/cabin/export/dxf.ts`. It is pure and unit-tested.
  - **SVG** of the drawings sheet and a **PNG** of the 3D view.
- Anonymity is preserved: no manufacturer data anywhere in the share or export payload.

## 11. Backend endpoints summary

| Method | Path | Auth | New? |
|---|---|---|---|
| GET | `/cabin/elevator-types` | public | new |
| GET | `/cabin/models?type=&style=` | public | filter params new |
| POST | `/cabin/quote` | public | accepts `elevatorType`, `ratedLoadKg`, door `opening`; validates against the profile |
| POST/PATCH | `/cabin/designs[/:id]` | customer | new fields |
| POST/DELETE | `/cabin/designs/:id/share` | customer | new |
| GET | `/cabin/shared/:token` | public | new |
| admin | `/admin/cabin/option-groups` `renderSlot`; `/admin/cabin/models` type, style, featured, load | admin | fields new |

The public quote gets a throttle (`@Throttle`) of 60/min per IP if the throttler module
is present. The admin catalog page gets the `renderSlot` select, and the model form
gets type, style, featured and load fields.

## 12. Error handling

- Type profiles fail to load: the studio uses built-in PASSENGER fallback limits and
  shows a quiet banner. Pricing still works.
- 422 from quote: the message is shown in the price pill tooltip and in the checks
  panel, as today.
- WebGL is unavailable: fall back to the Top view (existing Playwright test).
- Share token not found or revoked: a friendly 404 page with a "Start designing" CTA.
- Export fails (canvas capture): the PDF still prints without the 3D image.

## 13. Testing

- Backend unit: elevator-type profile validation (each limit and each error message),
  share token generation and revocation, the shared view strips user/price, and the DTO
  accepts `opening`/`heightMm`/`elevatorType`.
- Backend e2e (real MySQL): quote with type limits (200 in range, 422 out of range),
  design save with new fields, share/revoke/public fetch, and old payloads without
  type still work.
- Frontend vitest: `engineering.ts` (table edges, interpolation beyond 2500 kg / 20
  persons), `appearance.ts`, `dxf.ts` (valid section structure, entity counts), store
  history (undo/redo, drag coalescing), `setElevatorType` re-fits.
- Playwright `cabin-studio.spec.ts` updated to the `/studio` flow:
  - Simple: type, reference, finish swap, price shows.
  - Pro: numeric width, a check turns red, undo restores.
  - Mobile RTL.
  - No-WebGL fallback.
- `tsc` clean in backend, frontend-client and frontend-admin.

## 14. Out of scope (v1)

- Per-wall different finishes, which needs a pricing change.
- Panoramic, car lift and dumbwaiter types.
- Shaft and pit/headroom design.
- Server-rendered thumbnails.
- Collaborative editing.
- Type-specific price surcharges.
- Measurement tool inside 3D.
- Importing DXF.

## 15. Build order

1. Backend: migration, types, profiles endpoint, DTOs and validation, share, seeds, tests.
2. Frontend foundation: types, engineering, appearance, styles, i18n dictionary, store
   (type, load, history, mode), with unit tests.
3. Renderer upgrades: slots, appearance, openings, door heights, side view, dimension
   lines, snapshot.
4. Studio workspace: shell, top bar, rail, inspector panels for both modes, start
   screen, mobile, redirects and links.
5. Save, share, export: My designs, shared page, print sheet, DXF/SVG/PNG, login gate.
6. Admin fields, Playwright, full verification.
