# Montra Cabin Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 3-step cabin wizard with Montra Cabin Studio: a two-mode (Simple/Pro), multi-elevator-type cabin design workspace with engineering checks, save/share, and PDF/DXF/SVG/PNG export.

**Architecture:** Backend (NestJS + Prisma/MySQL) owns elevator-type profiles, validates designs against them, stores new design fields and share tokens, and seeds appearance data plus reference designs. Frontend (`frontend-client`, Next 16 + zustand + three.js) adds pure libs (engineering, appearance, drawings, dxf, history), extends the existing store, upgrades the renderer, and builds a new `/studio` app-shell route whose Simple/Pro modes are presentation switches over one design state.

**Tech Stack:** NestJS 10, Prisma 5 (MySQL), class-validator, jest (unit + e2e on real MySQL :3307); Next.js 16 App Router, React 19, zustand 5, three 0.186, Tailwind v4 tokens, vitest; Playwright in `e2e/`.

**Spec:** `docs/superpowers/specs/2026-09-27-montra-cabin-studio-design.md` — read it first; this plan argues from it.

## Global Constraints

- Work only in the worktree `/Users/mahmoodmakhloof/Projects/elevator-ecommerce/.claude/worktrees/cabin-studio` on branch `feature/montra-cabin-studio`. Stage explicit paths; never `git add -A`. Never push.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `frontend-client/AGENTS.md`: this is Next 16 — read `node_modules/next/dist/docs/` for any routing/metadata API you are unsure of.
- UI uses Montra tokens only (`bg-card`, `text-muted-foreground`, `border-border`, `bg-electric`…); no raw hex / `slate-*` in chrome (material colours inside the 3D/drawings are fine). No `shadow-2xl`, no `rounded-2xl+` except large media. Light + dark via tokens (never `dark:` colour overrides).
- Arabic-first, RTL-safe: logical props (`ms-`, `me-`, `text-start`), numbers in `dir="ltr"`, icons that point get `rtl:rotate-180`.
- Customers never see manufacturers: no manufacturer id/name/price split in any new payload (share view, export).
- `elevatorType` omitted ⇒ `PASSENGER` everywhere, so old clients and existing tests keep passing.
- Engineering checks are advisory: they never block quote or save; an `error` blocks ordering only.
- Backend global `ValidationPipe` uses `forbidNonWhitelisted: true` — every field the studio sends must be declared in the DTO.
- Types: `ElevatorType = 'PASSENGER' | 'BED' | 'FREIGHT' | 'HOME'`; `DoorOpening = 'CENTER' | 'SIDE_2' | 'SIDE_3' | 'VERTICAL_BIPARTING' | 'SWING'`; `CabinRenderSlot = 'WALL' | 'CEILING' | 'FLOOR' | 'DOOR' | 'COP' | 'HANDRAIL' | 'MIRROR' | 'LIGHTING' | 'NONE'`; styles `MODERN | CLASSIC | LUXURY | MINIMAL | NATURE | HEALTHCARE | INDUSTRIAL`.
- Test DB: e2e run with `E2E_DATABASE_URL` pointing at the isolated test MySQL (port 3307, `npm run test:db:up`); never at the dev DB.
- The backend `node_modules` in this worktree is a private clone, so `npx prisma generate` here does not affect the main checkout. The frontend `node_modules` is a symlink to the main checkout: do not install packages.

## Review Focus

1. **Old persisted localStorage state / old API payloads** (no `elevatorType`, doors without `opening`, >4 doors) must rehydrate or validate as PASSENGER without crashing. The expected behaviour is that the studio loads and extra doors are trimmed by fitting. Tests: Task 7 (store rehydrate) and Task 2 (e2e: old payload quotes 200).
2. **Switching elevator type mid-design** (e.g. a FREIGHT 3000×5000 design switched to HOME) must clamp to the new limits, re-fit doors and COP, and replace disallowed door openings. It must never leave an invalid state that the quote endpoint 422s forever. Test: Task 7.
3. **Undo during/after drags**: one drag produces one history entry, and undo after a type change restores the type and its limits. Test: Task 7.
4. **Share view leaks**: the public shared payload must not contain `userId`, `user`, `estimatedPrice`, `manufacturerId` or `shareToken` of other designs. Test: Task 3 e2e asserts absent keys.
5. **Engineering boundary values**: loads exactly on table rows, above 2500 kg, persons >20, and zero-area input. The expected behaviour is exact table values, linear extension and no NaN. Test: Task 5.

---

## File map

Backend (`backend/`):
- `prisma/schema.prisma` — enums `ElevatorType`, `CabinRenderSlot`; fields on `CabinDesign`, `CabinModel`, `CabinOptionGroup`.
- `prisma/migrations/20260927100000_cabin_studio/migration.sql` — new.
- `src/cabin/elevator-types.ts` — new: profiles and `designProblem()` validator (pure).
- `src/cabin/elevator-types.spec.ts` — new.
- `src/cabin/cabin-styles.ts` — new: style list.
- `src/cabin/cabin-share.ts` — new: `newShareToken()`, `toSharedDesignView()` (pure).
- `src/cabin/cabin-share.spec.ts` — new.
- `src/cabin/dto/cabin-standard-catalog.dto.ts` — DTO fields.
- `src/cabin/cabin-public.controller.ts` — `elevator-types`, `styles`, models filter, `shared/:token`, quote validation, throttle.
- `src/cabin/cabin-client.controller.ts` — share/unshare.
- `src/cabin/cabin-designs.service.ts` — persist new fields, validate, share.
- `src/cabin/cabin-standard-catalog.service.ts` — models filter, admin fields.
- `prisma/seed-cabin-studio.ts` — new idempotent seeder (appearance, slots, new options and prices, reference designs).
- `test/e2e/cabin-studio.e2e-spec.ts` — new.

Frontend (`frontend-client/`):
- `lib/cabin/types.ts` — extend types.
- `lib/cabin/engineering.ts` + `.test.ts` — EN 81-20 checks.
- `lib/cabin/appearance.ts` + `.test.ts` — specs-first appearance; `materials.ts` / `swatch.ts` delegate.
- `lib/cabin/styles.ts` — style metadata (ar/en, accent).
- `lib/cabin/studio-i18n.ts` — `useStudioText()` dictionary.
- `lib/cabin/slots.ts` — `pickBySlot(catalog, selections, slot)`.
- `lib/cabin/drawings.ts` + `.test.ts` — pure drawing primitives for plan/front/side with dimension lines.
- `lib/cabin/export/dxf.ts` + `.test.ts`, `lib/cabin/export/svg.ts`, `lib/cabin/export/download.ts`.
- `lib/store/cabinDesign.store.ts` (+ test) — type, load, name, savedDesignId, openings, history, profiles.
- `lib/store/studioUi.store.ts` — mode, active tool, view (persisted separately).
- `lib/api/client.ts` — new methods.
- `components/cabin/Cabin3DView.tsx` — slots, appearance, openings, snapshot handle.
- `components/cabin/CabinDrawing.tsx` — SVG renderer of `drawings.ts` sheets.
- `components/cabin/CabinPlanView.tsx` — opening symbols.
- `components/studio/*` — new workspace: `StudioShell`, `StudioTopBar`, `ToolRail`, `StudioCanvas`, `Inspector`, `StatusBar`, `StartScreen`, `AuthGateDialog`, `ExportMenu`, `panels/{ReferencesPanel,SizePanel,DoorsPanel,FinishPanel,CopPanel,AccessoriesPanel,EngineeringPanel}.tsx`.
- `components/layout/SiteChrome.tsx` — hides the header and footer on workspace routes.
- `app/studio/{page.tsx,StudioClient.tsx}`, `app/studio/designs/page.tsx`, `app/studio/shared/[token]/page.tsx`, `app/studio/print/page.tsx`.
- `app/design-cabin/page.tsx` and `configure/page.tsx` become redirects; `review/page.tsx` shows the new fields and blocks on errors.
- Link updates: `components/layout/{Header,Footer,MobileDrawer}.tsx`, `components/home/sections/CabinShowcaseSection.tsx`, `components/home/heroServices.ts`, `app/services/ServicesContent.tsx`, `app/how-it-works/page.tsx`, `app/sitemap.ts`.

Admin (`frontend-admin/`): `app/dashboard/cabin-catalog/page.tsx`, `lib/types/index.ts`, `lib/api/client.ts`: renderSlot and model type/style/featured/load.

E2E: `e2e/tests/cabin-studio.spec.ts` rewritten for `/studio`.

---

### Task 1: Backend schema, elevator-type profiles, styles, profile endpoints

**Files:**
- Modify: `backend/prisma/schema.prisma` (models `CabinOptionGroup`, `CabinModel` ~2134, `CabinDesign` ~2221)
- Create: `backend/prisma/migrations/20260927100000_cabin_studio/migration.sql`
- Create: `backend/src/cabin/elevator-types.ts`, `backend/src/cabin/elevator-types.spec.ts`, `backend/src/cabin/cabin-styles.ts`
- Modify: `backend/src/cabin/cabin-public.controller.ts`

**Interfaces:**
- Produces: `ELEVATOR_TYPES: ElevatorTypeProfile[]`, `profileFor(type?: string): ElevatorTypeProfile` (unknown/undefined ⇒ PASSENGER), `designProblem(input: TypedDesignInput): string | null`, `CABIN_STYLES`, `GET /cabin/elevator-types`, `GET /cabin/styles`.

- [ ] **Step 1: Schema.** Add to `schema.prisma`:

```prisma
enum ElevatorType {
  PASSENGER
  BED
  FREIGHT
  HOME
}

enum CabinRenderSlot {
  WALL
  CEILING
  FLOOR
  DOOR
  COP
  HANDRAIL
  MIRROR
  LIGHTING
  NONE
}
```

In `CabinOptionGroup`: `renderSlot CabinRenderSlot @default(NONE)`.
In `CabinModel`: `elevatorType ElevatorType @default(PASSENGER)`, `styleCode String?`, `isFeatured Boolean @default(false)`, `ratedLoadKg Int?`, plus `@@index([elevatorType])`.
In `CabinDesign`: `name String?`, `elevatorType ElevatorType @default(PASSENGER)`, `ratedLoadKg Int?`, `shareToken String? @unique`, `sharedAt DateTime?`.

- [ ] **Step 2: Migration SQL.** Write `migration.sql` by hand (MySQL). Match the style of `20260926150000_cabin_cop_placement/migration.sql`, and check table names via `@@map` (`cabin_option_groups`, `cabin_models`, `cabin_designs`):

```sql
ALTER TABLE `cabin_option_groups` ADD COLUMN `renderSlot` ENUM('WALL','CEILING','FLOOR','DOOR','COP','HANDRAIL','MIRROR','LIGHTING','NONE') NOT NULL DEFAULT 'NONE';

ALTER TABLE `cabin_models`
  ADD COLUMN `elevatorType` ENUM('PASSENGER','BED','FREIGHT','HOME') NOT NULL DEFAULT 'PASSENGER',
  ADD COLUMN `styleCode` VARCHAR(191) NULL,
  ADD COLUMN `isFeatured` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `ratedLoadKg` INTEGER NULL;
CREATE INDEX `cabin_models_elevatorType_idx` ON `cabin_models`(`elevatorType`);

ALTER TABLE `cabin_designs`
  ADD COLUMN `name` VARCHAR(191) NULL,
  ADD COLUMN `elevatorType` ENUM('PASSENGER','BED','FREIGHT','HOME') NOT NULL DEFAULT 'PASSENGER',
  ADD COLUMN `ratedLoadKg` INTEGER NULL,
  ADD COLUMN `shareToken` VARCHAR(191) NULL,
  ADD COLUMN `sharedAt` DATETIME(3) NULL;
CREATE UNIQUE INDEX `cabin_designs_shareToken_key` ON `cabin_designs`(`shareToken`);
```

Verify: `cd backend && npx prisma validate && npx prisma generate`. Then, if the test DB is up, run `DATABASE_URL=$E2E_DATABASE_URL npx prisma migrate deploy`. Also run `npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url <test db url>`. It must report no difference; if it reports one, fix the SQL to match what Prisma expects.

- [ ] **Step 3: Failing test** `backend/src/cabin/elevator-types.spec.ts`:

```ts
import { ELEVATOR_TYPES, profileFor, designProblem } from './elevator-types';

const door = (o: Partial<any> = {}) => ({ wall: 'FRONT', offsetMm: 100, widthMm: 900, ...o });

describe('elevator types', () => {
  it('defines the four v1 types with sane limits and presets inside them', () => {
    expect(ELEVATOR_TYPES.map((t) => t.code)).toEqual(['PASSENGER', 'BED', 'FREIGHT', 'HOME']);
    for (const t of ELEVATOR_TYPES) {
      expect(t.openings).toContain(t.defaults.opening);
      for (const p of t.sizePresets) {
        expect(p.widthMm).toBeGreaterThanOrEqual(t.limits.minWidthMm);
        expect(p.widthMm).toBeLessThanOrEqual(t.limits.maxWidthMm);
        expect(p.depthMm).toBeGreaterThanOrEqual(t.limits.minDepthMm);
        expect(p.depthMm).toBeLessThanOrEqual(t.limits.maxDepthMm);
      }
    }
  });

  it('falls back to PASSENGER for unknown or missing types', () => {
    expect(profileFor(undefined).code).toBe('PASSENGER');
    expect(profileFor('ROCKET').code).toBe('PASSENGER');
  });

  it('accepts a normal passenger cabin', () => {
    expect(designProblem({ widthMm: 1100, depthMm: 1400, heightMm: 2300, doorPlacements: [door()] })).toBeNull();
  });

  it('names the field and the range when a dimension is out of range', () => {
    const p = designProblem({ elevatorType: 'HOME', widthMm: 2000, depthMm: 1200, heightMm: 2200, doorPlacements: [door({ widthMm: 800 })] });
    expect(p).toMatch(/width/i);
    expect(p).toMatch(/700.*1400/);
  });

  it('rejects too many doors, a door opening not allowed for the type, and a too-wide door', () => {
    const base = { elevatorType: 'HOME', widthMm: 1000, depthMm: 1250, heightMm: 2200 };
    expect(designProblem({ ...base, doorPlacements: [door({ widthMm: 800, opening: 'VERTICAL_BIPARTING' })] })).toMatch(/opening/i);
    expect(designProblem({ ...base, doorPlacements: [door({ widthMm: 1200 })] })).toMatch(/door width/i);
    expect(designProblem({ ...base, doorPlacements: [1, 2, 3, 4].map((i) => door({ widthMm: 700, wall: ['FRONT', 'BACK', 'LEFT', 'RIGHT'][i - 1] })) })).toMatch(/doors/i);
  });

  it('rejects a door taller than the cabin allows', () => {
    expect(designProblem({ widthMm: 1100, depthMm: 1400, heightMm: 2200, doorPlacements: [door({ heightMm: 2150 })] })).toMatch(/door height/i);
  });

  it('ignores a missing opening (old clients)', () => {
    expect(designProblem({ elevatorType: 'FREIGHT', widthMm: 1400, depthMm: 2400, heightMm: 2300, doorPlacements: [door({ widthMm: 1300 })] })).toBeNull();
  });
});
```

Run `cd backend && npx jest src/cabin/elevator-types.spec.ts`. It should fail because the module is not found.

- [ ] **Step 4: Implement** `backend/src/cabin/elevator-types.ts`:

```ts
/**
 * What each kind of lift allows. The studio reads these from
 * GET /cabin/elevator-types, and the quote/design endpoints enforce them, so the
 * limits live in exactly one place. Sizes follow ISO 4190-1 nominal cars.
 */
export type ElevatorType = 'PASSENGER' | 'BED' | 'FREIGHT' | 'HOME';
export type DoorOpening = 'CENTER' | 'SIDE_2' | 'SIDE_3' | 'VERTICAL_BIPARTING' | 'SWING';
export const DOOR_OPENINGS: DoorOpening[] = ['CENTER', 'SIDE_2', 'SIDE_3', 'VERTICAL_BIPARTING', 'SWING'];

export interface ElevatorTypeProfile {
  code: ElevatorType;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  limits: {
    minWidthMm: number; maxWidthMm: number;
    minDepthMm: number; maxDepthMm: number;
    minHeightMm: number; maxHeightMm: number;
    maxDoors: number;
    minDoorWidthMm: number; maxDoorWidthMm: number;
    minDoorHeightMm: number; maxDoorHeightMm: number;
  };
  defaults: {
    widthMm: number; depthMm: number; heightMm: number;
    doorWidthMm: number; doorHeightMm: number;
    opening: DoorOpening; ratedLoadKg: number;
  };
  openings: DoorOpening[];
  loadSteps: number[];
  sizePresets: Array<{ code: string; name: string; nameAr: string; widthMm: number; depthMm: number; heightMm: number; ratedLoadKg: number }>;
  ordersEnabled: boolean;
}

/** Headroom a door leaf needs under the cabin ceiling (frame + header). */
export const DOOR_HEADROOM_MM = 100;

export const ELEVATOR_TYPES: ElevatorTypeProfile[] = [
  {
    code: 'PASSENGER',
    name: 'Passenger lift', nameAr: 'مصعد ركاب',
    description: 'Residential and commercial buildings', descriptionAr: 'المباني السكنية والتجارية',
    limits: { minWidthMm: 800, maxWidthMm: 2500, minDepthMm: 800, maxDepthMm: 3000, minHeightMm: 2100, maxHeightMm: 3000, maxDoors: 4, minDoorWidthMm: 700, maxDoorWidthMm: 1400, minDoorHeightMm: 2000, maxDoorHeightMm: 2700 },
    defaults: { widthMm: 1100, depthMm: 1400, heightMm: 2300, doorWidthMm: 800, doorHeightMm: 2100, opening: 'CENTER', ratedLoadKg: 630 },
    openings: ['CENTER', 'SIDE_2', 'SIDE_3'],
    loadSteps: [320, 450, 630, 800, 1000, 1275, 1600, 2000],
    sizePresets: [
      { code: 'P630', name: '8 persons', nameAr: '٨ أشخاص', widthMm: 1100, depthMm: 1400, heightMm: 2300, ratedLoadKg: 630 },
      { code: 'P800', name: '10 persons', nameAr: '١٠ أشخاص', widthMm: 1350, depthMm: 1400, heightMm: 2300, ratedLoadKg: 800 },
      { code: 'P1000', name: '13 persons', nameAr: '١٣ شخصًا', widthMm: 1600, depthMm: 1400, heightMm: 2400, ratedLoadKg: 1000 },
      { code: 'P1275', name: '17 persons', nameAr: '١٧ شخصًا', widthMm: 2000, depthMm: 1400, heightMm: 2400, ratedLoadKg: 1275 },
    ],
    ordersEnabled: true,
  },
  {
    code: 'BED',
    name: 'Hospital / bed lift', nameAr: 'مصعد مستشفى / أسرّة',
    description: 'Deep cars for stretchers and hospital beds', descriptionAr: 'كابينة عميقة للنقالات وأسرّة المستشفيات',
    limits: { minWidthMm: 1000, maxWidthMm: 2000, minDepthMm: 2000, maxDepthMm: 3000, minHeightMm: 2100, maxHeightMm: 3000, maxDoors: 2, minDoorWidthMm: 900, maxDoorWidthMm: 1400, minDoorHeightMm: 2000, maxDoorHeightMm: 2700 },
    defaults: { widthMm: 1200, depthMm: 2300, heightMm: 2300, doorWidthMm: 1100, doorHeightMm: 2100, opening: 'SIDE_2', ratedLoadKg: 1275 },
    openings: ['SIDE_2', 'SIDE_3', 'CENTER'],
    loadSteps: [1275, 1600, 2000, 2500],
    sizePresets: [
      { code: 'B1275', name: 'Standard bed', nameAr: 'سرير قياسي', widthMm: 1200, depthMm: 2300, heightMm: 2300, ratedLoadKg: 1275 },
      { code: 'B1600', name: 'Bed + attendants', nameAr: 'سرير + مرافقين', widthMm: 1400, depthMm: 2400, heightMm: 2300, ratedLoadKg: 1600 },
      { code: 'B2000', name: 'ICU bed', nameAr: 'سرير عناية مركزة', widthMm: 1500, depthMm: 2700, heightMm: 2300, ratedLoadKg: 2000 },
    ],
    ordersEnabled: true,
  },
  {
    code: 'FREIGHT',
    name: 'Freight / goods lift', nameAr: 'مصعد بضائع',
    description: 'Heavy-duty cars for goods, pallets and trolleys', descriptionAr: 'كابينة شديدة التحمل للبضائع والطبليات والعربات',
    limits: { minWidthMm: 1100, maxWidthMm: 4000, minDepthMm: 1400, maxDepthMm: 6000, minHeightMm: 2100, maxHeightMm: 3500, maxDoors: 2, minDoorWidthMm: 1000, maxDoorWidthMm: 3000, minDoorHeightMm: 2000, maxDoorHeightMm: 3200 },
    defaults: { widthMm: 1500, depthMm: 2700, heightMm: 2300, doorWidthMm: 1400, doorHeightMm: 2100, opening: 'SIDE_2', ratedLoadKg: 2000 },
    openings: ['SIDE_2', 'CENTER', 'VERTICAL_BIPARTING'],
    loadSteps: [1000, 1600, 2000, 2500, 3000, 4000, 5000],
    sizePresets: [
      { code: 'F1600', name: 'Light goods', nameAr: 'بضائع خفيفة', widthMm: 1400, depthMm: 2400, heightMm: 2300, ratedLoadKg: 1600 },
      { code: 'F2000', name: 'Pallet', nameAr: 'طبليات', widthMm: 1500, depthMm: 2700, heightMm: 2300, ratedLoadKg: 2000 },
      { code: 'F3000', name: 'Heavy goods', nameAr: 'بضائع ثقيلة', widthMm: 2000, depthMm: 3000, heightMm: 2500, ratedLoadKg: 3000 },
    ],
    ordersEnabled: true,
  },
  {
    code: 'HOME',
    name: 'Home lift', nameAr: 'مصعد منزلي',
    description: 'Compact lifts for villas and private homes', descriptionAr: 'مصاعد مدمجة للفيلات والمنازل الخاصة',
    limits: { minWidthMm: 700, maxWidthMm: 1400, minDepthMm: 700, maxDepthMm: 1600, minHeightMm: 2000, maxHeightMm: 2400, maxDoors: 3, minDoorWidthMm: 650, maxDoorWidthMm: 900, minDoorHeightMm: 1900, maxDoorHeightMm: 2200 },
    defaults: { widthMm: 1000, depthMm: 1250, heightMm: 2200, doorWidthMm: 800, doorHeightMm: 2000, opening: 'SWING', ratedLoadKg: 320 },
    openings: ['SWING', 'SIDE_2'],
    loadSteps: [150, 250, 320, 400],
    sizePresets: [
      { code: 'H250', name: '3 persons', nameAr: '٣ أشخاص', widthMm: 900, depthMm: 1100, heightMm: 2200, ratedLoadKg: 250 },
      { code: 'H320', name: '4 persons', nameAr: '٤ أشخاص', widthMm: 1000, depthMm: 1250, heightMm: 2200, ratedLoadKg: 320 },
      { code: 'H400', name: '5 persons', nameAr: '٥ أشخاص', widthMm: 1100, depthMm: 1400, heightMm: 2200, ratedLoadKg: 400 },
    ],
    ordersEnabled: true,
  },
];

export function profileFor(type?: string | null): ElevatorTypeProfile {
  return ELEVATOR_TYPES.find((t) => t.code === type) ?? ELEVATOR_TYPES[0];
}

export interface TypedDesignInput {
  elevatorType?: string | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: Array<{ wall: string; offsetMm: number; widthMm: number; heightMm?: number; opening?: string }>;
}

/**
 * Why a design cannot be built as this type of lift, or null. Names the field
 * and the allowed range, because the message is shown to the customer verbatim.
 */
export function designProblem(input: TypedDesignInput): string | null {
  const p = profileFor(input.elevatorType);
  const l = p.limits;
  const range = (label: string, v: number, lo: number, hi: number) =>
    v < lo || v > hi ? `${p.name}: cabin ${label} must be between ${lo} and ${hi} mm (got ${v})` : null;
  const dims =
    range('width', input.widthMm, l.minWidthMm, l.maxWidthMm) ??
    range('depth', input.depthMm, l.minDepthMm, l.maxDepthMm) ??
    range('height', input.heightMm, l.minHeightMm, l.maxHeightMm);
  if (dims) return dims;
  const doors = input.doorPlacements ?? [];
  if (doors.length > l.maxDoors) return `${p.name}: at most ${l.maxDoors} doors (got ${doors.length})`;
  for (const d of doors) {
    if (d.widthMm < l.minDoorWidthMm || d.widthMm > l.maxDoorWidthMm)
      return `${p.name}: door width must be between ${l.minDoorWidthMm} and ${l.maxDoorWidthMm} mm (got ${d.widthMm})`;
    if (d.heightMm != null) {
      const maxH = Math.min(l.maxDoorHeightMm, input.heightMm - DOOR_HEADROOM_MM);
      if (d.heightMm < l.minDoorHeightMm || d.heightMm > maxH)
        return `${p.name}: door height must be between ${l.minDoorHeightMm} and ${maxH} mm (got ${d.heightMm})`;
    }
    if (d.opening && !p.openings.includes(d.opening as DoorOpening))
      return `${p.name}: door opening ${d.opening} is not available (choose ${p.openings.join(', ')})`;
  }
  return null;
}
```

Note: the test "rejects a door taller" uses heightMm 2200, so maxH = min(2700, 2100) = 2100, and 2150 is rejected. The existing store sends `heightMm = round(0.9 * cabinH)`, which is ≥ 2000 only when H ≥ 2223. Task 7 changes the store to send a profile-valid height, so this is fine.

- [ ] **Step 5: Run** the spec. Expected: PASS.

- [ ] **Step 6: Styles and endpoints.** Create `backend/src/cabin/cabin-styles.ts`:

```ts
export const CABIN_STYLES = [
  { code: 'MODERN', name: 'Modern', nameAr: 'عصري', accent: '#3b4a6b' },
  { code: 'CLASSIC', name: 'Classic', nameAr: 'كلاسيكي', accent: '#7a5a3a' },
  { code: 'LUXURY', name: 'Luxury', nameAr: 'فاخر', accent: '#b08d3c' },
  { code: 'MINIMAL', name: 'Minimal', nameAr: 'بسيط', accent: '#9aa0a6' },
  { code: 'NATURE', name: 'Nature', nameAr: 'طبيعي', accent: '#6d7f4e' },
  { code: 'HEALTHCARE', name: 'Healthcare', nameAr: 'رعاية صحية', accent: '#4f8a8b' },
  { code: 'INDUSTRIAL', name: 'Industrial', nameAr: 'صناعي', accent: '#5a5f66' },
] as const;
export type CabinStyleCode = (typeof CABIN_STYLES)[number]['code'];
```

In `cabin-public.controller.ts`, add these before `@Get('models/:id')`, since route order matters for the literal paths:

```ts
  @Public()
  @Get('elevator-types')
  @ApiOperation({ summary: 'Elevator types the studio supports, with their limits and presets' })
  listElevatorTypes() {
    return ELEVATOR_TYPES;
  }

  @Public()
  @Get('styles')
  @ApiOperation({ summary: 'Design styles used to group reference designs' })
  listStyles() {
    return CABIN_STYLES;
  }
```

- [ ] **Step 7: Verify and commit.** Run `cd backend && npx tsc --noEmit -p tsconfig.json && npx jest src/cabin`. Expected: clean, all pass.

```bash
git add backend/prisma/schema.prisma backend/prisma/migrations/20260927100000_cabin_studio backend/src/cabin/elevator-types.ts backend/src/cabin/elevator-types.spec.ts backend/src/cabin/cabin-styles.ts backend/src/cabin/cabin-public.controller.ts
git commit -m "feat(cabin): elevator types, styles and studio schema"
```

---

### Task 2: Backend DTOs, validation and persistence of the new design fields

**Files:**
- Modify: `backend/src/cabin/dto/cabin-standard-catalog.dto.ts`: `CabinDoorPlacementDto`, `CabinMarketQuoteDto`, `CreateStandardCabinDesignDto`, `CreateCabinModelDto`, `CreateCabinOptionGroupDto`
- Modify: `backend/src/cabin/cabin-public.controller.ts`: quote validation, throttle, `models` filter
- Modify: `backend/src/cabin/cabin-designs.service.ts`, `backend/src/cabin/cabin-standard-catalog.service.ts`
- Create: `backend/test/e2e/cabin-studio.e2e-spec.ts`

**Interfaces:**
- Consumes: `designProblem`, `profileFor`, `DOOR_OPENINGS` (Task 1).
- Produces: quote/create/update accept `elevatorType?`, `ratedLoadKg?`, `name?` (create/update only) and door `opening?`. `GET /cabin/models?type=BED&style=HEALTHCARE`. A 422 carries the `designProblem` message.

- [ ] **Step 1: DTOs.** In `CabinDoorPlacementDto`, add:

```ts
  @ApiPropertyOptional({ enum: DOOR_OPENINGS, description: 'How the door leaves open' })
  @IsOptional()
  @IsIn(DOOR_OPENINGS)
  opening?: DoorOpening;
```

Add a reusable pair of fields to both `CabinMarketQuoteDto` and `CreateStandardCabinDesignDto`:

```ts
  @ApiPropertyOptional({ enum: ['PASSENGER', 'BED', 'FREIGHT', 'HOME'], default: 'PASSENGER' })
  @IsOptional()
  @IsIn(['PASSENGER', 'BED', 'FREIGHT', 'HOME'])
  elevatorType?: 'PASSENGER' | 'BED' | 'FREIGHT' | 'HOME';

  @ApiPropertyOptional({ description: 'Rated load (kg) the engineer designs for' })
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(10000)
  ratedLoadKg?: number;
```

Add `name` to `CreateStandardCabinDesignDto` only: `@IsOptional() @IsString() @MaxLength(120) name?: string`. `UpdateStandardCabinDesignDto` inherits everything via `PartialType`. Also make `CreateStandardCabinDesignDto` accept `copPlacement` if it doesn't already; check lines 423–472 and keep what exists.

`CreateCabinOptionGroupDto`: add `@IsOptional() @IsIn([...slots]) renderSlot?`.
`CreateCabinModelDto`: add `elevatorType?`, `styleCode?` (`@IsIn(CABIN_STYLES.map(s=>s.code))`), `isFeatured?` (`@ToBoolean() @IsBoolean()`) and `ratedLoadKg?`.
Update imports: `IsIn`, `Max`, `MaxLength`.

- [ ] **Step 2: Failing e2e.** Create `backend/test/e2e/cabin-studio.e2e-spec.ts`, modelled on `cabin-public.e2e-spec.ts`. Use `seedCabinManufacturer` and `validQuoteBody` from `../helpers/cabin.fixtures`; read that helper first to learn its shape.

```ts
describe('Cabin studio (e2e)', () => {
  // beforeAll: createTestApp, truncateAll, customer = createActor(app,'CUSTOMER'), mfg = seedCabinManufacturer(prisma, {companyName:'Studio Cabins'})
  it('GET /cabin/elevator-types lists the four types', async () => {
    const res = await request(app.getHttpServer()).get(`${P}/cabin/elevator-types`).expect(200);
    expect(res.body.map((t: any) => t.code)).toEqual(['PASSENGER', 'BED', 'FREIGHT', 'HOME']);
  });
  it('quotes an old payload with no type as PASSENGER', async () => {
    await request(app.getHttpServer()).post(`${P}/cabin/quote`).send(validQuoteBody(mfg)).expect(201);
  });
  it('422s a HOME design wider than a home lift allows, naming width', async () => {
    const body = { ...validQuoteBody(mfg), elevatorType: 'HOME', widthMm: 2000 };
    const res = await request(app.getHttpServer()).post(`${P}/cabin/quote`).send(body).expect(422);
    expect(res.body.message).toMatch(/width/i);
  });
  it('accepts door opening + height and saves type, load and name on a design', async () => {
    const body = { ...validQuoteBody(mfg), elevatorType: 'PASSENGER', ratedLoadKg: 630, name: 'Tower A' };
    body.doorPlacements = body.doorPlacements.map((d: any) => ({ ...d, opening: 'SIDE_2', heightMm: 2100 }));
    const res = await request(app.getHttpServer()).post(`${P}/cabin/designs`).set(auth(customer)).send(body).expect(201);
    expect(res.body).toMatchObject({ elevatorType: 'PASSENGER', ratedLoadKg: 630, name: 'Tower A' });
    expect(res.body.doorPlacements[0].opening).toBe('SIDE_2');
    const upd = await request(app.getHttpServer()).patch(`${P}/cabin/designs/${res.body.id}`).set(auth(customer)).send({ name: 'Tower B' }).expect(200);
    expect(upd.body.name).toBe('Tower B');
  });
  it('filters models by type and style', async () => {
    await prisma.cabinModel.create({ data: { code: 'T_BED', name: 'Bed', widthMm: 1200, depthMm: 2300, heightMm: 2300, defaultDoorPlacements: [], elevatorType: 'BED', styleCode: 'HEALTHCARE' } });
    const res = await request(app.getHttpServer()).get(`${P}/cabin/models?type=BED&style=HEALTHCARE`).expect(200);
    expect(res.body.every((m: any) => m.elevatorType === 'BED')).toBe(true);
    expect(res.body.some((m: any) => m.code === 'T_BED')).toBe(true);
  });
});
```

If `validQuoteBody`'s dimensions fall outside the PASSENGER limits (for example height < 2100), adjust the test body explicitly rather than weakening the limits. POST status codes may be 200 or 201: check what `cabin-public.e2e-spec.ts` expects for `/cabin/quote` and mirror it.

Run: `cd backend && npm run test:db:up && npx jest --config test/jest-e2e.json test/e2e/cabin-studio.e2e-spec.ts`. Expected: FAIL.

- [ ] **Step 3: Quote validation.** In `cabin-public.controller.ts` `marketQuote`:

```ts
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('quote')
  async marketQuote(@Body() dto: CabinMarketQuoteDto) {
    const problem = designProblem(dto);
    if (problem) throw new UnprocessableEntityException(problem);
    const quote = await this.marketPricing.quote(dto);
    return this.marketPricing.toPublicQuote(quote);
  }
```

Import `Throttle` from `@nestjs/throttler`, the same way `payments/invoice.controller.ts` does. `marketPricing.quote` receives extra fields it ignores. Confirm that `CabinMarketDesignInput` typing accepts them, or destructure the fields it needs.

Models filter:

```ts
  @Public()
  @Get('models')
  listModels(@Query('type') type?: string, @Query('style') style?: string) {
    return this.standardCatalog.listPublicModels({ type, style });
  }
```

In the service:

```ts
  async listPublicModels(filter: { type?: string; style?: string } = {}) {
    const types = ['PASSENGER', 'BED', 'FREIGHT', 'HOME'];
    return this.prisma.cabinModel.findMany({
      where: {
        isActive: true,
        ...(filter.type && types.includes(filter.type) ? { elevatorType: filter.type as any } : {}),
        ...(filter.style ? { styleCode: filter.style } : {}),
      },
      include: { modelOptions: { include: { option: true } } },
      orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }],
    });
  }
```

Admin create/update of groups and models must pass the new fields through. Check `createGroup`/`updateGroup`/`createModel`/`updateModel` in the same service. If they spread the DTO, no change is needed; if they list fields, add them.

- [ ] **Step 4: Design persistence.** In `cabin-designs.service.ts`:
  - `createDesign`: after `applyModelDefaults`, run `const problem = designProblem({ elevatorType: dto.elevatorType, ...base }); if (problem) throw new UnprocessableEntityException(problem);`. Persist `name: dto.name ?? null`, `elevatorType: dto.elevatorType ?? model?.elevatorType ?? 'PASSENGER'` and `ratedLoadKg: dto.ratedLoadKg ?? null`. `applyModelDefaults` should also return `elevatorType` and `ratedLoadKg` from the model when present.
  - `updateDesign`: compute `mergedType = dto.elevatorType ?? existing.elevatorType` and validate `designProblem({ elevatorType: mergedType, ...merged })` only when geometry or type changed. Write `name`, `elevatorType` and `ratedLoadKg` when present in the DTO.

- [ ] **Step 5: Run** the e2e spec, the whole cabin unit suite and the existing cabin e2e specs:

`npx jest src/cabin && npx jest --config test/jest-e2e.json test/e2e/cabin-` — all pass. If an existing test fails because its fixture dimensions or doors violate the PASSENGER profile (for example 8 doors, or a door narrower than 700), change the test fixture to a buildable design and note it in the commit body. Do not loosen the profile unless a real ISO case demands it.

- [ ] **Step 6: Commit** `feat(cabin): studio fields on quote/design, type validation, model filters`. Stage the DTO, controller, services and the e2e spec, plus any fixture edits.

---

### Task 3: Share links (backend)

**Files:**
- Create: `backend/src/cabin/cabin-share.ts`, `backend/src/cabin/cabin-share.spec.ts`
- Modify: `backend/src/cabin/cabin-designs.service.ts`, `backend/src/cabin/cabin-client.controller.ts`, `backend/src/cabin/cabin-public.controller.ts`
- Modify: `backend/test/e2e/cabin-studio.e2e-spec.ts`

**Interfaces:**
- Produces:
  - `POST /cabin/designs/:id/share` returns `{ token: string }`.
  - `DELETE /cabin/designs/:id/share` returns `{ message }`.
  - `GET /cabin/shared/:token` returns `SharedDesignView`.

- [ ] **Step 1: Failing unit test** `cabin-share.spec.ts`:

```ts
import { newShareToken, toSharedDesignView } from './cabin-share';

it('makes 22-char url-safe unique tokens', () => {
  const a = newShareToken(), b = newShareToken();
  expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(a).not.toBe(b);
});

it('strips owner, price, manufacturer and token from the shared view', () => {
  const view = toSharedDesignView({
    id: 'd1', userId: 'u1', user: { email: 'x' }, manufacturerId: 'm', estimatedPrice: 5, shareToken: 't', status: 'DRAFT',
    name: 'Lobby', elevatorType: 'PASSENGER', ratedLoadKg: 630, widthMm: 1100, depthMm: 1400, heightMm: 2300,
    doorPlacements: [], copPlacement: null, modelId: null, updatedAt: new Date('2026-09-27'),
    selections: [{ groupId: 'g', optionId: 'o', option: { id: 'o', code: 'C', name: 'N' } }],
  } as any);
  for (const k of ['userId', 'user', 'manufacturerId', 'estimatedPrice', 'shareToken', 'status', 'id']) expect(view).not.toHaveProperty(k);
  expect(view).toMatchObject({ name: 'Lobby', elevatorType: 'PASSENGER', widthMm: 1100, optionIds: ['o'] });
});
```

- [ ] **Step 2: Implement** `cabin-share.ts`:

```ts
import { randomBytes } from 'crypto';

/** 128 bits, url-safe. Unguessable, so a share link is its own authorisation. */
export function newShareToken(): string {
  return randomBytes(16).toString('base64url');
}

export interface SharedDesignView {
  name: string | null;
  elevatorType: string;
  ratedLoadKg: number | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: unknown;
  copPlacement: unknown;
  modelId: string | null;
  optionIds: string[];
  updatedAt: Date;
}

/** Everything needed to redraw the cabin, and nothing about who drew it or what it costs. */
export function toSharedDesignView(d: any): SharedDesignView {
  return {
    name: d.name ?? null,
    elevatorType: d.elevatorType ?? 'PASSENGER',
    ratedLoadKg: d.ratedLoadKg ?? null,
    widthMm: d.widthMm,
    depthMm: d.depthMm,
    heightMm: d.heightMm,
    doorPlacements: d.doorPlacements ?? [],
    copPlacement: d.copPlacement ?? null,
    modelId: d.modelId ?? null,
    optionIds: (d.selections ?? []).map((s: { optionId: string }) => s.optionId),
    updatedAt: d.updatedAt,
  };
}
```

`randomBytes(16).toString('base64url')` gives exactly 22 characters.

- [ ] **Step 3: Service and controllers.** Add to `CabinDesignsService`:

```ts
  async share(userId: string, id: string) {
    const design = await this.getMyDesign(userId, id);
    if (design.shareToken) return { token: design.shareToken };
    const token = newShareToken();
    await this.prisma.cabinDesign.update({ where: { id }, data: { shareToken: token, sharedAt: new Date() } });
    return { token };
  }

  async unshare(userId: string, id: string) {
    await this.getMyDesign(userId, id);
    await this.prisma.cabinDesign.update({ where: { id }, data: { shareToken: null, sharedAt: null } });
    return { message: 'Share link revoked' };
  }

  async getShared(token: string) {
    const design = await this.prisma.cabinDesign.findUnique({ where: { shareToken: token }, include: { selections: true } });
    if (!design) throw new NotFoundException('This shared design does not exist or was unshared');
    return toSharedDesignView(design);
  }
```

Share is allowed for any status: submitted designs can still be shared. In `cabin-client.controller.ts`, add `@Post('designs/:id/share')` and `@Delete('designs/:id/share')`. In `cabin-public.controller.ts`, add `@Public() @Get('shared/:token')`, validating with `@Param('token') token: string` and rejecting tokens that don't match `/^[A-Za-z0-9_-]{22}$/` with a 404. The public controller needs `CabinDesignsService` injected; check the module provides it (`cabin.module.ts`).

- [ ] **Step 4: e2e** additions:

```ts
  it('shares, fetches publicly without owner/price, and revokes', async () => {
    const created = await request(app.getHttpServer()).post(`${P}/cabin/designs`).set(auth(customer)).send({ ...validQuoteBody(mfg), name: 'Share me' }).expect(201);
    const s1 = await request(app.getHttpServer()).post(`${P}/cabin/designs/${created.body.id}/share`).set(auth(customer)).expect(201);
    const s2 = await request(app.getHttpServer()).post(`${P}/cabin/designs/${created.body.id}/share`).set(auth(customer)).expect(201);
    expect(s2.body.token).toBe(s1.body.token);
    const pub = await request(app.getHttpServer()).get(`${P}/cabin/shared/${s1.body.token}`).expect(200);
    expect(pub.body.name).toBe('Share me');
    for (const k of ['userId', 'user', 'estimatedPrice', 'manufacturerId', 'shareToken', 'id']) expect(pub.body).not.toHaveProperty(k);
    await request(app.getHttpServer()).delete(`${P}/cabin/designs/${created.body.id}/share`).set(auth(customer)).expect(200);
    await request(app.getHttpServer()).get(`${P}/cabin/shared/${s1.body.token}`).expect(404);
  });
  it("another customer cannot share someone else's design", async () => { /* create with customer, POST share with other actor → 404 */ });
  it('404s on a malformed token', async () => {
    await request(app.getHttpServer()).get(`${P}/cabin/shared/not-a-token`).expect(404);
  });
```

- [ ] **Step 5: Run** unit and e2e, then commit `feat(cabin): shareable read-only design links`.

---

### Task 4: Seeds — appearance specs, render slots, new options, reference designs

**Files:**
- Create: `backend/prisma/seed-cabin-studio.ts`
- Modify: `backend/package.json` (script `prisma:seed:cabin-studio`)
- Create: `backend/test/seed-cabin-studio.spec.ts`, only if seed tests in `backend/test/` follow a pattern that runs them against the test DB. Read one existing seed spec first and mirror it. Otherwise, verify by running the seeder twice against the test DB and checking counts.

**Interfaces:**
- Consumes: the existing seeds `seed-cabin-catalog-content.ts` and `seed-cabin-standard-catalog.ts`. Read both fully to learn the group and option codes and how manufacturer price books are seeded.
- Produces: an exported `seedCabinStudio(prisma)` function plus a CLI main, idempotent (upsert by code).

- [ ] **Step 1: Read** `backend/prisma/seed-cabin-catalog-content.ts` and `seed-cabin-standard-catalog.ts` completely. List the actual group codes and option codes. The spec's list is WALL_MATERIAL, CEILING_DESIGN, FLOOR_MARBLE, DOOR_STYLE, CONTROL_PANEL, HANDRAIL, MIRROR, LIGHTING.

- [ ] **Step 2: Write the seeder.** Structure:

```ts
const SLOT_BY_GROUP: Record<string, CabinRenderSlot> = {
  WALL_MATERIAL: 'WALL', CEILING_DESIGN: 'CEILING', FLOOR_MARBLE: 'FLOOR', DOOR_STYLE: 'DOOR',
  CONTROL_PANEL: 'COP', HANDRAIL: 'HANDRAIL', MIRROR: 'MIRROR', LIGHTING: 'LIGHTING',
};

/** specs.appearance for every standard option, keyed by option code. */
const APPEARANCE: Record<string, { colorHex: string; finish: string; metalness: number; roughness: number; textureUrl?: string; pattern?: string }> = {
  // one entry per existing option code (fill from Step 1) + the new ones below, e.g.:
  STAINLESS_304_BRUSHED: { colorHex: '#c9ced3', finish: 'METAL', metalness: 0.85, roughness: 0.34, textureUrl: '/materials/cabin/steel.webp', pattern: 'hairline' },
  WOOD_VENEER_HPL: { colorHex: '#8a5a36', finish: 'WOOD', metalness: 0, roughness: 0.6, textureUrl: '/materials/cabin/walnut.webp' },
  CARRARA_MARBLE: { colorHex: '#eceae6', finish: 'STONE', metalness: 0, roughness: 0.25, textureUrl: '/materials/cabin/marble.webp' },
  GRANITE: { colorHex: '#6f7379', finish: 'STONE', metalness: 0, roughness: 0.3, textureUrl: '/materials/cabin/granite.webp' },
};

const NEW_OPTIONS = [
  { group: 'WALL_MATERIAL', code: 'LAMINATE_WHITE_GLOSS', name: 'White gloss laminate', nameAr: 'لامينيت أبيض لامع', appearance: { colorHex: '#f3f3f1', finish: 'LAMINATE', metalness: 0, roughness: 0.18 } },
  { group: 'WALL_MATERIAL', code: 'STAINLESS_HAIRLINE_BLACK', name: 'Black hairline stainless (PVD)', nameAr: 'ستانلس أسود مخطط (PVD)', appearance: { colorHex: '#2a2c30', finish: 'METAL', metalness: 0.85, roughness: 0.32, textureUrl: '/materials/cabin/steel.webp' } },
  { group: 'WALL_MATERIAL', code: 'WOOD_OAK_LIGHT', name: 'Light oak veneer', nameAr: 'قشرة بلوط فاتح', appearance: { colorHex: '#c8a27a', finish: 'WOOD', metalness: 0, roughness: 0.6, textureUrl: '/materials/cabin/walnut.webp' } },
  { group: 'WALL_MATERIAL', code: 'PAINTED_HOSPITAL_WHITE', name: 'Antibacterial white paint', nameAr: 'دهان أبيض مضاد للبكتيريا', appearance: { colorHex: '#eef1f0', finish: 'PAINT', metalness: 0.05, roughness: 0.45 } },
  { group: 'WALL_MATERIAL', code: 'STAINLESS_CHECKER_HEAVY', name: 'Heavy-duty patterned stainless', nameAr: 'ستانلس منقوش شديد التحمل', appearance: { colorHex: '#aeb3b8', finish: 'METAL', metalness: 0.75, roughness: 0.45, textureUrl: '/materials/cabin/steel.webp', pattern: 'checker' } },
  { group: 'FLOOR_MARBLE', code: 'RUBBER_STUD_GREY', name: 'Studded rubber (grey)', nameAr: 'مطاط منقّط رمادي', appearance: { colorHex: '#55595e', finish: 'FABRIC', metalness: 0, roughness: 0.9, pattern: 'studs' } },
  { group: 'FLOOR_MARBLE', code: 'VINYL_HOSPITAL', name: 'Hospital-grade vinyl', nameAr: 'فينيل طبي', appearance: { colorHex: '#9fb5b0', finish: 'LAMINATE', metalness: 0, roughness: 0.5 } },
  { group: 'FLOOR_MARBLE', code: 'CHECKER_PLATE_ALU', name: 'Aluminium checker plate', nameAr: 'ألومنيوم مضلع', appearance: { colorHex: '#b9bcbf', finish: 'METAL', metalness: 0.7, roughness: 0.4, pattern: 'checker' } },
  { group: 'CEILING_DESIGN', code: 'FLAT_PANEL_LED', name: 'Flat LED panel', nameAr: 'لوح LED مسطح', appearance: { colorHex: '#f4f6f8', finish: 'PAINT', metalness: 0.1, roughness: 0.3 } },
];
```

Write it so `specs` is **merged**: `{ ...existing.specs, ...appearance }`. Never drop keys an admin set.

New options need prices wherever the existing seed creates `CabinManufacturerOptionPrice` rows for seeded manufacturers. For each manufacturer that prices at least one option in the same group, upsert a price equal to the median price of that manufacturer's options in the group, with `isOffered: true`, and add a comment `// indicative 2026 EGP — same basis as seed-cabin-catalog-content`. Without this, selecting a new option would 422 on quote.

Reference designs: upsert about 14 `CabinModel` rows by `code`. Each gets `elevatorType`, `styleCode`, `isFeatured`, `ratedLoadKg`, dimensions from the type's presets, `defaultDoorPlacements` (door centred on FRONT, `opening` = the type default, and `heightMm` = the type default door height), `personCount = floor(load/75)` and `capacityKg = load`. `modelOptions` hold one option per required group, chosen to express the style:

| code | type | style | featured | size preset | walls / floor / ceiling / door / COP / extras |
|---|---|---|---|---|---|
| PAX_MODERN_GRAPHITE | PASSENGER | MODERN | ✓ | P630 | STAINLESS_HAIRLINE_BLACK / GRANITE / LED frame / stainless / … / mirror |
| PAX_CLASSIC_WALNUT | PASSENGER | CLASSIC | ✓ | P800 | WOOD_VENEER_HPL / Botticino-or-Carrara / … / handrail |
| PAX_LUXURY_GOLD | PASSENGER | LUXURY | ✓ | P1000 | gold/mirror option / Carrara / … / mirror + handrail |
| PAX_MINIMAL_WHITE | PASSENGER | MINIMAL | | P630 | LAMINATE_WHITE_GLOSS / … |
| PAX_NATURE_OAK | PASSENGER | NATURE | | P800 | WOOD_OAK_LIGHT / … |
| BED_CARE_STANDARD | BED | HEALTHCARE | ✓ | B1275 | PAINTED_HOSPITAL_WHITE / VINYL_HOSPITAL / FLAT_PANEL_LED / … / handrail |
| BED_CARE_ICU | BED | HEALTHCARE | | B2000 | brushed stainless / VINYL_HOSPITAL / … |
| FRT_INDUSTRIAL_PALLET | FREIGHT | INDUSTRIAL | ✓ | F2000 | STAINLESS_CHECKER_HEAVY / CHECKER_PLATE_ALU / … |
| FRT_INDUSTRIAL_HEAVY | FREIGHT | INDUSTRIAL | | F3000 | same, VERTICAL_BIPARTING door |
| HOME_MODERN | HOME | MODERN | ✓ | H320 | STAINLESS_HAIRLINE_BLACK / … |
| HOME_LUXURY | HOME | LUXURY | | H400 | gold / marble |
| HOME_MINIMAL | HOME | MINIMAL | | H250 | LAMINATE_WHITE_GLOSS / … |

Existing models `ECONOMY_PAINTED`, `CLASSIC_STAINLESS` and `LUXURY_GOLD_MIRROR` are updated in place. Set `elevatorType: 'PASSENGER'` and styles MINIMAL, MODERN and LUXURY respectively; change their dimensions only if they fall outside the PASSENGER limits. Use real option codes from Step 1 for every "…". If a group lacks a fitting option, use its first option; never invent codes that aren't seeded.

- [ ] **Step 3: Script.** Add `"prisma:seed:cabin-studio": "npx ts-node prisma/seed-cabin-studio.ts"`. The CLI main should also be runnable compiled (`node dist/prisma/seed-cabin-studio.js`); check that `tsconfig.build.json` includes `prisma/*.ts` the way the other seeders are shipped.

- [ ] **Step 4: Verify** against the test DB:

```bash
cd backend
DATABASE_URL=$E2E_DATABASE_URL npx ts-node prisma/seed-cabin-standard-catalog.ts
DATABASE_URL=$E2E_DATABASE_URL npx ts-node prisma/seed-cabin-studio.ts
DATABASE_URL=$E2E_DATABASE_URL npx ts-node prisma/seed-cabin-studio.ts
```

Use the same seeding order the existing seeders need. The second studio run must report 0 new rows. Then query: every active group has `renderSlot != NONE`; every option has `specs.colorHex`; there are 15 or more models with `elevatorType` set. Finally, POST a quote for each featured model's selection against the seeded market. It must not 422 because of missing prices. A short `ts-node -e` script is fine for this check.

- [ ] **Step 5: Commit** `feat(cabin): studio seed — appearance, render slots, reference designs`.

---

### Task 5: Frontend types, API client, engineering checks

**Files:**
- Modify: `frontend-client/lib/cabin/types.ts`, `frontend-client/lib/cabin/geometry.ts` (DoorPlacement gains `opening?`), `frontend-client/lib/api/client.ts`
- Create: `frontend-client/lib/cabin/engineering.ts`, `frontend-client/lib/cabin/engineering.test.ts`

**Interfaces:**
- Produces types:

```ts
export type ElevatorType = 'PASSENGER' | 'BED' | 'FREIGHT' | 'HOME';
export type DoorOpening = 'CENTER' | 'SIDE_2' | 'SIDE_3' | 'VERTICAL_BIPARTING' | 'SWING';
export type CabinRenderSlot = 'WALL' | 'CEILING' | 'FLOOR' | 'DOOR' | 'COP' | 'HANDRAIL' | 'MIRROR' | 'LIGHTING' | 'NONE';
export interface ElevatorTypeProfile { /* identical shape to backend Task 1 */ }
export interface CabinStyle { code: string; name: string; nameAr: string; accent: string }
export interface SharedCabinDesign { name: string | null; elevatorType: ElevatorType; ratedLoadKg: number | null; widthMm: number; depthMm: number; heightMm: number; doorPlacements: Array<Omit<DoorPlacement,'id'>>; copPlacement: CopPlacement | null; modelId: string | null; optionIds: string[]; updatedAt: string }
```

  - `CabinOptionGroup.renderSlot?: CabinRenderSlot`.
  - `CabinModel` gains `elevatorType?`, `styleCode?`, `isFeatured?`, `ratedLoadKg?`.
  - `CabinDesignInput` gains `elevatorType?`, `ratedLoadKg?`, `name?`.
  - `CabinDesign` gains `name?`, `elevatorType?`, `ratedLoadKg?`, `shareToken?`, `updatedAt?`.
  - `DoorPlacement` gains `opening?: DoorOpening`.
- API: `getElevatorTypes(): Promise<ElevatorTypeProfile[]>`, `getCabinStyles(): Promise<CabinStyle[]>`, `getCabinModels(filter?: {type?: string; style?: string})`, `shareCabinDesign(id): Promise<{token: string}>`, `unshareCabinDesign(id)`, `getSharedCabinDesign(token): Promise<SharedCabinDesign>`, `deleteCabinDesign(id)` (add it if missing).
- Engineering:

```ts
export type CheckLevel = 'ok' | 'warning' | 'error';
export interface EngineeringCheck { level: CheckLevel; code: string; message: { ar: string; en: string } }
export interface EngineeringSummary {
  areaM2: number; maxAreaForLoadM2: number; persons: number; recommendedLoadKg: number;
  checks: EngineeringCheck[]; worst: CheckLevel;
}
export function maxAreaForLoad(loadKg: number): number;
export function minAreaForPersons(persons: number): number;
export function personsForLoad(loadKg: number): number;
export function recommendedLoadForArea(areaM2: number): number;
export function evaluateDesign(input: { elevatorType: ElevatorType; widthMm: number; depthMm: number; heightMm: number; ratedLoadKg: number | null; doors: Array<{ widthMm: number; heightMm?: number }>; profile?: ElevatorTypeProfile | null }): EngineeringSummary;
```

- [ ] **Step 1: Failing test** `engineering.test.ts` (vitest, same style as `geometry.test.ts`):

```ts
import { describe, expect, it } from 'vitest';
import { maxAreaForLoad, minAreaForPersons, personsForLoad, recommendedLoadForArea, evaluateDesign } from './engineering';

describe('EN 81-20 tables', () => {
  it('returns exact Table 6 rows', () => {
    expect(maxAreaForLoad(630)).toBe(1.66);
    expect(maxAreaForLoad(1000)).toBe(2.4);
    expect(maxAreaForLoad(2500)).toBe(5.0);
  });
  it('interpolates between rows and extends beyond 2500 kg by 0.16 m²/100 kg', () => {
    expect(maxAreaForLoad(3000)).toBeCloseTo(5.8, 5);
    const mid = maxAreaForLoad(700);
    expect(mid).toBeGreaterThan(1.75);
    expect(mid).toBeLessThan(1.9);
  });
  it('Table 7 persons and min area', () => {
    expect(personsForLoad(630)).toBe(8);
    expect(minAreaForPersons(8)).toBe(1.45);
    expect(minAreaForPersons(22)).toBeCloseTo(3.13 + 2 * 0.115, 5);
  });
  it('recommends the smallest load whose max area covers the car', () => {
    expect(recommendedLoadForArea(1.54)).toBe(630);
    expect(recommendedLoadForArea(0)).toBe(100);
  });
});

describe('evaluateDesign', () => {
  const base = { elevatorType: 'PASSENGER' as const, widthMm: 1100, depthMm: 1400, heightMm: 2300, ratedLoadKg: 630, doors: [{ widthMm: 800, heightMm: 2100 }] };
  it('is ok for a standard 630 kg car', () => {
    const s = evaluateDesign(base);
    expect(s.worst).toBe('ok');
    expect(s.areaM2).toBeCloseTo(1.54, 2);
    expect(s.persons).toBe(8);
  });
  it('errors when the car is too big for its rated load', () => {
    expect(evaluateDesign({ ...base, widthMm: 2000, depthMm: 1400 }).checks.find((c) => c.code === 'AREA_OVER_LOAD')?.level).toBe('error');
  });
  it('only warns for freight over Table 6', () => {
    expect(evaluateDesign({ ...base, elevatorType: 'FREIGHT', widthMm: 2000, depthMm: 3000, ratedLoadKg: 1000 }).checks.find((c) => c.code === 'AREA_OVER_LOAD')?.level).toBe('warning');
  });
  it('uses the recommended load when none is given', () => {
    expect(evaluateDesign({ ...base, ratedLoadKg: null }).persons).toBe(8);
  });
  it('errors on a door too tall for the cabin and warns on a short bed-lift car', () => {
    expect(evaluateDesign({ ...base, doors: [{ widthMm: 800, heightMm: 2250 }] }).worst).toBe('error');
    expect(evaluateDesign({ ...base, elevatorType: 'BED', widthMm: 1200, depthMm: 2000, ratedLoadKg: 1275 }).checks.some((c) => c.code === 'BED_DEPTH')).toBe(true);
  });
  it('never returns NaN for zero input', () => {
    const s = evaluateDesign({ ...base, widthMm: 0, depthMm: 0 });
    expect(Number.isNaN(s.areaM2)).toBe(false);
  });
});
```

Run: `cd frontend-client && npx vitest run lib/cabin/engineering.test.ts`. Expected: FAIL.

- [ ] **Step 2: Implement** `engineering.ts`:

```ts
import type { ElevatorType, ElevatorTypeProfile } from './types';

/** EN 81-20 Table 6 — rated load (kg) → maximum available car area (m²). */
const TABLE_6: Array<[number, number]> = [
  [100, 0.37], [180, 0.58], [225, 0.7], [300, 0.9], [375, 1.1], [400, 1.17], [450, 1.3], [525, 1.45],
  [600, 1.6], [630, 1.66], [675, 1.75], [750, 1.9], [800, 2.0], [825, 2.05], [900, 2.2], [975, 2.35],
  [1000, 2.4], [1050, 2.5], [1125, 2.65], [1200, 2.8], [1250, 2.9], [1275, 2.95], [1350, 3.1],
  [1425, 3.25], [1500, 3.4], [1600, 3.56], [1800, 3.88], [2000, 4.2], [2500, 5.0],
];
/** EN 81-20 Table 7 — persons → minimum available car area (m²). */
const TABLE_7 = [0.28, 0.49, 0.6, 0.79, 0.98, 1.17, 1.31, 1.45, 1.59, 1.73, 1.87, 2.01, 2.15, 2.29, 2.43, 2.57, 2.71, 2.85, 2.99, 3.13];

const round2 = (v: number) => Math.round(v * 100) / 100;

export function maxAreaForLoad(loadKg: number): number {
  if (!Number.isFinite(loadKg) || loadKg <= TABLE_6[0][0]) return TABLE_6[0][1];
  const last = TABLE_6[TABLE_6.length - 1];
  if (loadKg >= last[0]) return round2(last[1] + ((loadKg - last[0]) / 100) * 0.16);
  for (let i = 1; i < TABLE_6.length; i++) {
    const [l1, a1] = TABLE_6[i];
    if (loadKg <= l1) {
      const [l0, a0] = TABLE_6[i - 1];
      return round2(a0 + ((loadKg - l0) / (l1 - l0)) * (a1 - a0));
    }
  }
  return last[1];
}

export function personsForLoad(loadKg: number): number {
  return Math.max(0, Math.floor((Number.isFinite(loadKg) ? loadKg : 0) / 75));
}

export function minAreaForPersons(persons: number): number {
  if (persons <= 0) return 0;
  if (persons <= 20) return TABLE_7[persons - 1];
  return round2(TABLE_7[19] + (persons - 20) * 0.115);
}

export function recommendedLoadForArea(areaM2: number): number {
  for (const [load, area] of TABLE_6) if (area >= areaM2) return load;
  const [lastLoad, lastArea] = TABLE_6[TABLE_6.length - 1];
  return lastLoad + Math.ceil((areaM2 - lastArea) / 0.16) * 100;
}

// Then the check types from the Interfaces block, and evaluateDesign.
```

`evaluateDesign` must:
- compute `areaM2 = round2(max(0,w)*max(0,d)/1e6)`
- set `load = ratedLoadKg ?? recommendedLoadForArea(area)`
- compute `maxArea = maxAreaForLoad(load)` and `persons = personsForLoad(load)`

Push these checks (bilingual messages, concise, with numbers):
- `AREA_OVER_LOAD`: `area > maxArea + 0.005`. Level `warning` for FREIGHT, `error` otherwise.
- `AREA_UNDER_PERSONS`: `persons > 0 && area < minAreaForPersons(persons) - 0.005`. Warning ("the car is small for N persons; consider a lower load").
- `DOOR_HEIGHT`: any door with `heightMm > heightMm - 100`. Error.
- `DOOR_WIDTH`: when the profile is given, any door width outside the profile's door limits. Error.
- `BED_DEPTH`: BED and `depthMm < 2100`. Warning ("a standard stretcher needs 2100 mm depth").
- `HOME_AREA`: HOME and (`area > 1.6` or `load > 400`). Warning.
- When the checks list is empty, add one `OK` check: `{level:'ok', code:'OK', message:{ar:'التصميم مطابق للإرشادات', en:'Design meets the guidelines'}}`.

`worst` is the most severe level, in the order error > warning > ok.

- [ ] **Step 3: Run** the tests. PASS.
- [ ] **Step 4: Types and API client.** Make the type edits above. In `client.ts`, add these methods next to the cabin section:

```ts
  async getElevatorTypes(): Promise<ElevatorTypeProfile[]> { return (await this.client.get('/cabin/elevator-types')).data; }
  async getCabinStyles(): Promise<CabinStyle[]> { return (await this.client.get('/cabin/styles')).data; }
  async getCabinModels(filter: { type?: string; style?: string } = {}): Promise<CabinModel[]> { return (await this.client.get('/cabin/models', { params: filter })).data; }
  async shareCabinDesign(id: string): Promise<{ token: string }> { return (await this.client.post(`/cabin/designs/${id}/share`)).data; }
  async unshareCabinDesign(id: string): Promise<void> { await this.client.delete(`/cabin/designs/${id}/share`); }
  async getSharedCabinDesign(token: string): Promise<SharedCabinDesign> { return (await this.client.get(`/cabin/shared/${token}`)).data; }
```

`getCabinModels` replaces the old signature; the existing calls still work because the parameter defaults to `{}`.
- [ ] **Step 5: Verify** with `npx tsc --noEmit` in frontend-client (clean) and `npx vitest run lib/cabin` (pass). Commit `feat(studio): elevator types in the client and EN 81-20 engineering checks`.

---

### Task 6: Appearance, render slots, styles metadata, studio text

**Files:**
- Create: `frontend-client/lib/cabin/appearance.ts` + `appearance.test.ts`, `frontend-client/lib/cabin/slots.ts`, `frontend-client/lib/cabin/styles.ts`, `frontend-client/lib/cabin/studio-i18n.ts`
- Modify: `frontend-client/lib/cabin/materials.ts` (delegate), `frontend-client/lib/cabin/swatch.ts` (delegate)

**Interfaces:**
- `appearanceOf(option?: CabinOption | null): { color: string; metalness: number; roughness: number; texture?: string; finish: string; pattern?: string }`. It reads `option.specs.{colorHex,finish,metalness,roughness,textureUrl,pattern}` first and falls back to the current `materialAppearance` regex logic, which moves into `appearance.ts` as `legacyAppearance`.
- `materialAppearance(option)` stays exported from `materials.ts` as `return appearanceOf(option)`, so there are no call-site changes.
- `swatchColor(opt)` returns `appearanceOf` colour when the option has specs, otherwise the old keyword logic.
- `slots.ts`:

```ts
const LEGACY_CODE: Record<Exclude<CabinRenderSlot,'NONE'>, string> = { WALL: 'WALL_MATERIAL', CEILING: 'CEILING_DESIGN', FLOOR: 'FLOOR_MARBLE', DOOR: 'DOOR_STYLE', COP: 'CONTROL_PANEL', HANDRAIL: 'HANDRAIL', MIRROR: 'MIRROR', LIGHTING: 'LIGHTING' };
export function groupForSlot(catalog: CabinCatalog | null, slot: Exclude<CabinRenderSlot,'NONE'>): CabinOptionGroup | undefined {
  return catalog?.groups.find((g) => g.renderSlot === slot) ?? catalog?.groups.find((g) => g.code === LEGACY_CODE[slot]);
}
export function pickBySlot(catalog, selections, slot): CabinOption | undefined { const g = groupForSlot(catalog, slot); const id = g && selections[g.id]?.[0]; return g?.options.find((o) => o.id === id); }
/** Groups that no render slot claims — shown generically under Accessories. */
export function unslottedGroups(catalog): CabinOptionGroup[];
```

  `unslottedGroups` returns groups not claimed by any slot through `groupForSlot`, and never the WALL/CEILING/FLOOR/DOOR/COP ones.
- `styles.ts`: `STYLE_META: Record<string, { ar: string; en: string; accent: string }>`, mirroring the backend list, used only as an offline fallback. `useCabinStyles()` is an SWR hook on `apiClient.getCabinStyles` with that fallback.
- `studio-i18n.ts`: `export function useStudioText(): (key: StudioKey) => string` backed by `const TEXT = { ar: {...}, en: {...} } as const satisfies ...`, with the same keys in both locales. Every studio string used in Tasks 11–16 goes here; each later task adds its keys. Seed it now with the tool names, mode names, the four type names, the view names and the top-bar actions (Save, Share, Export, Order, Undo, Redo).

- [ ] **Step 1: Failing test** `appearance.test.ts`:

```ts
it('prefers specs over name heuristics', () => {
  const a = appearanceOf({ id: '1', groupId: 'g', code: 'WOOD_X', name: 'Wood', sortOrder: 0, specs: { colorHex: '#123456', finish: 'PAINT', metalness: 0.2, roughness: 0.7 } });
  expect(a).toMatchObject({ color: '#123456', finish: 'PAINT', metalness: 0.2, roughness: 0.7 });
  expect(a.texture).toBeUndefined();
});
it('falls back to the legacy regex (wood → walnut texture)', () => {
  expect(appearanceOf({ id: '1', groupId: 'g', code: 'WOOD_VENEER_HPL', name: 'Wood', sortOrder: 0 }).texture).toBe('/materials/cabin/walnut.webp');
});
it('ignores malformed specs', () => {
  expect(appearanceOf({ id: '1', groupId: 'g', code: 'X', name: 'X', sortOrder: 0, specs: { colorHex: 'red; background:url(x)', metalness: 'a' } as any }).color).toMatch(/^#[0-9a-f]{6}$/i);
});
```

Only accept `colorHex` matching `/^#[0-9a-f]{6}$/i`. Clamp metalness and roughness to [0,1]. Accept `textureUrl` only when it starts with `/` or `https://`.
Also add a `slots` test: `pickBySlot` finds a group by `renderSlot` even when its code is unknown, and falls back to the code when there is no slot.

- [ ] **Step 2: Implement, run and commit** `feat(studio): data-driven appearance, render slots, studio text`.

---

### Task 7: Store — elevator type, load, openings, history, profiles, mode store

**Files:**
- Modify: `frontend-client/lib/store/cabinDesign.store.ts`, `frontend-client/lib/store/cabinDesign.store.test.ts`
- Create: `frontend-client/lib/store/studioUi.store.ts`

**Interfaces (added to `CabinDesignState`):**

```ts
  profiles: ElevatorTypeProfile[] | null;
  elevatorType: ElevatorType;
  ratedLoadKg: number | null;        // null = auto (recommended for area)
  designName: string;
  savedDesignId: string | null;
  past: DesignSnapshot[];
  future: DesignSnapshot[];
  loadProfiles: () => Promise<void>;
  profile: () => ElevatorTypeProfile;          // active type's profile or FALLBACK_PROFILE
  limits: () => ElevatorTypeProfile['limits'];
  setElevatorType: (type: ElevatorType) => void;
  setRatedLoad: (kg: number | null) => void;
  setDesignName: (name: string) => void;
  setSavedDesignId: (id: string | null) => void;
  setDoorOpening: (id: string, opening: DoorOpening) => void;
  setDoorHeight: (id: string, heightMm: number) => void;
  applyModel: (model: CabinModel, opts?: { finishesOnly?: boolean }) => void;
  applySizePreset: (preset: ElevatorTypeProfile['sizePresets'][number]) => void;
  loadDesign: (d: { elevatorType?: ElevatorType | null; ratedLoadKg?: number | null; name?: string | null; id?: string | null; widthMm: number; depthMm: number; heightMm: number; doorPlacements: Array<Omit<DoorPlacement,'id'>>; copPlacement?: CopPlacement | null; modelId?: string | null; optionIds: string[] }) => void;
  checkpoint: () => void;   // push current snapshot to past, clear future
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
```

`DesignSnapshot = Pick<State, 'elevatorType'|'ratedLoadKg'|'dimensions'|'doors'|'selections'|'cop'|'modelId'>`.

`FALLBACK_PROFILE` is exported: a copy of the backend PASSENGER profile, used until `/cabin/elevator-types` loads. `DIMENSION_LIMITS` stays exported as `FALLBACK_PROFILE.limits`-shaped `{minWidthMm,...}` for back-compat.

Rules:
- **History.** Every committed mutating action calls `get().checkpoint()` *before* mutating. These are: `setElevatorType`, `setRatedLoad`, `setDimensions`, `addDoorAt`, `setDoorWall`, `setDoorWidth`, `setDoorOpening`, `setDoorHeight`, `removeDoor`, `toggleOption`, `setCopWall`, `resetCop`, `applyModel`, `applySizePreset`, `startFromScratch`. Continuous drags (`moveDoor`, `moveCop`) do **not** checkpoint. Instead, the UI calls `checkpoint()` once on pointer-down (drag start); see Tasks 8, 9 and 12.
  - `checkpoint` skips the push when the snapshot deep-equals `past.at(-1)` (compare with JSON.stringify).
  - `past` holds at most 50 entries.
  - `undo` pushes the current snapshot to `future`, restores the last `past` entry, then calls `reseatCop()` and `scheduleQuote()`. `redo` is the mirror.
  - `past` and `future` are not persisted.
- **clampDimensions** takes the active limits (`get().limits()`) instead of the constant.
- **setElevatorType(type)** does the following, in order:
  1. checkpoint.
  2. Set the type and the type's default dimensions and load, but keep `ratedLoadKg` null if it was already null.
  3. Rebuild the doors. Keep the existing doors' walls and widths clamped to the new door limits. Replace any opening that isn't allowed with the type default. Set heights to the default door height, clamped. Trim to `maxDoors`, then run `fitDoors`.
  4. If no door survives, add a default FRONT door.
  5. `reseatCop()`, then `scheduleQuote()`.
- New doors (`addDoorAt`) get `opening: profile.defaults.opening` and `heightMm: min(profile.defaults.doorHeightMm, dims.heightMm - 100)`, replacing the current `0.9 * H`. The default door width is `profile.defaults.doorWidthMm`, clamped into the free span.
- `setDimensions` also clamps every door's `heightMm` to `≤ heightMm - 100`.
- **applyModel(model, {finishesOnly})**: with `finishesOnly`, only `selections` (and `modelId`) change. Otherwise it also sets `elevatorType = model.elevatorType ?? 'PASSENGER'` and `ratedLoadKg = model.ratedLoadKg ?? null`, plus the dimensions and doors. Doors come from `defaultDoorPlacements`, with `opening` and `heightMm` normalised by the profile.
- **buildInput** adds `elevatorType` and `ratedLoadKg` (when not null), and door `opening` and `heightMm`. It never adds `name`; that belongs to save payloads only (Task 14 builds those as `{...buildInput(), name}`).
- **Persist.** `partialize` adds `elevatorType`, `ratedLoadKg`, `designName` and `savedDesignId`. Add `version: 2` and `migrate: (s, v) => v < 2 ? { ...s, elevatorType: 'PASSENGER', ratedLoadKg: null, designName: '', savedDesignId: null } : s`. After `loadProfiles` resolves, re-clamp the current dimensions and doors to the loaded profile, without a checkpoint. This handles old persisted designs with 8 doors or out-of-range sizes.
- **startFromScratch** uses the active profile's defaults.

`studioUi.store.ts` is a separate persisted zustand store, key `montra-studio-ui`:

```ts
type StudioTool = 'references' | 'size' | 'doors' | 'walls' | 'ceiling' | 'floor' | 'cop' | 'accessories' | 'engineering';
type StudioView = '3d' | 'plan' | 'front' | 'side' | 'split';
interface StudioUiState {
  mode: 'simple' | 'pro'; tool: StudioTool; view: StudioView; onboarded: boolean;
  setMode(m): void; setTool(t): void; setView(v): void; setOnboarded(v: boolean): void;
}
```

Defaults: `mode: 'simple'`, `tool: 'references'`, `view: '3d'`, `onboarded: false`. Only `mode` and `onboarded` persist. Setting mode to `simple` when the view is `split` resets the view to `3d`, and when the tool is `engineering` resets the tool to `references`.

- [ ] **Step 1: Failing tests.** Add to `cabinDesign.store.test.ts`. Read the existing file first, including how it mocks `apiClient`, and follow it.

```ts
it('setElevatorType clamps size, trims doors, and replaces disallowed openings', () => {
  const s = useCabinDesignStore.getState();
  s.loadDesign({ elevatorType: 'FREIGHT', widthMm: 3000, depthMm: 5000, heightMm: 3000, doorPlacements: [
    { wall: 'FRONT', offsetMm: 100, widthMm: 2500, opening: 'VERTICAL_BIPARTING' },
    { wall: 'BACK', offsetMm: 100, widthMm: 2500, opening: 'VERTICAL_BIPARTING' }], optionIds: [] });
  useCabinDesignStore.getState().setElevatorType('HOME');
  const st = useCabinDesignStore.getState();
  expect(st.dimensions.widthMm).toBeLessThanOrEqual(1400);
  expect(st.doors.every((d) => d.widthMm <= 900 && (d.opening === 'SWING' || d.opening === 'SIDE_2'))).toBe(true);
});
it('undo restores the previous type and size; redo reapplies', () => { /* setElevatorType('BED') then undo → PASSENGER dims; redo → BED */ });
it('a drag makes one history entry', () => { /* checkpoint(); moveDoor x5; undo → original offset; canUndo false after */ });
it('rehydrates a v1 persisted state as PASSENGER', () => { /* call the persist migrate fn with a v1 blob; expect elevatorType PASSENGER */ });
it('buildInput carries type, load, door opening and height', () => { /* ... */ });
```

Fill each stub body with real calls and assertions; the comments name the exact assertions. Profiles are not loaded in unit tests, so `FALLBACK_PROFILE`-based limits apply. For HOME, the fallback does not have the HOME profile. So export `FALLBACK_PROFILES`, containing all four types copied from the backend, and use it until the API answers. The API remains the source of truth once it loads.

- [ ] **Step 2: Implement** until green. `npx vitest run lib/store` and `npx tsc --noEmit`.
- [ ] **Step 3: Make sure the existing configurator still compiles** (it is replaced in Task 11 but must build meanwhile). Commit `feat(studio): store — types, load, openings, undo/redo, ui mode store`.

---

### Task 8: 3D renderer upgrades

**Files:**
- Modify: `frontend-client/components/cabin/Cabin3DView.tsx`

**Interfaces:**
- Props become `{ addMode?; onPlaceDoor?; onSelect?: (target: { kind: 'door'; id: string } | { kind: 'surface'; slot: 'WALL'|'CEILING'|'FLOOR'|'COP' }) => void; className?: string; compact?: boolean }`, and the component is wrapped in `forwardRef<Cabin3DHandle>`.
- `export interface Cabin3DHandle { snapshot: (opts?: { width?: number; height?: number }) => string | null }` returns a PNG data URL.

- [ ] **Step 1.** Replace `pickOption(catalog, selections, code)` usage in `buildCabin` with `pickBySlot(catalog, selections, SLOT)`:
  - WALL_MATERIAL → WALL, CEILING_DESIGN → CEILING, FLOOR_MARBLE → FLOOR, DOOR_STYLE → DOOR
  - CONTROL_PANEL → COP, HANDRAIL, MIRROR, LIGHTING

  `finish()` keeps using `materialAppearance`, which now reads specs. The `lightCode`, `panelOption.code` and `handrail` regexes keep working off option codes. Delete `pickOption` if it's unused.
- [ ] **Step 2: Door openings.** In the leaves loop (around line 915), replace the `panelCount` and `centre` logic with the door's own opening, `const opening = o.door.opening ?? (doorOption?.code === 'TELESCOPIC_SIDE' ? 'SIDE_2' : 'CENTER')`:
  - `CENTER`: 2 leaves parked left and right, as today.
  - `SIDE_2` / `SIDE_3`: 2 or 3 leaves stacked on one side (`o.start + o.width + leafW/2 + i*0.012`, z-offset `leafZ - i*0.022`), with `leafW = o.width / n`.
  - `VERTICAL_BIPARTING`: 2 leaves parked above the opening, inside the header zone. One horizontal box of `[o.width, min(0.25, h - o.height - 0.02), 0.02]` just above the opening, plus a thin seam bar across the sill, so it reads as a vertical bi-parting door.
  - `SWING`: one leaf `[o.width, o.height, 0.03]` hinged at `o.start`, rotated 80° into the cabin. Put the leaf in a `THREE.Group` positioned at the hinge, with `rotation.y = ±1.4` depending on `frame.flip`. Add a small handle box.

  Keep the existing "skip if it collides with another opening" check for the sliding leaves.
- [ ] **Step 3: Heights.** The opening height is already `door.heightMm`. The `onMove` ghost (line 428) should use `profile().defaults.doorHeightMm` from the store instead of `0.9*H`.
- [ ] **Step 4: Selection.** In `onUp`, a click with no drag that hits a mesh reports the target:
  - A door mesh (`userData.doorId`) calls both `selectDoor(id)` and `onSelect({kind:'door', id})`.
  - Wall meshes have `userData.wall` and report `{kind:'surface', slot:'WALL'}`.
  - Tag the floor mesh `userData.surface='FLOOR'`, the ceiling `'CEILING'` and the COP parts `'COP'`, and report those.

  Read `onUp` and `hit` first; they already distinguish clicks from drags.
- [ ] **Step 5: Drag checkpoint.** Where a door drag starts (in `onDown`, when the pointer lands on the selected door), call `useCabinDesignStore.getState().checkpoint()` once.
- [ ] **Step 6: Snapshot.** Use `useImperativeHandle(ref, () => ({ snapshot }))`. The snapshot:
  - takes `studio.current`
  - calls `renderer.render(scene, camera)` synchronously and returns `renderer.domElement.toDataURL('image/png')` in the same call stack. The buffer is still intact then, so `preserveDrawingBuffer` isn't needed.
  - if `width`/`height` are given, temporarily `setSize` → render → capture → restore, then request a render.
  - returns null when WebGL failed.
- [ ] **Step 7: Layout.** Add a `className` prop on the host so the studio can make it fill its container (`h-full`). Keep the default height behaviour for other callers. The `compact` prop hides the in-canvas camera buttons; the studio renders its own.
- [ ] **Step 8: Verify** with `npx tsc --noEmit`. Then do a manual smoke test: `npm run dev` (port 3004), load `/design-cabin/configure` (old route, still present), and check that doors render with each opening. The tester can set an opening temporarily through the store in devtools: `useCabinDesignStore.getState().setDoorOpening(id,'SWING')`. Commit `feat(studio): 3D renderer — render slots, door opening types, selection, snapshot`.

---

### Task 9: 2D drawings engine (pure) + SVG renderer + plan symbols

**Files:**
- Create: `frontend-client/lib/cabin/drawings.ts`, `frontend-client/lib/cabin/drawings.test.ts`, `frontend-client/components/cabin/CabinDrawing.tsx`
- Modify: `frontend-client/components/cabin/CabinPlanView.tsx` (opening symbols)

**Interfaces:**

```ts
export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; layer: Layer; dash?: boolean }
  | { t: 'rect'; x: number; y: number; w: number; h: number; layer: Layer; fill?: string }
  | { t: 'arc'; cx: number; cy: number; r: number; a0: number; a1: number; layer: Layer } // degrees, CCW, y-up
  | { t: 'text'; x: number; y: number; text: string; size: number; layer: Layer; anchor?: 'start' | 'middle' | 'end'; rotate?: number };
export type Layer = 'CABIN' | 'DOORS' | 'COP' | 'DIMS' | 'TEXT';
export interface Sheet { title: string; width: number; height: number; prims: Prim[] } // mm, y-up (CAD convention); origin bottom-left of the drawing extents
export interface DrawingInput { dimensions: Dimensions; doors: DoorPlacement[]; cop: CopPlacement | null; copWidthMm: number }
export function planSheet(i: DrawingInput): Sheet;   // top view: walls (with thickness 40mm drawn as double line), door openings as gaps + leaf symbols per opening type (SWING arc), COP mark, dims: overall W, D, each door width + offset on its wall
export function elevationSheet(i: DrawingInput, wall: 'FRONT' | 'LEFT'): Sheet; // front/side: cabin outline W×H (or D×H), door openings with leaf seams per type, COP rectangle (width copWidthMm, 1100→1400 mm height band), dims: overall width/height, door width/height
export function combinedSheet(i: DrawingInput, titleBlock: { name: string; type: string; date: string }): Sheet; // plan + front + side laid out left→right with 600mm gaps, plus a title block text row underneath
export function dimLine(x1, y1, x2, y2, offset: number, label: string, layer?: Layer): Prim[]; // extension lines, dim line, 45° ticks at ends, centred label
```

Wall "start corner" conventions **must** match `geometry.ts`. In the plan (y-up), FRONT is the bottom edge and runs left→right, BACK is the top edge and runs left→right, LEFT is the left edge and runs top→bottom, RIGHT is the right edge and runs top→bottom. The plan component shows a flipped y. Read the `geometry.ts` header comment and write a test for each wall.

- [ ] **Step 1: Failing tests** `drawings.test.ts`:

```ts
const input = { dimensions: { widthMm: 1100, depthMm: 1400, heightMm: 2300 }, doors: [{ id: 'd', wall: 'FRONT', offsetMm: 150, widthMm: 800, heightMm: 2100, opening: 'CENTER' }], cop: { wall: 'FRONT', offsetMm: 980 }, copWidthMm: 80 } as const;
it('plan labels overall width and depth', () => {
  const texts = planSheet(input as any).prims.filter((p) => p.t === 'text').map((p: any) => p.text);
  expect(texts).toEqual(expect.arrayContaining(['1100', '1400', '800']));
});
it('a FRONT door opening is a gap in the bottom wall at the right x', () => {
  const doorPrims = planSheet(input as any).prims.filter((p) => p.layer === 'DOORS');
  const xs = doorPrims.flatMap((p: any) => (p.t === 'line' ? [p.x1, p.x2] : []));
  expect(Math.min(...xs)).toBeGreaterThanOrEqual(150 - 1);
  expect(Math.max(...xs)).toBeLessThanOrEqual(950 + 1);
});
it('LEFT wall offsets run from the top corner downward', () => { /* door on LEFT offset 100 width 800 → DOORS y-range ⊂ [1400-900, 1400-100] */ });
it('SWING draws an arc; CENTER does not', () => { /* compare counts of t==='arc' on DOORS layer */ });
it('front elevation labels door height', () => { expect(elevationSheet(input as any, 'FRONT').prims.some((p: any) => p.t === 'text' && p.text === '2100')).toBe(true); });
it('combined sheet contains all three drawings side by side and the title', () => { /* width > 1100+1400+1100; texts include name */ });
```

Replace every commented stub body with real assertions before running.

- [ ] **Step 2: Implement** `drawings.ts`. Keep it pure and well-commented. Door leaf symbols in the plan:
  - CENTER: two short lines from each jamb meeting at the centre, offset 30 mm inside.
  - SIDE_2 / SIDE_3: n parallel lines stacked on one side.
  - VERTICAL_BIPARTING: a dashed line across the opening.
  - SWING: a leaf line from the hinge, plus a 90° arc of radius = width.
- [ ] **Step 3: `CabinDrawing.tsx`** — `({ sheet, className, highlightDoorId? }) => <svg viewBox>`. It renders prims with a y-flip (`transform="scale(1,-1)"` on a group, while text is counter-flipped per element). Layer colours use CSS classes (`stroke-foreground`, `text-primary` for DOORS, `text-muted-foreground` for DIMS), so it follows light/dark in the UI, while the export (Task 10) uses fixed black strokes. Line widths are in screen px via `vector-effect="non-scaling-stroke"`. Text size is in mm, scaled.
- [ ] **Step 4: `CabinPlanView.tsx`**: in the interactive plan, draw the same opening symbol per door by reusing a small `doorSymbol(door, …)` helper exported from `drawings.ts`, converted into its px space. Keep all existing drag behaviour. Add `checkpoint()` on drag start, where its pointer-down handler begins a door or COP drag.
- [ ] **Step 5: Verify and commit** `feat(studio): CAD drawings engine with dimension lines`.

---

### Task 10: Export library — DXF, SVG, PNG download helpers

**Files:**
- Create: `frontend-client/lib/cabin/export/dxf.ts`, `dxf.test.ts`, `frontend-client/lib/cabin/export/svg.ts`, `frontend-client/lib/cabin/export/download.ts`

**Interfaces:**
- `toDxf(sheet: Sheet): string` produces AutoCAD R12 ASCII: a HEADER section (`$ACADVER AC1009`, `$INSUNITS 4`=mm), a TABLES section with a LAYER table defining the five layers (colours: CABIN 7, DOORS 5, COP 3, DIMS 8, TEXT 7), then ENTITIES and EOF. Mappings: line → LINE; rect → 4 LINEs; arc → ARC (angles in degrees, CCW); text → TEXT (height = size, rotation, horizontal-justify code 72 = 0/1/2 with an alignment point 11/21 for middle/end). Dashed lines use linetype `DASHED`, defined in an LTYPE table.
- `toSvgString(sheet: Sheet, opts?: { stroke?: string }): string` is a standalone SVG with a white background and black strokes, used for SVG download and for the print page.
- `downloadText(filename: string, text: string, mime: string)` and `downloadDataUrl(filename: string, dataUrl: string)` go through `Blob` / `URL.createObjectURL` and an `<a download>`, revoking the object URL afterwards.
- `exportFilename(name: string, ext: string)`: `montra-cabin-<slug(name)||'design'>-<yyyymmdd>.<ext>`. Arabic names become `design`, since the slug is ASCII only.

- [ ] **Step 1: Failing test** `dxf.test.ts`:

```ts
it('writes a well-formed R12 file', () => {
  const dxf = toDxf({ title: 't', width: 100, height: 100, prims: [
    { t: 'line', x1: 0, y1: 0, x2: 100, y2: 0, layer: 'CABIN' },
    { t: 'rect', x: 0, y: 0, w: 10, h: 10, layer: 'COP' },
    { t: 'arc', cx: 0, cy: 0, r: 5, a0: 0, a1: 90, layer: 'DOORS' },
    { t: 'text', x: 1, y: 1, text: '1100', size: 50, layer: 'DIMS', anchor: 'middle' },
  ] });
  const lines = dxf.split('\n');
  expect(lines.length % 2).toBe(0); // group code / value pairs
  expect(dxf).toContain('AC1009');
  expect((dxf.match(/\n\s*0\nLINE\n/g) ?? []).length).toBe(5);
  expect(dxf).toContain('\nARC\n');
  expect(dxf).toContain('\n1100\n');
  expect(dxf.trimEnd().endsWith('EOF')).toBe(true);
  for (const layer of ['CABIN', 'DOORS', 'COP', 'DIMS', 'TEXT']) expect(dxf).toContain(`\n${layer}\n`);
});
it('strips non-ASCII from TEXT (R12 is ASCII)', () => { /* text 'باب 800' → contains '800', no Arabic chars */ });
it('svg export is standalone', () => { expect(toSvgString(planSheet(input))).toMatch(/^<svg[^>]+xmlns="http:\/\/www.w3.org\/2000\/svg"/); });
```

Replace the commented stub body before running.
- [ ] **Step 2: Implement, run and commit** `feat(studio): DXF (R12), SVG and download helpers`.

---

### Task 11: Studio shell and route

**Files:**
- Create: `frontend-client/app/studio/page.tsx`, a server component that exports `metadata` and renders `<StudioClient />`
- Create: `frontend-client/app/studio/StudioClient.tsx`, `frontend-client/components/studio/{StudioShell,StudioTopBar,ToolRail,StudioCanvas,Inspector,StatusBar}.tsx`
- Create: `frontend-client/components/layout/SiteChrome.tsx`
- Modify: `frontend-client/app/layout.tsx` (wrap `<Header/>` and `<Footer/>` in `SiteChrome`)

**Interfaces:**
- `SiteChrome({ children })` is a client component. It returns `null` when `usePathname()` is `/studio`, `/studio/print` or starts with `/studio/shared/`; otherwise it returns children. The `WhatsAppButton` is hidden the same way if it's mounted in the layout (check).
- `StudioShell({ readOnly?: boolean })` composes everything. It loads the catalog, models and profiles on mount (`loadCatalog`, `loadModels`, `loadProfiles`), registers keyboard shortcuts, and lays out the regions.
- `StudioCanvas` renders the active view:
  - `3d`: `Cabin3DView` with `className="h-full"`, `compact`, and a ref forwarded from the shell.
  - `plan`: the existing `CabinPlanView` (interactive).
  - `front` / `side`: `CabinDrawing` of `elevationSheet`.
  - `split`: 3D on the left and the plan on the right; Pro only.

  It also renders the view tabs and the camera buttons (Outside, Inside, X-ray, Explode, Reset). The camera buttons need handles. Move the existing in-canvas toolbar state of `Cabin3DView` into props, or keep the internal buttons and let `compact` hide only the labels. **Choose the second**: keep the internal toolbar but restyle it as a floating pill at the canvas bottom-centre. Rename the accessible names only if the Playwright spec in Task 18 is updated accordingly.
- `Inspector` switches on `studioUi.tool`, with panels from Task 12. Until Task 12 lands, the panels are stubs showing the tool title.
- `StatusBar` is Pro only. It shows `W × D × H mm · area m² · load kg · N persons · doors · worst-check badge`, using `evaluateDesign` via `useEngineering()`. Define that hook in `components/studio/useEngineering.ts`: it memoises `evaluateDesign` over the store state and active profile.
- `StudioTopBar` contains:
  - the Montra logo mark + "Studio" (links to `/`)
  - the elevator type `Select` (4 types, with icons; see `lucide-react`: `Users`, `BedDouble`, `Package`, `Home`)
  - a Simple/Pro segmented control (`role="radiogroup"`, names "Simple" / "Pro", or Arabic "بسيط" / "احترافي")
  - undo and redo icon buttons (`aria-label` "Undo" / "Redo", disabled when not possible)
  - the design name as an inline editable field (Pro; in Simple it's shown as text)
  - Save, Share and Export buttons (Task 14–16 wire them; for now `onClick` is a no-op prop)
  - the price pill: the quote total with `formatCurrency`, a spinner while loading, or a warning icon with a tooltip on `quoteError`
  - an "Order" `Button variant="electric"`. When the engineering `worst === 'error'` it is disabled, with a tooltip giving the reason. When enabled, it routes to `/design-cabin/review`.

  On mobile (<1024), everything except type, mode, price and a `DropdownMenu` "⋯" (undo, redo, save, share, export) collapses.
- Keyboard: Ctrl/⌘+Z undo, Ctrl/⌘+Shift+Z and Ctrl+Y redo. Ignored while focus is in an input or textarea.

Layout (Tailwind):
- Root: `fixed inset-0 flex flex-col bg-background`. The top bar is 56px, `border-b border-border bg-card`.
- Body: `grid flex-1 min-h-0 grid-cols-[64px_minmax(0,1fr)_360px]`. The rail is `border-e`. The canvas is `bg-surface relative`. The inspector is `border-s bg-card overflow-y-auto`.
- The status bar is 32px, `border-t`, text-xs, `font-mono` for the numbers, and `dir="ltr"` on the numbers.
- Below `lg`: `flex flex-col overflow-y-auto`, with the canvas `h-[55vh]`. The rail becomes a horizontal scroll strip (`flex overflow-x-auto`) with icon + label chips, and the inspector follows.
- The rail items are icon buttons with a tooltip label (desktop) or a label under the icon (mobile). They carry `aria-pressed` and `aria-label` = the tool name. The Engineering tool shows only in Pro.

`app/studio/page.tsx`:

```tsx
import type { Metadata } from 'next';
import StudioClient from './StudioClient';
export const metadata: Metadata = {
  title: 'Montra Cabin Studio — صمّم كابينة المصعد',
  description: 'Design passenger, hospital, freight and home elevator cabins in 3D. Export CAD drawings and spec sheets, then order from Montra.',
  alternates: { canonical: '/studio' },
};
export default function Page() { return <StudioClient />; }
```

`StudioClient` reads `?mode=pro` once via `useSearchParams` (wrap in `<Suspense>`, as Next 16 requires; check the docs) and calls `setMode('pro')`. It then renders `<StudioShell />`.

- [ ] **Step 1:** Build the shell, top bar, rail, canvas, status bar and stub inspector. Use `useStudioText` for every string and add the keys.
- [ ] **Step 2:** Add `SiteChrome` and wrap the root layout.
- [ ] **Step 3: Verify.** Run `npx tsc --noEmit`. Start `npm run dev` with the backend running (see the memory note "Local dev setup": `cd backend && npm run start:dev`, MySQL in Docker). Open `http://localhost:3004/studio`, and in a browser (Playwright MCP or a screenshot via `e2e` tooling) check:
  - desktop 1440×900 and mobile 390×844
  - light and dark
  - `ar` and `en`

  There should be no header or footer, and the canvas should fill the space.
- [ ] **Step 4: Commit** `feat(studio): workspace shell, top bar, tool rail, canvas views, status bar`.

---

### Task 12: Inspector panels (Simple and Pro)

**Files:**
- Create: `frontend-client/components/studio/panels/{ReferencesPanel,SizePanel,DoorsPanel,FinishPanel,CopPanel,AccessoriesPanel,EngineeringPanel}.tsx`, `frontend-client/components/studio/panels/OptionSwatchGrid.tsx`, `frontend-client/components/studio/useEngineering.ts` (if not already added in Task 11)
- Modify: `frontend-client/components/studio/Inspector.tsx`

Each panel reads `mode` from `studioUi` and renders the Simple or Pro variant. Every mutating control goes through store actions, which checkpoint. Every string goes through `useStudioText`.

- **OptionSwatchGrid** `({ group, variant: 'large' | 'compact' })` is a `role="radiogroup"` (SINGLE) or a group of checkboxes (MULTI). Each option is a button with `role="radio"`, `aria-checked` and accessible name = the localized option name. For compatibility with the Playwright spec, the accessible name must be exactly the option's `name` in the `en` locale (`nameAr` in `ar`). The visual:
  - a swatch showing the `image` when present, else a CSS background built from `appearanceOf` (the colour, plus a metallic gradient when `finish==='METAL'` and the texture image when `texture` is set)
  - the name under it
  - a selected ring `ring-2 ring-ring`

  Pro adds a line of spec detail under the name: finish · `colorHex`. This replaces `MaterialPalette`, which stays for now because the review page may use it (check).
- **ReferencesPanel:**
  - Style chips (All + `useCabinStyles()`, filtering client-side on `styleCode`).
  - A grid of the models of the current `elevatorType`. Fetch via `apiClient.getCabinModels({ type })` with SWR key `['cabin-models', type]`, falling back to the store's `models` filtered by type.
  - Each card shows: `heroImage` if present, else a mini `CabinDrawing` of the model's `planSheet` tinted with the wall colour (small, non-interactive); the localized name; a style badge; "N persons · W×D"; and a Featured badge.
  - Clicking "Use this design" calls `applyModel(model)`. Pro adds a secondary "Apply finishes only" that calls `applyModel(model, { finishesOnly: true })`.
  - Empty state: "No reference designs for this type yet" with a Start-from-scratch button that calls `startFromScratch()`.
- **SizePanel:**
  - Simple: the type's `sizePresets` as cards (name, persons, W×D). The active card is the one matching the current dimensions. Clicking one calls `applySizePreset`.
  - Pro: the presets as compact chips, then numeric W, D and H fields (reuse the `DimField` pattern from the old `CabinConfigurator`: commit on blur or Enter, clamped to `limits()`, with the min–max shown as a hint). Then a rated-load `Select` with "Auto (recommended: X kg)" plus `profile().loadSteps` plus a "Custom…" option that reveals a number input (50–10000). Then a live readout: area m², max area for the load, persons.
- **DoorsPanel:**
  - Simple: opening type picture cards for `profile().openings`, applied to all doors with `setDoorOpening` on each (one checkpoint: call `checkpoint()` once, then use a store action variant `setAllDoorOpenings(opening)` that checkpoints once; add it to the store in this task with a test). There's also a "Through car (front + back)" toggle when `maxDoors ≥ 2`, which adds or removes a BACK door.
  - Pro: the door list. Per door: the wall select, an offset slider plus number (drag → `checkpoint` on pointer-down, then `moveDoor`), width (min–max from the profile), height, opening select, and remove. Then "Add door" with a wall select, and a "Place on canvas" toggle that sets 3D/plan add mode. Port the existing logic from `CabinConfigurator` lines ~200–600: read them and reuse `doorRange`, `findDoorSlot` and the wall labels.
- **FinishPanel** `({ slot: 'WALL'|'CEILING'|'FLOOR' })`: `OptionSwatchGrid` for `groupForSlot(catalog, slot)`. Simple uses large swatches, Pro compact ones plus the spec detail. The rail tools walls, ceiling and floor map to this panel with those slots.
- **CopPanel:** the COP group swatches. Pro adds the wall select, an offset slider (`checkpoint` on start, then `moveCop`) and a "Reset position" button. Port from `CabinConfigurator`.
- **AccessoriesPanel:** swatch grids for the HANDRAIL, MIRROR and LIGHTING slot groups, plus every `unslottedGroups(catalog)` group, each under its localized group name. Optional groups show a "None" choice (toggling the selected option off).
- **EngineeringPanel** (Pro): a summary tile row (area, load, persons, max area). Then the list of checks with level icons (success, warning or destructive tokens) and bilingual messages. Then the quote error, if any, as a destructive alert, and the disclaimer "Advisory — the installing engineer remains responsible for code compliance".
  - In Simple, the Inspector footer shows a small pill instead: "Fits N persons · ✓" or "⚠ Check design", which opens a dialog with the same list.
- **Inspector** also listens for canvas selection. `StudioCanvas` passes `onSelect` from `Cabin3DView` to `studioUi.setTool`: door → `doors` (and the door selected), WALL → `walls`, FLOOR → `floor`, CEILING → `ceiling`, COP → `cop`.
- Test: `panels/SizePanel` logic is thin, so rely on store tests. Add a store test for `setAllDoorOpenings` (one history entry).

- [ ] **Step 1–7:** Implement the panels one at a time, running `npx tsc --noEmit` after each.
- [ ] **Step 8: Browser check** of both modes on desktop and mobile, in ar and en. Every control should change the 3D view, with the price updating and undo working.
- [ ] **Step 9: Commit** `feat(studio): inspector panels for simple and pro modes`.

---

### Task 13: Start screen, redirects, links, review page

**Files:**
- Create: `frontend-client/components/studio/StartScreen.tsx`
- Modify: `frontend-client/components/studio/StudioShell.tsx`, `frontend-client/app/design-cabin/page.tsx`, `frontend-client/app/design-cabin/configure/page.tsx`, `frontend-client/app/design-cabin/review/page.tsx`
- Modify links in: `components/layout/{Header,Footer,MobileDrawer}.tsx`, `components/home/sections/CabinShowcaseSection.tsx`, `components/home/heroServices.ts`, `app/services/ServicesContent.tsx`, `app/how-it-works/page.tsx`, `app/sitemap.ts`, `app/cabin-orders/page.tsx`. Find them with `grep -rn "design-cabin" app components lib`.

- [ ] **Step 1: StartScreen.** Shown when `mode==='simple' && !onboarded && !readOnly`. It's an overlay over the canvas area (`absolute inset-0 bg-background/95`) with two steps:
  1. "What are you designing?", with four type cards (icon, name, description, the typical size).
  2. "Start from a reference", the same grid as ReferencesPanel filtered by the chosen type, with a "Start from scratch" link.

  Choosing a type calls `setElevatorType`. Choosing a reference calls `applyModel`, then `setOnboarded(true)`. There's a "Skip" button (sets `onboarded`) and a link "I'm an engineer → Pro mode" that sets mode to pro and `onboarded`.
- [ ] **Step 2: Redirects.** `app/design-cabin/page.tsx` and `configure/page.tsx` become server components that `redirect('/studio')` (`next/navigation`). Delete their client code. `CabinConfigurator.tsx` becomes unused; delete it along with `MaterialPalette.tsx` **only if** a grep shows no other importers. `CabinElevationView.tsx` is replaced by `CabinDrawing`; delete it if unused.
- [ ] **Step 3: Links.** Change every `/design-cabin` link (except `/design-cabin/review`) to `/studio`. Rename the nav label to "Cabin Studio" / "استوديو الكبائن", in the translation files if the label lives there. The sitemap gets a `/studio` entry in place of `/design-cabin`.
- [ ] **Step 4: Review page.** Read `review/page.tsx`. Show the elevator type, rated load and persons, the door opening names, and the design name. Its "back" links go to `/studio`. Compute `evaluateDesign`: if `worst === 'error'`, disable submit and list the error checks with a "Fix in Studio" link. Pass the new fields through: the submit flow creates the design via `createCabinDesign({...buildInput(), name: designName || undefined})`. Check how it currently builds the payload and keep that.
- [ ] **Step 5: Verify** with tsc, then in the browser: `/design-cabin` → `/studio`; complete the Simple start flow; Order → review → the login redirect back to review. Commit `feat(studio): start screen, /studio routing and review page fields`.

---

### Task 14: Login gate, Save, My designs

**Files:**
- Create: `frontend-client/components/studio/AuthGateDialog.tsx`, `frontend-client/components/studio/useStudioActions.ts`, `frontend-client/app/studio/designs/page.tsx`
- Modify: `StudioTopBar.tsx`, `StudioShell.tsx`

**Interfaces:**
- `useStudioActions()` returns `{ save(): Promise<void>; share(): Promise<string | null>; requireAuth(reason: 'save'|'share'|'export'): boolean; gate: { open: boolean; reason; close() } }`.
  - `requireAuth` checks `useAuthStore` `sessionState === 'authenticated'` (call `checkSession`/`fetch` on mount if it's `unknown`; read `auth.store.ts`). If the user isn't authenticated, it opens the gate and returns false.
  - `save`:
    - With `savedDesignId`, it calls `updateCabinDesign(id, {...buildInput(), name})`.
    - Otherwise it calls `createCabinDesign(...)` and then `setSavedDesignId(res.id)`.
    - It toasts "Saved" via `sonner` (check which toaster the app mounts).
    - On a 400 "Only draft designs can be edited" (the design was already ordered), it clears `savedDesignId` and creates a new design.
    - A user whose role isn't CUSTOMER gets a 403. Toast "Studio saving is available for customer accounts".
- `AuthGateDialog` uses `Dialog`. Title "Create a free account to {save|share|export}", with a benefits list (save designs, share links, CAD/PDF export) and buttons "Sign in" and "Create account", linking to `/login?redirect=/studio` and `/register?redirect=/studio`. Check the register route name and whether it honours `redirect`.
- `/studio/designs`, the My designs page, uses the normal site chrome:
  - It requires auth; when anonymous it redirects to `/login?redirect=/studio/designs`. Follow how `cabin-orders/page.tsx` guards.
  - `PageHeader` title "My cabin designs", with a "New design" action that opens `/studio` after calling `reset()` + `startFromScratch()`.
  - A grid of cards. Each card has a `CabinDrawing` thumbnail of the plan, name (or "Untitled design"), type badge, W×D×H, `updatedAt` relative date and status badge (DRAFT/SUBMITTED).
  - Card actions: Open (`loadDesign({...design, optionIds: selections.map(s=>s.optionId)})`, `setSavedDesignId(design.id)`, then `router.push('/studio')`), Duplicate (create a copy with name + " (copy)"), Delete (DRAFT only, with a confirm dialog), and Share (Task 15).
  - `EmptyState` when there are none, and `ErrorState` on failure.
- The top bar Save button reads "Save" or "Saved ✓". It is dirty-tracked: any store change after a save marks the design unsaved. Keep a `lastSavedHash` in component state and compare it to `JSON.stringify(buildInput()+name)`. Next to it is a link "My designs".

- [ ] **Steps:** implement, then tsc. Browser check as an anonymous user (the gate appears) and as a logged-in customer (save, reload, open from My designs, duplicate, delete). Test accounts are in the local dev DB; see the memory note "Local dev setup". Commit `feat(studio): save to account, my designs page, login gate`.

---

### Task 15: Share links and the shared view page

**Files:**
- Create: `frontend-client/app/studio/shared/[token]/page.tsx`, `frontend-client/components/studio/ShareDialog.tsx`
- Modify: `useStudioActions.ts`, `StudioTopBar.tsx`, `app/studio/designs/page.tsx`

- `share()`: `requireAuth('share')`, then save first if unsaved or dirty, then `shareCabinDesign(savedDesignId)`, which returns `${window.location.origin}/studio/shared/${token}`.
- `ShareDialog` shows the URL in a read-only input with a Copy button (`navigator.clipboard.writeText`, toast), a "Share on WhatsApp" link (`https://wa.me/?text=` plus the URL, encoded), and a "Stop sharing" button that calls `unshareCabinDesign` and closes.
- `/studio/shared/[token]` is a client page. Next 16 route params are a Promise, so read the docs and use `use(params)` in a client page or await them in a server wrapper.
  - It fetches `getSharedCabinDesign(token)` and renders `StudioShell readOnly` with the shared design loaded into a **separate** in-memory state. Don't overwrite the visitor's own persisted design. The simplest way: the read-only view reads from props instead of the store. **Chosen approach:**
    - On load, stash the visitor's current design snapshot in a ref.
    - Call `loadDesign(shared)` and set a `sharedPreview` flag in the store that disables persistence writes (`partialize` returns the stashed snapshot while the flag is set).
    - On unmount, restore the stash.
    - If this is too invasive, render a dedicated `SharedDesignView` component using `Cabin3DView` fed by a small scoped store instance. Decide during implementation and note the choice in the commit message.
  - Read-only means: no top bar actions except "Open a copy in Studio" (loads the design into the real store, clears `savedDesignId`, sets the name to the shared name + " (copy)", goes to `/studio`) and Export (gated).
  - Show a banner: "Shared design · read-only".
  - Not found: an `EmptyState` with "This design link is no longer available" and a CTA to Studio.
- `generateMetadata` for the shared page: `title: 'Shared cabin design — Montra Studio'`, `robots: { index: false }`.

- [ ] **Steps:** implement, then tsc, then a browser check covering share → open the link in a private window → copy → revoke → 404 page. Commit `feat(studio): share links and read-only shared view`.

---

### Task 16: Export — PDF spec sheet (print page), DXF, SVG, PNG

**Files:**
- Create: `frontend-client/components/studio/ExportMenu.tsx`, `frontend-client/app/studio/print/page.tsx`, `frontend-client/components/studio/SpecSheet.tsx`
- Modify: `StudioTopBar.tsx`, `StudioShell.tsx` (pass the 3D ref to the export menu)

- `ExportMenu` is a `DropdownMenu` with these items, each calling `requireAuth('export')` first:
  - "PDF spec sheet": stores the 3D snapshot (`ref.snapshot({width:1600,height:1000})`) in `sessionStorage['montra-studio-snapshot']` (wrapped in try/catch), then opens `/studio/print` in a new tab.
  - "CAD drawing (DXF)": `downloadText(exportFilename(name,'dxf'), toDxf(combinedSheet(...)), 'application/dxf')`.
  - "Drawings (SVG)": `toSvgString(combinedSheet(...))`.
  - "3D image (PNG)": `downloadDataUrl(..., snapshot)`.
  - Track each with `trackEvent`, if the analytics helper has a generic event (check `lib/analytics`).
- `/studio/print` reads the persisted design from the store (same browser) and the snapshot from sessionStorage, then renders `SpecSheet`. It calls `window.print()` once fonts and images are ready (`document.fonts.ready`, image `onload`, a 300ms delay). It has print CSS: `@page { size: A4; margin: 12mm }`, no app chrome, and a white background even in dark mode (force `color-scheme: light` and wrap in a `.bg-white.text-black` container using explicit print colours; this is the one place where fixed colours are allowed, with a comment saying why).
- `SpecSheet` lays out the following. The sheet language follows the current locale, RTL in Arabic, and numbers are always `dir="ltr"`.
  - Header: Montra logo (find the logo asset used by the Header), "Cabin specification sheet", the design name, the date and the type.
  - The 3D image (skipped if missing).
  - The combined drawings as inline SVG (`toSvgString`).
  - A spec table: type; W×D×H; area; rated load; persons; each door (wall, opening name, width×height, offset); COP (wall, offset, type); each selected option by group.
  - The engineering checks.
  - The indicative price, if the quote is in the store, labelled "Indicative price — final price confirmed at order".
  - Footer: "montralift.com · Designed with Montra Cabin Studio" and the advisory disclaimer.
- [ ] **Steps:** implement, then tsc. Browser check: each export downloads; the print preview is one or two A4 pages; the DXF opens. Validate the DXF by parsing it with a tiny script or by checking the structure; there's no AutoCAD here. Commit `feat(studio): PDF spec sheet, DXF/SVG drawings and PNG export`.

---

### Task 17: Admin catalog fields

**Files:**
- Modify: `frontend-admin/app/dashboard/cabin-catalog/page.tsx`, `frontend-admin/lib/types/index.ts`, `frontend-admin/lib/api/client.ts` (only if the payload types are listed there)

- Option group form: a "Render in studio as" select with the nine slots (labels in Arabic and English, following the page's existing localisation style).
- Model form:
  - an elevator type select
  - a style select (the seven styles)
  - a Featured checkbox
  - a rated load number field
- The model list shows type and style badges.
- Option form: if it has a specs JSON editor, leave it. If it doesn't, add a colour picker (`colorHex`) and a finish select that merge into `specs`.
- [ ] **Steps:** read the page and follow its patterns, then run `cd frontend-admin && npx tsc --noEmit`. Commit `feat(admin): studio fields on cabin groups and reference designs`.

---

### Task 18: Playwright, full verification, docs

**Files:**
- Modify: `e2e/tests/cabin-studio.spec.ts`
- Modify: `docs/superpowers/specs/2026-09-27-montra-cabin-studio-design.md` (only to record deviations)
- Create: `docs/superpowers/plans/2026-09-27-montra-cabin-studio-DEPLOY.md` (the prod runbook: migrate deploy, then `node dist/prisma/seed-cabin-studio.js`, then check `/cabin/elevator-types`)

- [ ] **Step 1: Rewrite the Playwright spec** with the same mocking approach as today (route `**/cabin/catalog` and `**/cabin/quote`), and add mocks for `**/cabin/elevator-types` (the four profiles; import a JSON fixture `e2e/fixtures/elevator-types.json` copied from the backend constant) and for `**/cabin/models*` (two passenger references and one bed reference). Tests:
  1. Simple flow: `/studio` shows the start screen. Choose "Passenger lift", choose the first reference, and the canvas is visible. Pick the `WOOD_VENEER_HPL` swatch (radio checked), and the price pill shows "45,000" (format per locale). Order → the URL becomes `/design-cabin/review`.
  2. Pro flow: `/studio?mode=pro`. Set width 2000 in the Size panel with load 630, and the status bar shows the error badge and Order is disabled. Undo (Ctrl+Z) restores the width and Order is enabled.
  3. Type switch: choose Home lift in the top bar, and the width field max is 1400.
  4. Anonymous Save shows the gate dialog with a Sign in link to `/login?redirect=/studio`.
  5. Mobile RTL (ar locale, 390×844): the rail strip scrolls, the canvas is visible, and there's no horizontal page overflow (`document.documentElement.scrollWidth <= innerWidth`).
  6. No-WebGL fallback (keep the existing technique): the studio falls back to the Top view and shows the plan SVG.
  7. `/design-cabin` redirects to `/studio`.

  Run: `cd e2e && npx playwright test tests/cabin-studio.spec.ts`. Read `playwright.config.ts` for how it starts the servers.
- [ ] **Step 2: Full verification.**
  - backend `npx tsc --noEmit`, `npx jest` (all unit) and `npx jest --config test/jest-e2e.json` (all e2e against the test DB)
  - frontend-client `npx tsc --noEmit`, `npx vitest run` and `npm run lint` (no new errors in touched files)
  - frontend-admin `npx tsc --noEmit`
  - frontend-client `npm run build` (catches Next 16 route/Suspense issues)

  Record the counts.
- [ ] **Step 3: Runbook and commit** `test(studio): playwright studio flows; deploy runbook`.

---

## Self-review notes

- Spec §3 → T1/T2. §4 → T5. §5 → T1. §6 → T4. §7 → T11/T12/T13. §8 → T8/T9. §9 → T7. §10 → T14/T15/T16. §11 → T1–T3, T17. §12 is spread across tasks: profile-load fallback in T7, quote error in T12, WebGL in T18, share 404 in T15, capture failure in T16. §13 → every task plus T18.
- Review Focus items: 1 → T7 migrate test + T2 old-payload e2e; 2 → T7 setElevatorType test; 3 → T7 history tests; 4 → T3 unit + e2e key assertions; 5 → T5 tests.
- Names used across tasks: `designProblem`, `profileFor`, `ELEVATOR_TYPES`, `appearanceOf`, `pickBySlot`, `groupForSlot`, `unslottedGroups`, `evaluateDesign`, `planSheet`, `elevationSheet`, `combinedSheet`, `toDxf`, `toSvgString`, `checkpoint`, `setAllDoorOpenings`, `loadDesign`, `useStudioActions`, `useEngineering`, `Cabin3DHandle.snapshot`.
