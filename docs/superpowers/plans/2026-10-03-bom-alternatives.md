# BOM Alternatives, Availability Resolution & Coverage — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every BOM pattern line carries ordered, criteria-based alternatives; projects pick the first available candidate (re-resolved at offer time); admins get a coverage page; a complete "Montra Standard — Traction" pattern is seeded from the live catalogue.

**Architecture:** Pure, unit-tested functions under `backend/src/projects/bom/` (spec matching, formula context, candidate expansion, availability pick, coverage) wrapped by one injectable `BomResolverService` that loads catalogue/listings from Prisma. `projects.service` (generation), `offers.service` (per-supplier pick), `matching.service` (customer browse) and the admin endpoints all go through it. Admin UI gets a coverage page and an alternatives editor; the pattern itself ships as an idempotent seeder.

**Tech Stack:** NestJS 10 + Prisma (MySQL), Jest unit + e2e (real MySQL on 3307), Next.js App Router admin (`frontend-admin`) and storefront (`frontend-client`), shadcn/ui.

**Spec:** `docs/superpowers/specs/2026-10-03-bom-alternatives-design.md`

## Global Constraints

- Work only in worktree `.claude/worktrees/bom-alternatives`, branch `feature/bom-alternatives` (already contains the merge of `feature/seo-brands-catalog`). Stage explicit paths, never `git add -A` (other sessions share the repo).
- Availability = listing `status: 'ACTIVE'` AND supplier `isActive: true, isVerified: true` AND `stock >= quantity`; fallback = first candidate with any eligible listing → `NEEDS_FOLLOW_UP`.
- Spec defaults: `doorWidthCm` 80, `floorHeightM` 3, `pitDepthM` 1.4, `overheadM` 4.
- `requiredHp` table: ≤320→6, ≤450→7.5, ≤630→10, ≤800→12, ≤1000→15, else 20.
- Cabins are out of the BOM.
- Formulas/expressions are evaluated ONLY through `evaluateSafeExpression` (`backend/src/common/safe-expression.ts`) — never `new Function`/`eval`.
- Customer-facing payloads never expose supplier identity or the candidate list (customers-never-see-suppliers; `project-privacy.ts` masking stays as is).
- Legacy patterns (no `alternatives`, only `itemSelectionRules`) must generate exactly as before.
- Arabic UI copy in Egyptian professional Arabic, matching existing admin pages.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Admin save wiping data** — the existing pattern editor PATCHes the full line set with `bomCategory: "ACCESSORY"` and no `categoryId`/`alternatives`; opening and saving the seeded pattern must round-trip every field unchanged (Task 11 test).
2. **Mixed units** — an inverter spec `11 كيلو وات` must never satisfy a `حصان` condition, and Arabic-Indic digits (`١٠ حصان`) must compare numerically (Task 2 tests).
3. **Customer hand-picked item** — after a customer swaps the product on a line, offer generation must use only that product, never fall back to the pattern's alternatives (Task 6/7 tests).
4. **Bad admin expression** — a typo in `when` or in a `=` spec value must skip that alternative, not crash project creation (Task 4 test).
5. **Inactive / deleted products** in `pinnedItemIds` or stored `candidateItemIds` must be ignored, not offered (Task 4 and Task 7 tests).

---

## File Structure

**Backend — new (`backend/src/projects/bom/`)**
- `bom-types.ts` — shared types (`BomAlternative`, `SpecCondition`, `CatalogItem`, `ListingLite`, `LineStatus`, `LinePick`).
- `spec-match.ts` — Arabic normalisation, leading-number parse, `matchSpec`.
- `bom-context.ts` — `BOM_DEFAULTS`, `requiredHpFor`, `originAr`, `buildFormulaContext`.
- `alternatives.ts` — `parseAlternatives` (validation), `itemsForAlternative`, `expandCandidates`.
- `availability.ts` — `pickAvailable`, `lineCandidates`.
- `coverage.ts` — `computeCoverage`.
- `bom-resolver.service.ts` — Prisma loaders + `resolveLines`.
- `*.spec.ts` next to each.

**Backend — modified**
- `prisma/schema.prisma` + new migration `prisma/migrations/20261004090000_bom_alternatives/migration.sql`
- `src/projects/dto/create-bom-pattern.dto.ts`, `src/projects/bom-patterns.service.ts`, `src/projects/bom-patterns.controller.ts`
- `src/projects/dto/create-project.dto.ts`, `src/projects/projects.service.ts`
- `src/projects/offers.service.ts`, `src/projects/matching.service.ts`, `src/projects/projects.module.ts`
- `src/admin/admin-projects.service.ts`
- `prisma/seed-bom-standard.ts` (new), `test/seed-bom-standard.spec.ts` (new)
- `test/e2e/bom-alternatives.e2e-spec.ts` (new)

**Frontend admin**
- `lib/types/index.ts`, `lib/api/client.ts`, `lib/i18n/index.ts`
- `components/bom/AlternativesEditor.tsx` (new)
- `app/dashboard/bom-patterns/new/page.tsx`, `app/dashboard/bom-patterns/[id]/edit/page.tsx`
- `app/dashboard/bom-patterns/coverage/page.tsx` (new), `app/dashboard/layout.tsx`
- `app/dashboard/projects/[id]/page.tsx`

**Frontend client**
- `components/projects/ProjectForm.tsx`, `lib/types/index.ts`, client i18n BOM labels.

---

### Task 1: Schema + migration

**Files:**
- Modify: `backend/prisma/schema.prisma` (enum `BOMCategory`, models `BomPattern`, `BomPatternItem`, `BillOfMaterialItem`, `ProjectSpecification`)
- Create: `backend/prisma/migrations/20261004090000_bom_alternatives/migration.sql`

**Interfaces:**
- Produces: Prisma fields `BomPatternItem.alternatives Json?`, `BomPattern.coverageExclusions Json?`, `BillOfMaterialItem.candidateItemIds Json?`, `BillOfMaterialItem.customerPinned Boolean`, `ProjectSpecification.doorWidthCm Int?`, `floorHeightM Float?`, `pitDepthM Float?`, `overheadM Float?`, enum values `SAFETY | ELECTRICAL | CABIN_FIXTURES`.

- [ ] **Step 1: Edit the schema**

In `enum BOMCategory` add after `ACCESSORY`:
```prisma
  SAFETY
  ELECTRICAL
  CABIN_FIXTURES
```
In `model BomPattern` after `priority`:
```prisma
  /// Coverage report exclusions: { categoryIds: string[], itemIds: string[] }
  coverageExclusions Json?
```
In `model BomPatternItem` after `attributesFormula`:
```prisma
  /// Ordered OR alternatives (criteria). See src/projects/bom/bom-types.ts BomAlternative.
  /// When non-empty this replaces itemSelectionRules for item choice.
  alternatives       Json?
```
In `model BillOfMaterialItem` after `itemId`:
```prisma
  /// Ordered candidate item ids expanded from the pattern alternatives at generation.
  candidateItemIds   Json?
  /// True when the customer/admin chose itemId by hand — resolution never overrides it.
  customerPinned     Boolean     @default(false)
```
In `model ProjectSpecification` after `cabinType`:
```prisma
  doorWidthCm             Int?
  floorHeightM            Float?
  pitDepthM               Float?
  overheadM               Float?
```

- [ ] **Step 2: Write the migration SQL**

`backend/prisma/migrations/20261004090000_bom_alternatives/migration.sql`:
```sql
-- BOM alternatives (2026-10-04)
ALTER TABLE `bom_items` MODIFY `category` ENUM('DOOR','MACHINE','CONTROLLER','RAIL','CABLE','ACCESSORY','SAFETY','ELECTRICAL','CABIN_FIXTURES') NOT NULL;
ALTER TABLE `bom_pattern_items` MODIFY `bomCategory` ENUM('DOOR','MACHINE','CONTROLLER','RAIL','CABLE','ACCESSORY','SAFETY','ELECTRICAL','CABIN_FIXTURES') NOT NULL;
ALTER TABLE `bom_pattern_items` ADD COLUMN `alternatives` JSON NULL;
ALTER TABLE `bom_patterns` ADD COLUMN `coverageExclusions` JSON NULL;
ALTER TABLE `bom_items` ADD COLUMN `candidateItemIds` JSON NULL,
  ADD COLUMN `customerPinned` BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE `project_specifications` ADD COLUMN `doorWidthCm` INTEGER NULL,
  ADD COLUMN `floorHeightM` DOUBLE NULL,
  ADD COLUMN `pitDepthM` DOUBLE NULL,
  ADD COLUMN `overheadM` DOUBLE NULL;
```

- [ ] **Step 3: Verify the SQL matches Prisma's own diff**

Run (from `backend/`):
```bash
npx prisma validate && npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url "$E2E_DATABASE_URL" --script
```
Expected: `-- This is an empty migration.` If not empty, align the SQL file with the printed statements (column names/types) and re-run until empty. (`E2E_DATABASE_URL` points at the isolated test MySQL; start it with `npm run test:db:up` if needed.)

- [ ] **Step 4: Generate client and run existing BOM e2e**

```bash
npx prisma generate && npx jest --config ./test/jest-e2e.json test/e2e/bom-patterns.e2e-spec.ts test/e2e/projects.e2e-spec.ts
```
Expected: PASS (global-setup applies migrations to the test DB).

- [ ] **Step 5: Commit**
```bash
git add backend/prisma/schema.prisma backend/prisma/migrations/20261004090000_bom_alternatives/migration.sql
git commit -m "feat(bom): schema for pattern alternatives, BOM candidates and shaft dimensions

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Shared types + spec matcher

**Files:**
- Create: `backend/src/projects/bom/bom-types.ts`, `backend/src/projects/bom/spec-match.ts`
- Test: `backend/src/projects/bom/spec-match.spec.ts`

**Interfaces:**
- Produces:
  - `normalizeAr(s: string): string`
  - `leadingNumber(s: string): number | null`
  - `matchSpec(specs: Record<string, unknown> | null | undefined, cond: ResolvedSpecCondition): boolean`
  - types in `bom-types.ts` (below), used by every later task.

- [ ] **Step 1: Create `bom-types.ts`**

```ts
/** Spec condition operators for BOM alternatives. */
export type SpecOp = "eq" | "in" | "gte" | "lte";

/**
 * One AND-ed condition on Item.specifications (Arabic keys, e.g. "القدرة").
 * `value` starting with "=" is a safe-expression evaluated against the
 * formula context; otherwise it is a literal.
 */
export interface SpecCondition {
  key: string;
  op: SpecOp;
  value: string | number | string[];
  unit?: string;
}

/** A condition whose value has been evaluated. `undefined` = wildcard (coverage mode). */
export interface ResolvedSpecCondition {
  key: string;
  op: SpecOp;
  value: string | number | string[] | null | undefined;
  unit?: string;
}

/** One OR-alternative of a BOM pattern line; array index = priority. */
export interface BomAlternative {
  label?: string;
  when?: string;
  categoryId: string;
  brandIds?: string[];
  specs?: SpecCondition[];
  pinnedItemIds?: string[];
}

/** Active catalogue row as the resolver sees it. */
export interface CatalogItem {
  id: string;
  name: string;
  categoryId: string;
  categoryParentId: string | null;
  brandId: string | null;
  specifications: Record<string, unknown> | null;
  /** Cheapest eligible supplier price, null when nobody lists it. */
  minSupplierPrice: number | null;
}

/** Eligible listing (ACTIVE, supplier active + verified). */
export interface ListingLite {
  itemId: string;
  supplierId: string;
  stock: number;
  supplierPrice: number;
  leadTimeDays: number;
}

export type LineStatus = "AVAILABLE" | "NEEDS_FOLLOW_UP" | "UNAVAILABLE";

export interface LinePick {
  itemId: string | null;
  status: LineStatus;
  supplierId?: string;
}
```

- [ ] **Step 2: Write the failing tests**

`spec-match.spec.ts`:
```ts
import { leadingNumber, matchSpec, normalizeAr } from "./spec-match";

describe("spec-match", () => {
  describe("normalizeAr", () => {
    it("unifies alef/yaa/taa-marbuta forms, digits and spaces", () => {
      expect(normalizeAr("  إيطالي  ")).toBe(normalizeAr("ايطالى"));
      expect(normalizeAr("١٠  حصان")).toBe("10 حصان");
      expect(normalizeAr("مرنة")).toBe(normalizeAr("مرنه"));
    });
  });

  describe("leadingNumber", () => {
    it("parses the first number including decimals and Arabic digits", () => {
      expect(leadingNumber("7.5 حصان")).toBe(7.5);
      expect(leadingNumber("١٠ حصان")).toBe(10);
      expect(leadingNumber("حصان")).toBeNull();
    });
  });

  describe("matchSpec", () => {
    const specs = { "المنشأ": "إيطالي", "القدرة": "10 حصان", "العرض": "80 سم" };

    it("eq matches normalised text", () => {
      expect(matchSpec(specs, { key: "المنشأ", op: "eq", value: "ايطالي" })).toBe(true);
      expect(matchSpec(specs, { key: "المنشأ", op: "eq", value: "تركي" })).toBe(false);
    });

    it("eq on a number compares the leading number", () => {
      expect(matchSpec(specs, { key: "العرض", op: "eq", value: 80 })).toBe(true);
      expect(matchSpec(specs, { key: "العرض", op: "eq", value: 70 })).toBe(false);
    });

    it("in matches any listed value", () => {
      expect(matchSpec(specs, { key: "المنشأ", op: "in", value: ["تركي", "إيطالي"] })).toBe(true);
    });

    it("gte/lte compare numerically and respect unit", () => {
      expect(matchSpec(specs, { key: "القدرة", op: "gte", value: 7.5, unit: "حصان" })).toBe(true);
      expect(matchSpec(specs, { key: "القدرة", op: "gte", value: 12, unit: "حصان" })).toBe(false);
      expect(matchSpec(specs, { key: "القدرة", op: "lte", value: 10 })).toBe(true);
    });

    it("never lets a kW rating satisfy a horsepower rule", () => {
      const inverter = { "القدرة": "11 كيلو وات" };
      expect(matchSpec(inverter, { key: "القدرة", op: "gte", value: 7.5, unit: "حصان" })).toBe(false);
    });

    it("compares Arabic-Indic digits numerically", () => {
      expect(matchSpec({ "القدرة": "١٢ حصان" }, { key: "القدرة", op: "gte", value: 10, unit: "حصان" })).toBe(true);
    });

    it("missing key or missing specs fails", () => {
      expect(matchSpec(specs, { key: "الحمولة", op: "eq", value: "630 كجم" })).toBe(false);
      expect(matchSpec(null, { key: "المنشأ", op: "eq", value: "إيطالي" })).toBe(false);
    });

    it("undefined value is a wildcard that only requires the key", () => {
      expect(matchSpec(specs, { key: "القدرة", op: "gte", value: undefined })).toBe(true);
      expect(matchSpec(specs, { key: "الحمولة", op: "gte", value: undefined })).toBe(false);
    });

    it("null value (e.g. origin with no Arabic mapping) matches nothing", () => {
      expect(matchSpec(specs, { key: "المنشأ", op: "eq", value: null })).toBe(false);
    });
  });
});
```

- [ ] **Step 3: Run to verify failure**

Run: `cd backend && npx jest src/projects/bom/spec-match.spec.ts`
Expected: FAIL — `Cannot find module './spec-match'`.

- [ ] **Step 4: Implement `spec-match.ts`**

```ts
import { ResolvedSpecCondition } from "./bom-types";

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";

/** Normalise Arabic text for comparison: digits, alef/yaa/taa forms, spaces, case. */
export function normalizeAr(input: string): string {
  return String(input)
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** First number in the string (after normalisation), or null. */
export function leadingNumber(input: string): number | null {
  const m = normalizeAr(input).match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function unitOk(raw: string, unit?: string): boolean {
  if (!unit) return true;
  return normalizeAr(raw).includes(normalizeAr(unit));
}

/**
 * Does an item's specifications map satisfy one resolved condition?
 * - value undefined → wildcard: key must exist (coverage mode).
 * - value null → matches nothing (an expression that had no answer).
 */
export function matchSpec(
  specs: Record<string, unknown> | null | undefined,
  cond: ResolvedSpecCondition,
): boolean {
  if (!specs || typeof specs !== "object") return false;
  const rawVal = (specs as Record<string, unknown>)[cond.key];
  if (rawVal === undefined || rawVal === null || rawVal === "") return false;
  const raw = String(rawVal);
  if (cond.value === undefined) return true;
  if (cond.value === null) return false;

  switch (cond.op) {
    case "eq": {
      if (typeof cond.value === "number") {
        return unitOk(raw, cond.unit) && leadingNumber(raw) === cond.value;
      }
      return normalizeAr(raw) === normalizeAr(String(cond.value));
    }
    case "in": {
      const list = Array.isArray(cond.value) ? cond.value : [cond.value];
      const n = normalizeAr(raw);
      return list.some((v) => normalizeAr(String(v)) === n);
    }
    case "gte":
    case "lte": {
      if (!unitOk(raw, cond.unit)) return false;
      const have = leadingNumber(raw);
      const want = typeof cond.value === "number" ? cond.value : leadingNumber(String(cond.value));
      if (have === null || want === null) return false;
      return cond.op === "gte" ? have >= want : have <= want;
    }
    default:
      return false;
  }
}
```

- [ ] **Step 5: Run tests — PASS**

Run: `cd backend && npx jest src/projects/bom/spec-match.spec.ts` → PASS.

- [ ] **Step 6: Commit**
```bash
git add backend/src/projects/bom/bom-types.ts backend/src/projects/bom/spec-match.ts backend/src/projects/bom/spec-match.spec.ts
git commit -m "feat(bom): Arabic spec condition matcher for BOM alternatives

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Formula context module

**Files:**
- Create: `backend/src/projects/bom/bom-context.ts`
- Test: `backend/src/projects/bom/bom-context.spec.ts`
- Modify: `backend/src/projects/projects.service.ts` (replace private `buildFormulaContext` body with a call to the new function)

**Interfaces:**
- Produces:
  - `BOM_DEFAULTS = { doorWidthCm: 80, floorHeightM: 3, pitDepthM: 1.4, overheadM: 4 }`
  - `requiredHpFor(capacityKg: number): number`
  - `originAr(origin: string | null | undefined): string | null`
  - `buildFormulaContext(project: ProjectLike, spec: SpecLike): Record<string, any>` where `ProjectLike = { buildingsCount: number; floorsPerBuilding: number; elevatorsCount: number }` and `SpecLike` = the Prisma `ProjectSpecification` fields used below.

- [ ] **Step 1: Write the failing tests**

```ts
import { evaluateSafeExpression } from "../../common/safe-expression";
import { BOM_DEFAULTS, buildFormulaContext, originAr, requiredHpFor } from "./bom-context";

const project = { buildingsCount: 1, floorsPerBuilding: 6, elevatorsCount: 1 };
const spec = {
  capacityKg: 630, speedMps: 1, stops: 6, doorType: "AUTOMATIC",
  doorOriginPreference: "ITALY", machineType: "GEARED", machineOriginPreference: "TURKEY",
  controlType: "MICROPROCESSOR", cabinType: null,
  doorWidthCm: null, floorHeightM: null, pitDepthM: null, overheadM: null,
};

describe("bom-context", () => {
  it("requiredHpFor follows the load table", () => {
    expect(requiredHpFor(320)).toBe(6);
    expect(requiredHpFor(450)).toBe(7.5);
    expect(requiredHpFor(630)).toBe(10);
    expect(requiredHpFor(800)).toBe(12);
    expect(requiredHpFor(1000)).toBe(15);
    expect(requiredHpFor(1275)).toBe(20);
  });

  it("originAr maps enum to the Arabic adjective used in specs", () => {
    expect(originAr("ITALY")).toBe("إيطالي");
    expect(originAr("TURKEY")).toBe("تركي");
    expect(originAr("EUROPE")).toBeNull();
    expect(originAr(null)).toBeNull();
  });

  it("applies defaults and derives travel/shaft", () => {
    const ctx = buildFormulaContext(project, spec as any);
    expect(ctx.doorWidthCm).toBe(BOM_DEFAULTS.doorWidthCm);
    expect(ctx.travelM).toBe(15); // (6-1)*3
    expect(ctx.shaftM).toBeCloseTo(20.4); // 15 + 1.4 + 4
    expect(ctx.requiredHp).toBe(10);
    expect(ctx.requiredKw).toBe(7.5);
  });

  it("uses provided dimensions over defaults", () => {
    const ctx = buildFormulaContext(project, { ...spec, floorHeightM: 3.5, doorWidthCm: 90 } as any);
    expect(ctx.travelM).toBe(17.5);
    expect(ctx.doorWidthCm).toBe(90);
  });

  it("exposes originAr as a callable for safe expressions", () => {
    const ctx = buildFormulaContext(project, spec as any);
    expect(evaluateSafeExpression("originAr(machineOriginPreference)", ctx)).toBe("تركي");
    expect(evaluateSafeExpression("ceil(shaftM / 5) * 2", ctx)).toBe(10);
  });
});
```

- [ ] **Step 2: Run — FAIL** (`Cannot find module './bom-context'`).

Run: `cd backend && npx jest src/projects/bom/bom-context.spec.ts`

- [ ] **Step 3: Implement `bom-context.ts`**

```ts
export const BOM_DEFAULTS = {
  doorWidthCm: 80,
  floorHeightM: 3,
  pitDepthM: 1.4,
  overheadM: 4,
} as const;

/** Geared traction at ~1 m/s: rated load (kg) → motor horsepower. */
export function requiredHpFor(capacityKg: number): number {
  if (capacityKg <= 320) return 6;
  if (capacityKg <= 450) return 7.5;
  if (capacityKg <= 630) return 10;
  if (capacityKg <= 800) return 12;
  if (capacityKg <= 1000) return 15;
  return 20;
}

const ORIGIN_AR: Record<string, string> = {
  ITALY: "إيطالي",
  TURKEY: "تركي",
  CHINA: "صيني",
  EGYPT: "مصري",
};

/** OriginPreference enum → the Arabic value used in Item.specifications["المنشأ"]. */
export function originAr(origin: string | null | undefined): string | null {
  if (!origin) return null;
  return ORIGIN_AR[origin] ?? null;
}

export interface ProjectLike {
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
}

export interface SpecLike {
  capacityKg: number;
  speedMps: number;
  stops: number;
  doorType: string;
  doorOriginPreference?: string | null;
  machineType: string;
  machineOriginPreference?: string | null;
  controlType: string;
  cabinType?: string | null;
  doorWidthCm?: number | null;
  floorHeightM?: number | null;
  pitDepthM?: number | null;
  overheadM?: number | null;
}

/**
 * Variables and helpers exposed to admin-authored BOM formulas
 * (quantityFormula, `when`, "=" spec values, attributesFormula).
 */
export function buildFormulaContext(project: ProjectLike, spec: SpecLike): Record<string, any> {
  const doorWidthCm = spec.doorWidthCm ?? BOM_DEFAULTS.doorWidthCm;
  const floorHeightM = spec.floorHeightM ?? BOM_DEFAULTS.floorHeightM;
  const pitDepthM = spec.pitDepthM ?? BOM_DEFAULTS.pitDepthM;
  const overheadM = spec.overheadM ?? BOM_DEFAULTS.overheadM;
  const travelM = Math.max(0, spec.stops - 1) * floorHeightM;
  const shaftM = Math.round((travelM + pitDepthM + overheadM) * 100) / 100;
  const requiredHp = requiredHpFor(spec.capacityKg);

  return {
    buildingsCount: project.buildingsCount,
    floorsPerBuilding: project.floorsPerBuilding,
    elevatorsCount: project.elevatorsCount,

    stops: spec.stops,
    capacityKg: spec.capacityKg,
    speedMps: spec.speedMps,
    doorType: spec.doorType,
    doorOriginPreference: spec.doorOriginPreference ?? null,
    machineType: spec.machineType,
    machineOriginPreference: spec.machineOriginPreference ?? null,
    controlType: spec.controlType,
    cabinType: spec.cabinType ?? null,

    doorWidthCm,
    floorHeightM,
    pitDepthM,
    overheadM,
    travelM,
    shaftM,
    requiredHp,
    requiredKw: Math.round(requiredHp * 0.746 * 10) / 10,

    project,
    spec,

    ceil: Math.ceil,
    floor: Math.floor,
    round: Math.round,
    min: Math.min,
    max: Math.max,
    originAr,
  };
}
```

- [ ] **Step 4: Run — PASS.** (If `evaluateSafeExpression` rejects calling `originAr` because it only allows a fixed list, read `src/common/safe-expression.ts` call handling: it calls any context-provided function, per its header comment. If it whitelists by name, add `originAr` to that whitelist and to `safe-expression.spec.ts`.)

- [ ] **Step 5: Wire into projects.service**

In `backend/src/projects/projects.service.ts` add the import
```ts
import { buildFormulaContext as buildBomFormulaContext } from "./bom/bom-context";
```
and replace the whole body of `private buildFormulaContext(project: Project, spec: ProjectSpecification)` with:
```ts
    return buildBomFormulaContext(project, spec as any);
```
Update its JSDoc list to mention `doorWidthCm, floorHeightM, pitDepthM, overheadM, travelM, shaftM, requiredHp, requiredKw, originAr()`.

- [ ] **Step 6: Run project unit tests — PASS**

Run: `cd backend && npx jest src/projects`

- [ ] **Step 7: Commit**
```bash
git add backend/src/projects/bom/bom-context.ts backend/src/projects/bom/bom-context.spec.ts backend/src/projects/projects.service.ts
git commit -m "feat(bom): formula context with shaft dimensions, required HP and origin helper

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Alternatives — validation and candidate expansion

**Files:**
- Create: `backend/src/projects/bom/alternatives.ts`
- Test: `backend/src/projects/bom/alternatives.spec.ts`

**Interfaces:**
- Consumes: `matchSpec` (Task 2), types (Task 2), `evaluateSafeExpression`.
- Produces:
  - `parseAlternatives(raw: unknown): BomAlternative[]` — throws `Error` with an Arabic message on invalid shape; `null/undefined` → `[]`.
  - `itemsForAlternative(alt: BomAlternative, ctx: Record<string, any> | null, catalog: CatalogItem[]): CatalogItem[]` — `ctx === null` = coverage mode (ignore `when`, `=` values are wildcards). Returns pinned-first then sorted rest.
  - `expandCandidates(alts: BomAlternative[], ctx: Record<string, any>, catalog: CatalogItem[]): string[]`.

- [ ] **Step 1: Write the failing tests**

```ts
import { CatalogItem } from "./bom-types";
import { expandCandidates, itemsForAlternative, parseAlternatives } from "./alternatives";

const item = (over: Partial<CatalogItem>): CatalogItem => ({
  id: over.id!, name: over.name ?? over.id!, categoryId: over.categoryId ?? "geared",
  categoryParentId: over.categoryParentId ?? "machines", brandId: over.brandId ?? null,
  specifications: over.specifications ?? null,
  minSupplierPrice: over.minSupplierPrice === undefined ? 100 : over.minSupplierPrice,
});

const catalog: CatalogItem[] = [
  item({ id: "it10", brandId: "montanari", specifications: { "المنشأ": "إيطالي", "القدرة": "10 حصان" }, minSupplierPrice: 140 }),
  item({ id: "it10b", brandId: "gem", specifications: { "المنشأ": "إيطالي", "القدرة": "10 حصان" }, minSupplierPrice: 130 }),
  item({ id: "tr10", brandId: "akis", specifications: { "المنشأ": "تركي", "القدرة": "10 حصان" }, minSupplierPrice: 85 }),
  item({ id: "it7", brandId: "gem", specifications: { "المنشأ": "إيطالي", "القدرة": "7.5 حصان" } }),
  item({ id: "nolist", specifications: { "المنشأ": "إيطالي", "القدرة": "12 حصان" }, minSupplierPrice: null }),
  item({ id: "door", categoryId: "auto-doors", categoryParentId: "doors" }),
];
const ctx = { requiredHp: 10, machineType: "GEARED", machineOriginPreference: "TURKEY",
  originAr: (o: string) => (o === "TURKEY" ? "تركي" : o === "ITALY" ? "إيطالي" : null) };

describe("parseAlternatives", () => {
  it("returns [] for null/undefined", () => {
    expect(parseAlternatives(undefined)).toEqual([]);
    expect(parseAlternatives(null)).toEqual([]);
  });
  it("rejects a non-array or an alternative without categoryId", () => {
    expect(() => parseAlternatives({})).toThrow();
    expect(() => parseAlternatives([{ label: "x" }])).toThrow(/القسم/);
  });
  it("rejects unknown spec operators", () => {
    expect(() => parseAlternatives([{ categoryId: "c", specs: [{ key: "k", op: "like", value: "v" }] }])).toThrow();
  });
  it("keeps valid alternatives", () => {
    const alts = parseAlternatives([{ categoryId: "c", specs: [{ key: "k", op: "gte", value: 1, unit: "حصان" }] }]);
    expect(alts[0].specs![0].op).toBe("gte");
  });
});

describe("itemsForAlternative", () => {
  it("matches category or parent category, specs and brands; cheapest first, unlisted last", () => {
    const got = itemsForAlternative(
      { categoryId: "machines", specs: [{ key: "القدرة", op: "gte", value: "=requiredHp", unit: "حصان" }] },
      ctx, catalog,
    ).map((i) => i.id);
    expect(got).toEqual(["tr10", "it10b", "it10", "nolist"]);
  });

  it("brandIds is an OR filter", () => {
    const got = itemsForAlternative({ categoryId: "geared", brandIds: ["montanari", "akis"] }, ctx, catalog).map((i) => i.id);
    expect(got.sort()).toEqual(["it10", "tr10"]);
  });

  it("pinned items come first in given order and must still be in the catalogue", () => {
    const got = itemsForAlternative({ categoryId: "geared", pinnedItemIds: ["it10", "deleted-item"] }, ctx, catalog).map((i) => i.id);
    expect(got[0]).toBe("it10");
    expect(got).not.toContain("deleted-item");
  });

  it("coverage mode (ctx null) treats '=' values as wildcards and ignores when", () => {
    const got = itemsForAlternative(
      { categoryId: "geared", when: "machineType == 'GEARLESS'", specs: [{ key: "القدرة", op: "gte", value: "=requiredHp" }] },
      null, catalog,
    ).map((i) => i.id);
    expect(got).toHaveLength(5);
  });
});

describe("expandCandidates", () => {
  it("walks alternatives in order, de-duplicating", () => {
    const alts = [
      { categoryId: "geared", specs: [{ key: "المنشأ", op: "eq" as const, value: "=originAr(machineOriginPreference)" }, { key: "القدرة", op: "eq" as const, value: "=requiredHp" }] },
      { categoryId: "geared", specs: [{ key: "المنشأ", op: "eq" as const, value: "إيطالي" }, { key: "القدرة", op: "eq" as const, value: "=requiredHp" }] },
      { categoryId: "geared", specs: [{ key: "القدرة", op: "eq" as const, value: "=requiredHp" }] },
    ];
    expect(expandCandidates(alts, ctx, catalog)).toEqual(["tr10", "it10b", "it10"]);
  });

  it("skips an alternative whose when is false", () => {
    const alts = [{ categoryId: "geared", when: "machineType == 'GEARLESS'" }, { categoryId: "auto-doors" }];
    expect(expandCandidates(alts, ctx, catalog)).toEqual(["door"]);
  });

  it("skips (does not throw on) a broken when or a broken '=' value", () => {
    const alts = [
      { categoryId: "geared", when: "machineType ==" },
      { categoryId: "geared", specs: [{ key: "القدرة", op: "gte" as const, value: "=noSuchVar +" }] },
      { categoryId: "auto-doors" },
    ];
    expect(expandCandidates(alts, ctx, catalog)).toEqual(["door"]);
  });
});
```

- [ ] **Step 2: Run — FAIL** (`Cannot find module './alternatives'`).

Run: `cd backend && npx jest src/projects/bom/alternatives.spec.ts`

- [ ] **Step 3: Implement `alternatives.ts`**

```ts
import { Logger } from "@nestjs/common";
import { evaluateSafeExpression } from "../../common/safe-expression";
import { BomAlternative, CatalogItem, ResolvedSpecCondition, SpecCondition, SpecOp } from "./bom-types";
import { matchSpec } from "./spec-match";

const logger = new Logger("BomAlternatives");
const OPS: SpecOp[] = ["eq", "in", "gte", "lte"];

const isStrArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Validate admin input into typed alternatives. Throws Error(Arabic message). */
export function parseAlternatives(raw: unknown): BomAlternative[] {
  if (raw === null || raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error("البدائل لازم تكون قائمة");
  return raw.map((a: any, i: number) => {
    const n = i + 1;
    if (!a || typeof a !== "object") throw new Error(`البديل رقم ${n} غير صالح`);
    if (typeof a.categoryId !== "string" || !a.categoryId) throw new Error(`البديل رقم ${n}: القسم مطلوب`);
    if (a.when !== undefined && typeof a.when !== "string") throw new Error(`البديل رقم ${n}: الشرط لازم يكون نص`);
    if (a.brandIds !== undefined && !isStrArray(a.brandIds)) throw new Error(`البديل رقم ${n}: الماركات غير صالحة`);
    if (a.pinnedItemIds !== undefined && !isStrArray(a.pinnedItemIds)) throw new Error(`البديل رقم ${n}: الأصناف المثبتة غير صالحة`);
    let specs: SpecCondition[] | undefined;
    if (a.specs !== undefined) {
      if (!Array.isArray(a.specs)) throw new Error(`البديل رقم ${n}: المواصفات لازم تكون قائمة`);
      specs = a.specs.map((s: any) => {
        if (!s || typeof s.key !== "string" || !s.key) throw new Error(`البديل رقم ${n}: اسم المواصفة مطلوب`);
        if (!OPS.includes(s.op)) throw new Error(`البديل رقم ${n}: عملية المقارنة "${s.op}" غير معروفة`);
        const okVal = typeof s.value === "string" || typeof s.value === "number" || isStrArray(s.value);
        if (!okVal) throw new Error(`البديل رقم ${n}: قيمة المواصفة "${s.key}" غير صالحة`);
        if (s.unit !== undefined && typeof s.unit !== "string") throw new Error(`البديل رقم ${n}: الوحدة غير صالحة`);
        return { key: s.key, op: s.op, value: s.value, ...(s.unit ? { unit: s.unit } : {}) };
      });
    }
    return {
      ...(typeof a.label === "string" && a.label ? { label: a.label } : {}),
      ...(a.when ? { when: a.when } : {}),
      categoryId: a.categoryId,
      ...(a.brandIds?.length ? { brandIds: a.brandIds } : {}),
      ...(specs?.length ? { specs } : {}),
      ...(a.pinnedItemIds?.length ? { pinnedItemIds: a.pinnedItemIds } : {}),
    };
  });
}

/** Evaluate "=expr" values; ctx null → wildcard (undefined). Throws on a bad expression. */
function resolveCondition(cond: SpecCondition, ctx: Record<string, any> | null): ResolvedSpecCondition {
  if (typeof cond.value === "string" && cond.value.startsWith("=")) {
    if (ctx === null) return { ...cond, value: undefined };
    const v = evaluateSafeExpression(cond.value.slice(1), ctx);
    return { ...cond, value: v === undefined ? null : (v as any) };
  }
  return cond;
}

const byPriceThenName = (a: CatalogItem, b: CatalogItem) => {
  const pa = a.minSupplierPrice ?? Number.POSITIVE_INFINITY;
  const pb = b.minSupplierPrice ?? Number.POSITIVE_INFINITY;
  return pa !== pb ? pa - pb : a.name.localeCompare(b.name);
};

/** Catalogue items one alternative matches, pinned first. Throws on bad expressions. */
export function itemsForAlternative(
  alt: BomAlternative,
  ctx: Record<string, any> | null,
  catalog: CatalogItem[],
): CatalogItem[] {
  const conds = (alt.specs ?? []).map((c) => resolveCondition(c, ctx));
  const brands = alt.brandIds?.length ? new Set(alt.brandIds) : null;
  const inScope = (it: CatalogItem) =>
    (it.categoryId === alt.categoryId || it.categoryParentId === alt.categoryId) &&
    (!brands || (it.brandId !== null && brands.has(it.brandId))) &&
    conds.every((c) => matchSpec(it.specifications, c));

  const byId = new Map(catalog.map((it) => [it.id, it]));
  const pinned = (alt.pinnedItemIds ?? [])
    .map((id) => byId.get(id))
    .filter((it): it is CatalogItem => !!it);
  const pinnedIds = new Set(pinned.map((p) => p.id));
  const rest = catalog.filter((it) => !pinnedIds.has(it.id) && inScope(it)).sort(byPriceThenName);
  return [...pinned, ...rest];
}

/** Ordered, de-duplicated candidate ids for a project line. Bad alternatives are skipped. */
export function expandCandidates(
  alts: BomAlternative[],
  ctx: Record<string, any>,
  catalog: CatalogItem[],
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  alts.forEach((alt, i) => {
    try {
      if (alt.when && !evaluateSafeExpression(alt.when, ctx)) return;
      for (const it of itemsForAlternative(alt, ctx, catalog)) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          out.push(it.id);
        }
      }
    } catch (err) {
      logger.warn(`Skipping BOM alternative #${i + 1} (${alt.label ?? alt.categoryId}): ${(err as Error).message}`);
    }
  });
  return out;
}
```

- [ ] **Step 4: Run — PASS.** If `evaluateSafeExpression` returns `undefined` for an unknown identifier instead of throwing, the "broken '=' value" test still passes because `null` matches nothing; keep the test as written.

- [ ] **Step 5: Commit**
```bash
git add backend/src/projects/bom/alternatives.ts backend/src/projects/bom/alternatives.spec.ts
git commit -m "feat(bom): validate alternatives and expand ordered candidates from the catalogue

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Availability pick + BomResolverService

**Files:**
- Create: `backend/src/projects/bom/availability.ts`, `backend/src/projects/bom/bom-resolver.service.ts`
- Test: `backend/src/projects/bom/availability.spec.ts`
- Modify: `backend/src/projects/projects.module.ts` (provide + export `BomResolverService`)

**Interfaces:**
- Consumes: types (Task 2).
- Produces:
  - `lineCandidates(line: { itemId: string | null; candidateItemIds: unknown; customerPinned: boolean }): string[]`
  - `pickAvailable(candidateIds: string[], listings: ListingLite[], quantity: number): LinePick`
  - `ELIGIBLE_LISTING_WHERE` (Prisma where fragment)
  - `class BomResolverService { loadCatalog(): Promise<CatalogItem[]>; loadEligibleListings(itemIds: string[]): Promise<ListingLite[]>; resolveLines(lines: Array<{ id: string; quantity: number; itemId: string | null; candidateItemIds: unknown; customerPinned: boolean }>): Promise<Map<string, LinePick & { candidates: string[] }>> }`

- [ ] **Step 1: Write the failing tests**

```ts
import { lineCandidates, pickAvailable } from "./availability";

const L = (itemId: string, supplierId: string, stock: number, supplierPrice = 100) =>
  ({ itemId, supplierId, stock, supplierPrice, leadTimeDays: 3 });

describe("lineCandidates", () => {
  it("uses stored candidates when not pinned", () => {
    expect(lineCandidates({ itemId: "a", candidateItemIds: ["a", "b"], customerPinned: false })).toEqual(["a", "b"]);
  });
  it("customer pin wins over candidates", () => {
    expect(lineCandidates({ itemId: "x", candidateItemIds: ["a", "b"], customerPinned: true })).toEqual(["x"]);
  });
  it("legacy line without candidates falls back to itemId", () => {
    expect(lineCandidates({ itemId: "a", candidateItemIds: null, customerPinned: false })).toEqual(["a"]);
    expect(lineCandidates({ itemId: null, candidateItemIds: null, customerPinned: false })).toEqual([]);
  });
  it("ignores malformed stored JSON", () => {
    expect(lineCandidates({ itemId: "a", candidateItemIds: "oops", customerPinned: false })).toEqual(["a"]);
  });
});

describe("pickAvailable", () => {
  it("takes the first candidate with enough stock, cheapest listing", () => {
    const pick = pickAvailable(["a", "b"], [L("a", "s1", 1), L("b", "s2", 10, 90), L("b", "s3", 10, 80)], 4);
    expect(pick).toEqual({ itemId: "b", status: "AVAILABLE", supplierId: "s3" });
  });
  it("prefers earlier candidates even if pricier", () => {
    expect(pickAvailable(["a", "b"], [L("a", "s1", 5, 500), L("b", "s2", 5, 1)], 2).itemId).toBe("a");
  });
  it("falls back to first candidate with any listing → NEEDS_FOLLOW_UP", () => {
    expect(pickAvailable(["a", "b"], [L("b", "s2", 1)], 4)).toEqual({ itemId: "b", status: "NEEDS_FOLLOW_UP", supplierId: "s2" });
  });
  it("no listing at all → UNAVAILABLE keeping the first candidate", () => {
    expect(pickAvailable(["a", "b"], [], 1)).toEqual({ itemId: "a", status: "UNAVAILABLE" });
    expect(pickAvailable([], [], 1)).toEqual({ itemId: null, status: "UNAVAILABLE" });
  });
});
```

- [ ] **Step 2: Run — FAIL.** `cd backend && npx jest src/projects/bom/availability.spec.ts`

- [ ] **Step 3: Implement `availability.ts`**

```ts
import { LinePick, ListingLite } from "./bom-types";

/** Prisma filter for listings that may fulfil a BOM line (same rule as offers/public pricing). */
export const ELIGIBLE_LISTING_WHERE = {
  status: "ACTIVE" as const,
  supplier: { isActive: true, isVerified: true },
};

/** Ordered candidates for a stored BOM line. Customer pin and legacy rows → [itemId]. */
export function lineCandidates(line: {
  itemId: string | null;
  candidateItemIds: unknown;
  customerPinned: boolean;
}): string[] {
  const stored = Array.isArray(line.candidateItemIds)
    ? (line.candidateItemIds as unknown[]).filter((x): x is string => typeof x === "string")
    : [];
  if (line.customerPinned || stored.length === 0) return line.itemId ? [line.itemId] : [];
  return stored;
}

const cheapest = (ls: ListingLite[]) => ls.reduce((a, b) => (b.supplierPrice < a.supplierPrice ? b : a));

/** First candidate with full stock; else first with any listing; else unavailable. */
export function pickAvailable(candidateIds: string[], listings: ListingLite[], quantity: number): LinePick {
  const byItem = new Map<string, ListingLite[]>();
  for (const l of listings) {
    const arr = byItem.get(l.itemId) ?? [];
    arr.push(l);
    byItem.set(l.itemId, arr);
  }
  for (const id of candidateIds) {
    const full = (byItem.get(id) ?? []).filter((l) => l.stock >= quantity);
    if (full.length) return { itemId: id, status: "AVAILABLE", supplierId: cheapest(full).supplierId };
  }
  for (const id of candidateIds) {
    const any = byItem.get(id) ?? [];
    if (any.length) return { itemId: id, status: "NEEDS_FOLLOW_UP", supplierId: cheapest(any).supplierId };
  }
  return { itemId: candidateIds[0] ?? null, status: "UNAVAILABLE" };
}
```

- [ ] **Step 4: Run — PASS.**

- [ ] **Step 5: Implement `bom-resolver.service.ts`**

```ts
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { toNumber } from "../../common/money.util";
import { CatalogItem, LinePick, ListingLite } from "./bom-types";
import { ELIGIBLE_LISTING_WHERE, lineCandidates, pickAvailable } from "./availability";

/** Prisma-facing side of BOM resolution; the logic lives in the pure modules. */
@Injectable()
export class BomResolverService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every active catalogue item with its category parent and cheapest eligible price. */
  async loadCatalog(): Promise<CatalogItem[]> {
    const items = await this.prisma.item.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        categoryId: true,
        brandId: true,
        specifications: true,
        category: { select: { parentId: true } },
        supplierListings: { where: ELIGIBLE_LISTING_WHERE, select: { supplierPrice: true } },
      },
    });
    return items.map((it) => ({
      id: it.id,
      name: it.name,
      categoryId: it.categoryId,
      categoryParentId: it.category?.parentId ?? null,
      brandId: it.brandId ?? null,
      specifications: (it.specifications as Record<string, unknown> | null) ?? null,
      minSupplierPrice: it.supplierListings.length
        ? Math.min(...it.supplierListings.map((l) => toNumber(l.supplierPrice)))
        : null,
    }));
  }

  async loadEligibleListings(itemIds: string[]): Promise<ListingLite[]> {
    if (!itemIds.length) return [];
    const rows = await this.prisma.supplierListing.findMany({
      where: { ...ELIGIBLE_LISTING_WHERE, itemId: { in: itemIds }, item: { isActive: true } },
      select: { itemId: true, supplierId: true, stock: true, supplierPrice: true, leadTimeDays: true },
    });
    return rows.map((r) => ({ ...r, supplierPrice: toNumber(r.supplierPrice) }));
  }

  /** Current pick + status for each stored BOM line (one listings query). */
  async resolveLines(
    lines: Array<{ id: string; quantity: number; itemId: string | null; candidateItemIds: unknown; customerPinned: boolean }>,
  ): Promise<Map<string, LinePick & { candidates: string[] }>> {
    const cands = new Map(lines.map((l) => [l.id, lineCandidates(l)]));
    const listings = await this.loadEligibleListings([...new Set([...cands.values()].flat())]);
    const out = new Map<string, LinePick & { candidates: string[] }>();
    for (const l of lines) {
      const c = cands.get(l.id)!;
      out.set(l.id, { ...pickAvailable(c, listings, l.quantity), candidates: c });
    }
    return out;
  }
}
```

(Check `toNumber` exists in `src/common/money.util.ts` — it is imported by `offers.service.ts`, so it does.)

In `projects.module.ts` import `BomResolverService` from `./bom/bom-resolver.service`, add it to `providers` and `exports`.

- [ ] **Step 6: Typecheck + unit tests**

Run: `cd backend && npx tsc --noEmit -p tsconfig.json && npx jest src/projects/bom`
Expected: no errors, PASS.

- [ ] **Step 7: Commit**
```bash
git add backend/src/projects/bom/availability.ts backend/src/projects/bom/availability.spec.ts backend/src/projects/bom/bom-resolver.service.ts backend/src/projects/projects.module.ts
git commit -m "feat(bom): availability pick and resolver service

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Pattern CRUD accepts alternatives; generation stores candidates; customer pin

**Files:**
- Modify: `backend/src/projects/dto/create-bom-pattern.dto.ts`, `backend/src/projects/bom-patterns.service.ts`
- Modify: `backend/src/projects/dto/create-project.dto.ts` (`CreateProjectSpecificationDto`)
- Modify: `backend/src/projects/projects.service.ts` (`generateBomForProject`, `createSpecification`, the spec update in `update`, `updateBomItem`, `addBomItem`)
- Test: `backend/test/e2e/bom-alternatives.e2e-spec.ts` (new)

**Interfaces:**
- Consumes: `parseAlternatives`, `expandCandidates` (Task 4), `BomResolverService.loadCatalog/loadEligibleListings`, `pickAvailable` (Task 5), `buildFormulaContext` (Task 3).
- Produces: BOM lines with `candidateItemIds` and `itemId` = resolved pick; `customerPinned=true` after a manual item change. Pattern API accepts/returns `items[].alternatives`.

- [ ] **Step 1: Write the failing e2e test**

Create `backend/test/e2e/bom-alternatives.e2e-spec.ts`:
```ts
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createCategory, createItem, createListing } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * BOM alternatives (docs/superpowers/specs/2026-10-03-bom-alternatives-design.md):
 * criteria alternatives → stored candidates → availability pick, re-resolved
 * per supplier at offer time.
 */
describe('BOM alternatives (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let trader1: TestActor;
  let trader2: TestActor;
  let machines: { id: string };
  let geared: { id: string };
  let italian10: { id: string };
  let turkish10: { id: string };
  let italian7: { id: string };
  let patternId: string;

  const http = () => request(app.getHttpServer());

  const projectPayload = (over: Record<string, any> = {}) => ({
    name: 'Alt project',
    buildingsCount: 1,
    floorsPerBuilding: 6,
    elevatorsCount: 1,
    patternId,
    spec: {
      capacityKg: 630, speedMps: 1, stops: 6, doorType: 'AUTOMATIC',
      machineType: 'GEARED', machineOriginPreference: 'ITALY', controlType: 'PLC',
      ...over,
    },
  });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    trader1 = await createActor(app, 'TRADER');
    trader2 = await createActor(app, 'TRADER');
    await prisma.traderProfile.updateMany({ data: { isActive: true, isVerified: true } });

    machines = await createCategory(prisma, { slug: 'machines-and-traction' });
    geared = await createCategory(prisma, { slug: 'geared-machines', parentId: machines.id });
    italian10 = await createItem(prisma, { categoryId: geared.id, name: 'IT 10', specifications: { 'المنشأ': 'إيطالي', 'القدرة': '10 حصان' } });
    turkish10 = await createItem(prisma, { categoryId: geared.id, name: 'TR 10', specifications: { 'المنشأ': 'تركي', 'القدرة': '10 حصان' } });
    italian7 = await createItem(prisma, { categoryId: geared.id, name: 'IT 7.5', specifications: { 'المنشأ': 'إيطالي', 'القدرة': '7.5 حصان' } });

    const res = await http()
      .post(`${P}/bom-patterns`)
      .set(auth(admin))
      .send({
        name: 'Alt pattern',
        priority: 50,
        items: [{
          label: 'الماكينة',
          bomCategory: 'MACHINE',
          productRole: 'machine',
          quantityFormula: '1',
          unit: 'SET',
          alternatives: [
            { label: 'المنشأ المفضل', categoryId: geared.id, specs: [
              { key: 'المنشأ', op: 'eq', value: '=originAr(machineOriginPreference)' },
              { key: 'القدرة', op: 'eq', value: '=requiredHp', unit: 'حصان' } ] },
            { label: 'أي منشأ', categoryId: machines.id, specs: [
              { key: 'القدرة', op: 'eq', value: '=requiredHp', unit: 'حصان' } ] },
          ],
        }],
      })
      .expect(201);
    patternId = res.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const traderProfileId = async (t: TestActor) =>
    (await prisma.traderProfile.findFirstOrThrow({ where: { userId: t.user.id } })).id;

  it('round-trips alternatives on the pattern', async () => {
    const res = await http().get(`${P}/bom-patterns/${patternId}`).set(auth(admin)).expect(200);
    expect(res.body.items[0].alternatives).toHaveLength(2);
    expect(res.body.items[0].bomCategory).toBe('MACHINE');
  });

  it('rejects an alternative without a category', async () => {
    await http()
      .post(`${P}/bom-patterns`)
      .set(auth(admin))
      .send({ name: 'bad', items: [{ bomCategory: 'MACHINE', productRole: 'm', quantityFormula: '1', unit: 'SET', alternatives: [{ label: 'x' }] }] })
      .expect(400);
  });

  it('stores ordered candidates and picks the preferred-origin item', async () => {
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const line = await prisma.billOfMaterialItem.findFirstOrThrow({ where: { projectId: created.body.id } });
    expect(line.candidateItemIds).toEqual([italian10.id, turkish10.id]);
    expect(line.itemId).toBe(italian10.id); // nobody stocks anything → UNAVAILABLE keeps first
    expect(line.customerPinned).toBe(false);
  });

  it('picks the next alternative when the first has no stock', async () => {
    await createListing(prisma, { itemId: turkish10.id, supplierId: await traderProfileId(trader1), stock: 5 });
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const line = await prisma.billOfMaterialItem.findFirstOrThrow({ where: { projectId: created.body.id } });
    expect(line.itemId).toBe(turkish10.id);
  });

  it('uses shaft dimensions from the spec', async () => {
    const created = await http()
      .post(`${P}/projects`)
      .set(auth(customer))
      .send(projectPayload({ floorHeightM: 3.5, doorWidthCm: 90, pitDepthM: 1.5, overheadM: 4.2 }))
      .expect(201);
    const spec = await prisma.projectSpecification.findFirstOrThrow({ where: { projectId: created.body.id } });
    expect(spec.floorHeightM).toBe(3.5);
    expect(spec.doorWidthCm).toBe(90);
  });

  it('keeps a line with zero candidates instead of dropping it', async () => {
    const created = await http()
      .post(`${P}/projects`)
      .set(auth(customer))
      .send(projectPayload({ capacityKg: 1000 })) // requiredHp 15 — no such machine
      .expect(201);
    const lines = await prisma.billOfMaterialItem.findMany({ where: { projectId: created.body.id } });
    expect(lines).toHaveLength(1);
    expect(lines[0].itemId).toBeNull();
    expect(lines[0].candidateItemIds).toEqual([]);
  });

  it('marks the line customerPinned when the customer swaps the item', async () => {
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const line = await prisma.billOfMaterialItem.findFirstOrThrow({ where: { projectId: created.body.id } });
    await http()
      .put(`${P}/projects/${created.body.id}/bom-items/${line.id}`)
      .set(auth(customer))
      .send({ itemId: italian7.id })
      .expect(200);
    const after = await prisma.billOfMaterialItem.findUniqueOrThrow({ where: { id: line.id } });
    expect(after.itemId).toBe(italian7.id);
    expect(after.customerPinned).toBe(true);
  });
});
```
Notes for the implementer: check `TestActor` exposes `user.id` (see `test/helpers/auth.helper.ts`); if it is `userId`, adapt `traderProfileId`. The customer `PUT` may receive a sealed item token rather than a raw id — check `updateBomItem` in `projects.service.ts` (it resolves `newItemId` via `item-token.util.ts`); send whatever form the existing `bom-privacy.e2e-spec.ts` sends.

- [ ] **Step 2: Run — FAIL**

Run: `cd backend && npx jest --config ./test/jest-e2e.json test/e2e/bom-alternatives.e2e-spec.ts`
Expected: FAIL (alternatives not persisted; `candidateItemIds` null; 400 test returns 201).

- [ ] **Step 3: DTOs**

In `create-bom-pattern.dto.ts`, `CreateBomPatternItemDto`, after `attributesFormula` add:
```ts
  @ApiPropertyOptional({
    description:
      'Ordered OR alternatives. Example: [{ "label": "إيطالي", "categoryId": "uuid", "specs": [{ "key": "القدرة", "op": "gte", "value": "=requiredHp", "unit": "حصان" }] }]',
    type: Array,
  })
  @IsOptional()
  @IsArray()
  alternatives?: unknown[];
```
In `CreateBomPatternDto` add:
```ts
  @ApiPropertyOptional({ description: 'Coverage exclusions { categoryIds, itemIds }', type: Object })
  @IsOptional()
  coverageExclusions?: { categoryIds?: string[]; itemIds?: string[] };
```
In `create-project.dto.ts`, `CreateProjectSpecificationDto`, after `cabinType` add (imports `IsInt`, `IsNumber`, `Min`, `Max` from class-validator if missing):
```ts
  @ApiPropertyOptional({ description: 'Landing door clear width (cm), default 80', example: 80 })
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(300)
  doorWidthCm?: number;

  @ApiPropertyOptional({ description: 'Floor-to-floor height (m), default 3', example: 3 })
  @IsOptional()
  @IsNumber()
  @Min(2)
  @Max(10)
  floorHeightM?: number;

  @ApiPropertyOptional({ description: 'Pit depth (m), default 1.4', example: 1.4 })
  @IsOptional()
  @IsNumber()
  @Min(0.3)
  @Max(5)
  pitDepthM?: number;

  @ApiPropertyOptional({ description: 'Overhead / headroom (m), default 4', example: 4 })
  @IsOptional()
  @IsNumber()
  @Min(2)
  @Max(8)
  overheadM?: number;
```

- [ ] **Step 4: Pattern service persists alternatives**

In `bom-patterns.service.ts` import:
```ts
import { BadRequestException } from "@nestjs/common";
import { parseAlternatives } from "./bom/alternatives";
```
Add a private helper:
```ts
  private alternativesOf(item: { alternatives?: unknown }) {
    try {
      const alts = parseAlternatives(item.alternatives);
      return alts.length ? alts : null;
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
  }
```
In BOTH `create` (items.map) and `update` (createMany data map) add the field:
```ts
                  alternatives: this.alternativesOf(item) as any,
```
and in the pattern `data` of `create` and `update` add:
```ts
        ...(patternData.coverageExclusions !== undefined && {
          coverageExclusions: patternData.coverageExclusions as any,
        }),
```
Validate all items BEFORE the transaction in `update` (call `this.alternativesOf` on each in a first pass) so a 400 never leaves a half-written pattern.

- [ ] **Step 5: Spec fields persisted**

In `projects.service.ts` `createSpecification(...)` data and in the spec update block of `update(...)` (around the `capacityKg: spec.capacityKg,` lines), add:
```ts
        doorWidthCm: spec.doorWidthCm ?? null,
        floorHeightM: spec.floorHeightM ?? null,
        pitDepthM: spec.pitDepthM ?? null,
        overheadM: spec.overheadM ?? null,
```

- [ ] **Step 6: Generation uses alternatives**

In `projects.service.ts`:
- imports:
```ts
import { BomResolverService } from "./bom/bom-resolver.service";
import { expandCandidates, parseAlternatives } from "./bom/alternatives";
import { pickAvailable } from "./bom/availability";
```
- constructor: append `@Optional() private readonly bomResolverService?: BomResolverService` as the LAST parameter, and add a getter:
```ts
  private get bomResolver(): BomResolverService {
    return this.bomResolverService ?? new BomResolverService(this.prisma);
  }
```
- Replace the body of `generateBomForProject` from `const context = ...` to the end with:
```ts
    const context = this.buildFormulaContext(project, spec);
    const altsByItem = new Map<string, ReturnType<typeof parseAlternatives>>();
    for (const item of pattern.items) {
      try {
        altsByItem.set(item.id, parseAlternatives(item.alternatives));
      } catch {
        altsByItem.set(item.id, []); // stored data predates validation — treat as legacy
      }
    }
    const usesAlternatives = [...altsByItem.values()].some((a) => a.length > 0);
    const catalog = usesAlternatives ? await this.bomResolver.loadCatalog() : [];

    const drafts: {
      projectId: string;
      specId: string;
      category: BOMCategory;
      productRole: string;
      quantity: number;
      unit: BOMUnit;
      requiredAttributes?: Record<string, any>;
      itemId?: string | null;
      candidateItemIds?: string[] | null;
    }[] = [];

    const ordered = [...pattern.items].sort((a: any, b: any) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    for (const item of ordered) {
      const quantity = this.evaluateQuantityFormula(item.quantityFormula, context);
      if (!quantity || quantity <= 0) continue;

      const requiredAttributes: Record<string, any> = {
        ...((item.requiredAttributes as Record<string, any>) || {}),
        ...this.evaluateAttributesFormula(item.attributesFormula as any, context),
      };
      const alts = altsByItem.get(item.id) ?? [];
      const base = {
        projectId: project.id,
        specId: spec.id,
        category: item.bomCategory,
        productRole: item.label || item.productRole,
        quantity,
        unit: item.unit,
        requiredAttributes,
      };

      if (alts.length) {
        drafts.push({ ...base, candidateItemIds: expandCandidates(alts, context, catalog) });
      } else {
        drafts.push({ ...base, itemId: this.resolveItemFromRules(item.itemSelectionRules as any, context) });
      }
    }

    if (!drafts.length) return;

    // One listings query for every candidate, then pick per line.
    const allCandidates = [...new Set(drafts.flatMap((d) => d.candidateItemIds ?? []))];
    const listings = await this.bomResolver.loadEligibleListings(allCandidates);
    for (const d of drafts) {
      if (d.candidateItemIds) {
        d.itemId = pickAvailable(d.candidateItemIds, listings, d.quantity).itemId;
      }
    }

    await this.prisma.billOfMaterialItem.createMany({
      data: drafts.map((d) => ({
        ...d,
        candidateItemIds: (d.candidateItemIds ?? undefined) as any,
        itemId: d.itemId ?? null,
      })),
    });
```
(The old code ignored `sortOrder`; sorting now makes the BOM read in pattern order. The old `if (!bomItems.length) return;` is preserved as `if (!drafts.length) return;`.)

- [ ] **Step 7: Customer/admin pin**

In `updateBomItem` change the update data spread:
```ts
          ...(newItemId && { itemId: newItemId, customerPinned: true }),
```
In `addBomItem`, where the `billOfMaterialItem.create` data sets `itemId`, add `customerPinned: true` when an item id is supplied (a hand-added line has no alternatives).

- [ ] **Step 8: Run e2e + unit — PASS**

Run:
```bash
cd backend && npx jest --config ./test/jest-e2e.json test/e2e/bom-alternatives.e2e-spec.ts test/e2e/bom-patterns.e2e-spec.ts test/e2e/projects.e2e-spec.ts test/e2e/bom-privacy.e2e-spec.ts && npx jest src/projects
```
Expected: PASS. (Legacy path unchanged → existing suites stay green.)

- [ ] **Step 9: Commit**
```bash
git add backend/src/projects/dto/create-bom-pattern.dto.ts backend/src/projects/bom-patterns.service.ts backend/src/projects/dto/create-project.dto.ts backend/src/projects/projects.service.ts backend/test/e2e/bom-alternatives.e2e-spec.ts
git commit -m "feat(bom): generate BOM lines from pattern alternatives with availability pick

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Offers resolve candidates per supplier

**Files:**
- Modify: `backend/src/projects/offers.service.ts` (the `for (const bomItem of bomItems)` loop, ~lines 135-195)
- Test: append to `backend/test/e2e/bom-alternatives.e2e-spec.ts`

**Interfaces:**
- Consumes: `lineCandidates`, `ELIGIBLE_LISTING_WHERE` (Task 5).
- Produces: offer lines whose `itemId` is the supplier's best-ranked candidate.

- [ ] **Step 1: Add failing e2e tests** (inside the same `describe`, after the existing tests)

```ts
  describe('offers', () => {
    const confirmAndOffers = async (projectId: string) => {
      await http().post(`${P}/projects/${projectId}/confirm-bom`).set(auth(customer)).expect(201);
      const res = await http().get(`${P}/admin/projects/${projectId}`).set(auth(admin)).expect(200);
      return res.body.offers ?? res.body.project?.offers ?? [];
    };

    it('a supplier stocking only the alternative wins a SINGLE offer with that item', async () => {
      await prisma.supplierListing.deleteMany({});
      const t2 = await traderProfileId(trader2);
      await createListing(prisma, { itemId: turkish10.id, supplierId: t2, stock: 5, supplierPrice: 90000 });
      const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
      // add stock for the preferred item AFTER generation so the stored pick is turkish10
      // and offers must still rank by candidate order per supplier
      const offers = await confirmAndOffers(created.body.id);
      expect(offers).toHaveLength(1);
      expect(offers[0].type).toBe('SINGLE');
      expect(offers[0].items[0].itemId).toBe(turkish10.id);
    });

    it('per supplier, the earlier candidate wins over a cheaper later one', async () => {
      await prisma.supplierListing.deleteMany({});
      const t1 = await traderProfileId(trader1);
      await createListing(prisma, { itemId: italian10.id, supplierId: t1, stock: 5, supplierPrice: 140000 });
      await createListing(prisma, { itemId: turkish10.id, supplierId: t1, stock: 5, supplierPrice: 85000 });
      const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
      const offers = await confirmAndOffers(created.body.id);
      expect(offers[0].items[0].itemId).toBe(italian10.id);
    });

    it('a customer-pinned item is the only one offered', async () => {
      await prisma.supplierListing.deleteMany({});
      const t1 = await traderProfileId(trader1);
      await createListing(prisma, { itemId: italian10.id, supplierId: t1, stock: 5 });
      const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
      const line = await prisma.billOfMaterialItem.findFirstOrThrow({ where: { projectId: created.body.id } });
      await prisma.billOfMaterialItem.update({ where: { id: line.id }, data: { itemId: italian7.id, customerPinned: true } });
      const offers = await confirmAndOffers(created.body.id);
      expect(offers).toHaveLength(0); // nobody stocks italian7; italian10 must NOT be substituted
    });

    it('a deactivated candidate is never offered', async () => {
      await prisma.supplierListing.deleteMany({});
      const t1 = await traderProfileId(trader1);
      await createListing(prisma, { itemId: italian10.id, supplierId: t1, stock: 5 });
      await createListing(prisma, { itemId: turkish10.id, supplierId: t1, stock: 5 });
      const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
      await prisma.item.update({ where: { id: italian10.id }, data: { isActive: false } });
      try {
        const offers = await confirmAndOffers(created.body.id);
        expect(offers[0].items[0].itemId).toBe(turkish10.id);
      } finally {
        await prisma.item.update({ where: { id: italian10.id }, data: { isActive: true } });
      }
    });
  });
```
Implementer note: `confirm-bom` generates offers internally (see the comment in `bom-privacy.e2e-spec.ts` "Confirming the BOM generates offers internally"). Read how that suite fetches offers back via the admin route and use the same path/shape in `confirmAndOffers`.

- [ ] **Step 2: Run — FAIL** (offers use only `bomItem.itemId`).

- [ ] **Step 3: Replace the per-BOM-item listing loop in `offers.service.ts`**

Add import:
```ts
import { ELIGIBLE_LISTING_WHERE, lineCandidates } from "./bom/availability";
```
Replace from `// For each BOM item, find suppliers who have it in stock` through the end of that `for (const bomItem of bomItems) { ... }` loop with:
```ts
    // Each line may be fulfilled by any of its ordered candidates
    // (pattern alternatives). Per supplier, the earliest candidate that
    // supplier stocks in full wins; ties on the same candidate go to the
    // cheaper listing. Customer-pinned lines have exactly one candidate.
    const candidatesByLine = new Map(bomItems.map((b) => [b.id, lineCandidates(b as any)]));
    const allCandidateIds = [...new Set([...candidatesByLine.values()].flat())];
    const allListings = allCandidateIds.length
      ? await this.prisma.supplierListing.findMany({
          where: { ...ELIGIBLE_LISTING_WHERE, itemId: { in: allCandidateIds }, item: { isActive: true } },
          include: { supplier: true },
        })
      : [];

    const rankOf = new Map<string, number>(); // `${bomItemId}:${supplierId}` → candidate rank

    for (const bomItem of bomItems) {
      const candidates = candidatesByLine.get(bomItem.id) ?? [];
      if (!candidates.length) continue;

      const supplierListings = allListings.filter(
        (l) => candidates.includes(l.itemId) && l.stock >= bomItem.quantity,
      );

      for (const listing of supplierListings) {
        const supplierId = listing.supplierId;
        const rank = candidates.indexOf(listing.itemId);
        const existing = supplierMap.get(supplierId) || { items: [] };
        const existingIndex = existing.items.findIndex((i) => i.bomItemId === bomItem.id);

        const supplierUnitPrice = toDecimal(listing.supplierPrice);
        const markedUpUnitPrice = round2(supplierUnitPrice.mul(1 + platformCommissionRate));

        const candidateItem = {
          bomItemId: bomItem.id,
          itemId: listing.itemId,
          quantity: bomItem.quantity,
          unitPrice: toNumber(markedUpUnitPrice),
          supplierUnitPrice: toNumber(supplierUnitPrice),
          totalPrice: toNumber(round2(markedUpUnitPrice.mul(bomItem.quantity))),
          supplierTotalPrice: toNumber(round2(supplierUnitPrice.mul(bomItem.quantity))),
          leadTimeDays: listing.leadTimeDays,
          stock: listing.stock,
        };

        const key = `${bomItem.id}:${supplierId}`;
        if (existingIndex === -1) {
          existing.items.push(candidateItem);
          rankOf.set(key, rank);
        } else {
          const prevRank = rankOf.get(key)!;
          const better =
            rank < prevRank ||
            (rank === prevRank &&
              toDecimal(existing.items[existingIndex].supplierUnitPrice).gt(listing.supplierPrice));
          if (better) {
            existing.items[existingIndex] = candidateItem;
            rankOf.set(key, rank);
          }
        }

        supplierMap.set(supplierId, existing);
      }
    }
```
Keep the earlier `itemsWithoutItemId` guard unchanged: a line with neither `itemId` nor candidates still blocks offers with the existing Arabic message.

- [ ] **Step 4: Run — PASS**

```bash
cd backend && npx jest --config ./test/jest-e2e.json test/e2e/bom-alternatives.e2e-spec.ts test/e2e/projects.e2e-spec.ts test/e2e/project-quotes.e2e-spec.ts test/e2e/bom-privacy.e2e-spec.ts test/e2e/commission.e2e-spec.ts && npx jest src/projects
```

- [ ] **Step 5: Commit**
```bash
git add backend/src/projects/offers.service.ts backend/test/e2e/bom-alternatives.e2e-spec.ts
git commit -m "feat(bom): offers pick each supplier's best-ranked candidate per line

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Matching service uses candidates (drop dead slug map)

**Files:**
- Modify: `backend/src/projects/matching.service.ts`
- Test: `backend/src/projects/matching.service.spec.ts` (new)

**Interfaces:**
- Consumes: `lineCandidates`, `ELIGIBLE_LISTING_WHERE` (Task 5).
- Produces: `matchItemsToBomItem(bomItemId): Promise<Array<{ item; score: number }>>` — same shape as before; `score = 100 - rank` (candidate order), only items with an eligible in-stock listing.

- [ ] **Step 1: Write failing unit test**

```ts
import { MatchingService } from "./matching.service";

describe("MatchingService.matchItemsToBomItem", () => {
  const prisma: any = {
    billOfMaterialItem: { findUnique: jest.fn() },
    item: { findMany: jest.fn() },
  };
  const service = new MatchingService(prisma);

  it("returns candidates in stored order, scored by rank", async () => {
    prisma.billOfMaterialItem.findUnique.mockResolvedValue({
      id: "l1", quantity: 1, itemId: "b", candidateItemIds: ["b", "a"], customerPinned: false,
    });
    prisma.item.findMany.mockResolvedValue([{ id: "a", supplierListings: [{}] }, { id: "b", supplierListings: [{}] }]);
    const out = await service.matchItemsToBomItem("l1");
    expect(out.map((c) => c.item.id)).toEqual(["b", "a"]);
    expect(out[0].score).toBeGreaterThan(out[1].score);
    expect(prisma.item.findMany.mock.calls[0][0].where.id).toEqual({ in: ["b", "a"] });
  });

  it("returns [] for a line with no candidates", async () => {
    prisma.billOfMaterialItem.findUnique.mockResolvedValue({ id: "l2", quantity: 1, itemId: null, candidateItemIds: null, customerPinned: false });
    expect(await service.matchItemsToBomItem("l2")).toEqual([]);
  });
});
```

- [ ] **Step 2: Run — FAIL.** `cd backend && npx jest src/projects/matching.service.spec.ts`

- [ ] **Step 3: Rewrite `matchItemsToBomItem`; delete `BOM_CATEGORY_SLUGS` and `calculateScore`**

```ts
  /**
   * Candidate catalogue items for one BOM line, in the line's candidate order
   * (pattern alternatives, or the customer's pinned item). Only items with an
   * eligible in-stock listing are returned. Score = 100 - rank, kept for the
   * existing { item, score } consumers.
   */
  async matchItemsToBomItem(bomItemId: string) {
    const bomItem = await this.prisma.billOfMaterialItem.findUnique({ where: { id: bomItemId } });
    if (!bomItem) return [];
    const candidates = lineCandidates(bomItem as any);
    if (!candidates.length) return [];

    const items = await this.prisma.item.findMany({
      where: {
        id: { in: candidates },
        isActive: true,
        supplierListings: { some: { ...ELIGIBLE_LISTING_WHERE, stock: { gt: 0 } } },
      },
      include: {
        category: { include: { parent: true } },
        supplierListings: {
          where: { ...ELIGIBLE_LISTING_WHERE, stock: { gt: 0 } },
          include: { supplier: true },
        },
      },
    });

    const rank = new Map(candidates.map((id, i) => [id, i]));
    return items
      .map((item) => ({ item, score: 100 - (rank.get(item.id) ?? 99) }))
      .sort((a, b) => b.score - a.score);
  }
```
Add `import { ELIGIBLE_LISTING_WHERE, lineCandidates } from "./bom/availability";`, remove the unused `BOMCategory`/`Item` imports if `checkTraderHasAllItems` no longer needs them (keep `BillOfMaterialItem`). Leave `checkTraderHasAllItems` untouched.

- [ ] **Step 4: Run — PASS** (`npx jest src/projects` — the mocked `projects.service.spec.ts` uses `matchItemsToBomItem` as a jest.fn so is unaffected).

- [ ] **Step 5: Commit**
```bash
git add backend/src/projects/matching.service.ts backend/src/projects/matching.service.spec.ts
git commit -m "fix(bom): matching uses line candidates; drop slug map dead since the July taxonomy

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Coverage computation + admin endpoints

**Files:**
- Create: `backend/src/projects/bom/coverage.ts`, `backend/src/projects/bom/coverage.spec.ts`
- Modify: `backend/src/projects/bom-patterns.service.ts`, `backend/src/projects/bom-patterns.controller.ts`
- Test: append to `backend/test/e2e/bom-alternatives.e2e-spec.ts`

**Interfaces:**
- Consumes: `itemsForAlternative`, `parseAlternatives` (Task 4), `BomResolverService.loadCatalog` (Task 5).
- Produces:
  - `computeCoverage(input: CoverageInput): CoverageReport` with
```ts
export interface CoverageInput {
  pattern: { id: string; name: string; coverageExclusions: unknown; items: Array<{ id: string; label: string | null; productRole: string; alternatives: unknown }> };
  catalog: CatalogItem[];
  categories: Array<{ id: string; name: string; nameAr: string | null; parentId: string | null }>;
}
export interface CoverageReport {
  patternId: string;
  patternName: string;
  totals: { activeItems: number; covered: number; excluded: number; uncovered: number; coveredPct: number };
  uncovered: Array<{ categoryId: string; categoryName: string; items: Array<{ id: string; name: string }> }>;
  deadAlternatives: Array<{ lineId: string; lineLabel: string; index: number; label: string }>;
  unsuppliedLines: Array<{ lineId: string; lineLabel: string }>;
  exclusions: { categoryIds: string[]; itemIds: string[] };
}
```
  - HTTP (admin): `GET /bom-patterns/coverage?patternId=` → `CoverageReport`; `PUT /bom-patterns/:id/exclusions` body `{ categoryIds: string[]; itemIds: string[] }` → `CoverageReport`; `POST /bom-patterns/preview-alternative` body `{ alternative: BomAlternative }` → `{ matchCount: number; suppliedCount: number; sample: Array<{ id: string; name: string }> }`.

- [ ] **Step 1: Failing unit test `coverage.spec.ts`**

```ts
import { computeCoverage } from "./coverage";
import { CatalogItem } from "./bom-types";

const it_ = (id: string, categoryId: string, parent: string | null, price: number | null = 10, specs: any = null): CatalogItem =>
  ({ id, name: id, categoryId, categoryParentId: parent, brandId: null, specifications: specs, minSupplierPrice: price });

const categories = [
  { id: "machines", name: "Machines", nameAr: "الماكينات", parentId: null },
  { id: "geared", name: "Geared", nameAr: "ماكينات جير", parentId: "machines" },
  { id: "contactors", name: "Contactors", nameAr: "كونتاكتورات", parentId: null },
  { id: "doors", name: "Doors", nameAr: "الأبواب", parentId: null },
];

describe("computeCoverage", () => {
  const catalog = [
    it_("m1", "geared", "machines", 10, { "القدرة": "10 حصان" }),
    it_("m2", "geared", "machines", null, { "القدرة": "12 حصان" }),
    it_("c1", "contactors", null),
    it_("d1", "doors", null),
  ];
  const pattern = {
    id: "p", name: "P",
    coverageExclusions: { categoryIds: ["contactors"], itemIds: [] },
    items: [
      { id: "L1", label: "الماكينة", productRole: "machine", alternatives: [
        { categoryId: "machines", specs: [{ key: "القدرة", op: "gte", value: "=requiredHp" }] },
        { label: "ميت", categoryId: "no-such-category" },
      ] },
      { id: "L2", label: "ماكينة 12", productRole: "m12", alternatives: [
        { categoryId: "geared", specs: [{ key: "القدرة", op: "eq", value: "12 حصان" }] },
      ] },
    ],
  };

  const report = computeCoverage({ pattern, catalog, categories });

  it("covers via category/parent with expression specs as wildcards", () => {
    expect(report.totals.covered).toBe(2);
  });
  it("excluded categories are not listed as uncovered", () => {
    expect(report.totals.excluded).toBe(1);
    expect(report.uncovered).toEqual([{ categoryId: "doors", categoryName: "الأبواب", items: [{ id: "d1", name: "d1" }] }]);
    expect(report.totals.coveredPct).toBe(67); // 2 / (4 - 1)
  });
  it("reports dead alternatives and unsupplied lines", () => {
    expect(report.deadAlternatives).toEqual([{ lineId: "L1", lineLabel: "الماكينة", index: 1, label: "ميت" }]);
    expect(report.unsuppliedLines).toEqual([{ lineId: "L2", lineLabel: "ماكينة 12" }]);
  });
  it("treats a pattern with malformed alternatives JSON as no alternatives", () => {
    const r = computeCoverage({ pattern: { ...pattern, items: [{ id: "X", label: null, productRole: "x", alternatives: "garbage" }] }, catalog, categories });
    expect(r.totals.covered).toBe(0);
  });
});
```

- [ ] **Step 2: Run — FAIL.**

- [ ] **Step 3: Implement `coverage.ts`**

```ts
import { itemsForAlternative, parseAlternatives } from "./alternatives";
import { BomAlternative, CatalogItem } from "./bom-types";

export interface CoverageInput {
  pattern: { id: string; name: string; coverageExclusions: unknown; items: Array<{ id: string; label: string | null; productRole: string; alternatives: unknown }> };
  catalog: CatalogItem[];
  categories: Array<{ id: string; name: string; nameAr: string | null; parentId: string | null }>;
}

export interface CoverageReport {
  patternId: string;
  patternName: string;
  totals: { activeItems: number; covered: number; excluded: number; uncovered: number; coveredPct: number };
  uncovered: Array<{ categoryId: string; categoryName: string; items: Array<{ id: string; name: string }> }>;
  deadAlternatives: Array<{ lineId: string; lineLabel: string; index: number; label: string }>;
  unsuppliedLines: Array<{ lineId: string; lineLabel: string }>;
  exclusions: { categoryIds: string[]; itemIds: string[] };
}

export function normalizeExclusions(raw: unknown): { categoryIds: string[]; itemIds: string[] } {
  const r = (raw && typeof raw === "object" ? raw : {}) as any;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return { categoryIds: strs(r.categoryIds), itemIds: strs(r.itemIds) };
}

const safeAlts = (raw: unknown): BomAlternative[] => {
  try {
    return parseAlternatives(raw);
  } catch {
    return [];
  }
};

/** Static coverage: `when` ignored, "=" spec values are wildcards. */
export function computeCoverage({ pattern, catalog, categories }: CoverageInput): CoverageReport {
  const exclusions = normalizeExclusions(pattern.coverageExclusions);
  const exCats = new Set(exclusions.categoryIds);
  const exItems = new Set(exclusions.itemIds);
  const catName = new Map(categories.map((c) => [c.id, c.nameAr || c.name]));

  const covered = new Set<string>();
  const deadAlternatives: CoverageReport["deadAlternatives"] = [];
  const unsuppliedLines: CoverageReport["unsuppliedLines"] = [];

  for (const line of pattern.items) {
    const lineLabel = line.label || line.productRole;
    const alts = safeAlts(line.alternatives);
    if (!alts.length) continue;
    let lineSupplied = false;
    alts.forEach((alt, index) => {
      const matched = itemsForAlternative(alt, null, catalog);
      if (!matched.length) {
        deadAlternatives.push({ lineId: line.id, lineLabel, index, label: alt.label ?? `بديل ${index + 1}` });
      }
      for (const m of matched) {
        covered.add(m.id);
        if (m.minSupplierPrice !== null) lineSupplied = true;
      }
    });
    if (!lineSupplied) unsuppliedLines.push({ lineId: line.id, lineLabel });
  }

  const isExcluded = (it: CatalogItem) =>
    exItems.has(it.id) || exCats.has(it.categoryId) || (it.categoryParentId !== null && exCats.has(it.categoryParentId));

  const groups = new Map<string, Array<{ id: string; name: string }>>();
  let excluded = 0;
  for (const it of catalog) {
    if (covered.has(it.id)) continue;
    if (isExcluded(it)) {
      excluded++;
      continue;
    }
    const arr = groups.get(it.categoryId) ?? [];
    arr.push({ id: it.id, name: it.name });
    groups.set(it.categoryId, arr);
  }

  const uncovered = [...groups.entries()]
    .map(([categoryId, items]) => ({ categoryId, categoryName: catName.get(categoryId) ?? categoryId, items }))
    .sort((a, b) => b.items.length - a.items.length);
  const uncoveredCount = uncovered.reduce((s, g) => s + g.items.length, 0);
  const denominator = catalog.length - excluded;

  return {
    patternId: pattern.id,
    patternName: pattern.name,
    totals: {
      activeItems: catalog.length,
      covered: covered.size,
      excluded,
      uncovered: uncoveredCount,
      coveredPct: denominator > 0 ? Math.round((covered.size / denominator) * 100) : 100,
    },
    uncovered,
    deadAlternatives,
    unsuppliedLines,
    exclusions,
  };
}
```

- [ ] **Step 4: Run unit — PASS.**

- [ ] **Step 5: Add failing e2e tests** (append to `bom-alternatives.e2e-spec.ts`)

```ts
  describe('coverage', () => {
    it('reports coverage for the highest-priority active pattern by default', async () => {
      const doors = await createCategory(prisma, { slug: 'doors-cov' });
      await createItem(prisma, { categoryId: doors.id, name: 'Uncovered door' });
      const res = await http().get(`${P}/bom-patterns/coverage`).set(auth(admin)).expect(200);
      expect(res.body.patternId).toBe(patternId);
      const doorGroup = res.body.uncovered.find((g: any) => g.categoryId === doors.id);
      expect(doorGroup.items[0].name).toBe('Uncovered door');
    });

    it('exclusions persist and remove the group from uncovered', async () => {
      const res0 = await http().get(`${P}/bom-patterns/coverage?patternId=${patternId}`).set(auth(admin)).expect(200);
      const cat = res0.body.uncovered[0].categoryId;
      const res = await http()
        .put(`${P}/bom-patterns/${patternId}/exclusions`)
        .set(auth(admin))
        .send({ categoryIds: [cat], itemIds: [] })
        .expect(200);
      expect(res.body.uncovered.find((g: any) => g.categoryId === cat)).toBeUndefined();
      expect(res.body.exclusions.categoryIds).toEqual([cat]);
    });

    it('previews an alternative', async () => {
      const res = await http()
        .post(`${P}/bom-patterns/preview-alternative`)
        .set(auth(admin))
        .send({ alternative: { categoryId: geared.id, specs: [{ key: 'المنشأ', op: 'eq', value: 'إيطالي' }] } })
        .expect(201);
      expect(res.body.matchCount).toBe(2);
    });

    it('is admin-only', async () => {
      await http().get(`${P}/bom-patterns/coverage`).set(auth(customer)).expect(403);
    });
  });
```

- [ ] **Step 6: Service + controller**

`bom-patterns.service.ts` — inject the resolver and add methods (import `BomResolverService`, `computeCoverage`, `normalizeExclusions`, `itemsForAlternative`, `parseAlternatives`):
```ts
  constructor(
    private readonly prisma: PrismaService,
    private readonly bomResolver: BomResolverService,
  ) {}

  private async defaultPatternId(): Promise<string> {
    const p = await this.prisma.bomPattern.findFirst({
      where: { isActive: true },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      select: { id: true },
    });
    if (!p) throw new NotFoundException("لا يوجد قالب قائمة مواد نشط");
    return p.id;
  }

  async coverage(patternId?: string) {
    const id = patternId || (await this.defaultPatternId());
    const pattern = await this.findOne(id);
    const [catalog, categories] = await Promise.all([
      this.bomResolver.loadCatalog(),
      this.prisma.category.findMany({ select: { id: true, name: true, nameAr: true, parentId: true } }),
    ]);
    return computeCoverage({ pattern: pattern as any, catalog, categories });
  }

  async setExclusions(id: string, body: unknown) {
    await this.findOne(id);
    await this.prisma.bomPattern.update({
      where: { id },
      data: { coverageExclusions: normalizeExclusions(body) as any },
    });
    return this.coverage(id);
  }

  async previewAlternative(raw: unknown) {
    let alt;
    try {
      [alt] = parseAlternatives([raw]);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
    const matched = itemsForAlternative(alt, null, await this.bomResolver.loadCatalog());
    return {
      matchCount: matched.length,
      suppliedCount: matched.filter((m) => m.minSupplierPrice !== null).length,
      sample: matched.slice(0, 10).map((m) => ({ id: m.id, name: m.name })),
    };
  }
```
`bom-patterns.controller.ts` — add (import `Put`, `Query`); **declare these BEFORE `@Get(':id')`** so `coverage` is not captured as an id:
```ts
  @Get('coverage')
  @ApiOperation({ summary: 'Catalogue coverage of a BOM pattern (Admin only)' })
  coverage(@Query('patternId') patternId?: string) {
    return this.bomPatternsService.coverage(patternId);
  }

  @Post('preview-alternative')
  @ApiOperation({ summary: 'Preview which items one alternative matches (Admin only)' })
  previewAlternative(@Body() body: { alternative: unknown }) {
    return this.bomPatternsService.previewAlternative(body?.alternative);
  }

  @Put(':id/exclusions')
  @ApiOperation({ summary: 'Replace coverage exclusions of a BOM pattern (Admin only)' })
  setExclusions(@Param('id') id: string, @Body() body: { categoryIds?: string[]; itemIds?: string[] }) {
    return this.bomPatternsService.setExclusions(id, body);
  }
```
If the global ValidationPipe uses `whitelist: true, forbidNonWhitelisted: true`, plain-object bodies typed inline are rejected — in that case create `dto/coverage.dto.ts` with `class SetExclusionsDto { @IsArray() @IsString({each:true}) categoryIds: string[]; @IsArray() @IsString({each:true}) itemIds: string[]; }` and `class PreviewAlternativeDto { @IsObject() alternative: Record<string, unknown>; }` and use them. Check `src/main.ts` ValidationPipe options first.

- [ ] **Step 7: Run — PASS**

```bash
cd backend && npx jest src/projects && npx jest --config ./test/jest-e2e.json test/e2e/bom-alternatives.e2e-spec.ts test/e2e/bom-patterns.e2e-spec.ts
```

- [ ] **Step 8: Commit**
```bash
git add backend/src/projects/bom/coverage.ts backend/src/projects/bom/coverage.spec.ts backend/src/projects/bom-patterns.service.ts backend/src/projects/bom-patterns.controller.ts backend/test/e2e/bom-alternatives.e2e-spec.ts
git add backend/src/projects/dto/coverage.dto.ts 2>/dev/null || true
git commit -m "feat(bom): coverage report, exclusions and alternative preview endpoints

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Admin project detail shows candidates + status

**Files:**
- Modify: `backend/src/admin/admin-projects.service.ts` (`getProjectDetails`)
- Modify: `frontend-admin/app/dashboard/projects/[id]/page.tsx`, `frontend-admin/lib/types/index.ts`
- Test: append to `backend/test/e2e/bom-alternatives.e2e-spec.ts`

**Interfaces:**
- Consumes: `BomResolverService.resolveLines` (Task 5).
- Produces: each `bomItems[]` entry in `GET /admin/projects/:id` gains `resolution: { itemId: string | null; status: 'AVAILABLE' | 'NEEDS_FOLLOW_UP' | 'UNAVAILABLE'; candidates: Array<{ id: string; name: string }> }`.

- [ ] **Step 1: Failing e2e**

```ts
  it('admin project detail exposes candidates and status per line', async () => {
    await prisma.supplierListing.deleteMany({});
    await createListing(prisma, { itemId: turkish10.id, supplierId: await traderProfileId(trader1), stock: 5 });
    const created = await http().post(`${P}/projects`).set(auth(customer)).send(projectPayload()).expect(201);
    const res = await http().get(`${P}/admin/projects/${created.body.id}`).set(auth(admin)).expect(200);
    const line = (res.body.bomItems ?? res.body.project?.bomItems)[0];
    expect(line.resolution.status).toBe('AVAILABLE');
    expect(line.resolution.itemId).toBe(turkish10.id);
    expect(line.resolution.candidates.map((c: any) => c.id)).toEqual([italian10.id, turkish10.id]);
  });
```

- [ ] **Step 2: Run — FAIL.**

- [ ] **Step 3: Implement** — `AdminProjectsService` constructor gains `private readonly bomResolver: BomResolverService` (AdminModule already imports ProjectsModule, which exports it). In `getProjectDetails`, after the project is loaded and before building the return object:
```ts
    const resolutions = await this.bomResolver.resolveLines(project.bomItems as any);
    const candidateIds = [...new Set([...resolutions.values()].flatMap((r) => r.candidates))];
    const names = new Map(
      (await this.prisma.item.findMany({ where: { id: { in: candidateIds } }, select: { id: true, name: true } }))
        .map((i) => [i.id, i.name]),
    );
    const bomItems = project.bomItems.map((b) => {
      const r = resolutions.get(b.id)!;
      return {
        ...b,
        resolution: {
          itemId: r.itemId,
          status: r.status,
          candidates: r.candidates.map((id) => ({ id, name: names.get(id) ?? id })),
        },
      };
    });
```
and return `bomItems` in place of `project.bomItems` (line ~416). Admin payloads are never masked, so supplier-free candidate names are fine.

Admin type in `frontend-admin/lib/types/index.ts` — add:
```ts
export type BomLineStatus = "AVAILABLE" | "NEEDS_FOLLOW_UP" | "UNAVAILABLE";
export interface BomLineResolution {
  itemId: string | null;
  status: BomLineStatus;
  candidates: Array<{ id: string; name: string }>;
}
```
In `frontend-admin/app/dashboard/projects/[id]/page.tsx`, in the BOM table row renderer (search for where `bomItems` are mapped), add a cell after the item name:
```tsx
{line.resolution && (
  <div className="space-y-1">
    <Badge
      variant={line.resolution.status === "AVAILABLE" ? "default" : line.resolution.status === "NEEDS_FOLLOW_UP" ? "secondary" : "destructive"}
    >
      {line.resolution.status === "AVAILABLE" ? "متاح" : line.resolution.status === "NEEDS_FOLLOW_UP" ? "يحتاج متابعة" : "غير متاح"}
    </Badge>
    {line.resolution.candidates.length > 1 && (
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">البدائل ({line.resolution.candidates.length})</summary>
        <ol className="mt-1 list-decimal ps-4 space-y-0.5">
          {line.resolution.candidates.map((c) => (
            <li key={c.id} className={c.id === line.resolution!.itemId ? "font-semibold text-foreground" : ""}>{c.name}</li>
          ))}
        </ol>
      </details>
    )}
  </div>
)}
```
Add a matching `<TableHead>التوفر</TableHead>` header. Import `Badge` if the page doesn't already.

- [ ] **Step 4: Run — PASS** e2e; `cd frontend-admin && npx tsc --noEmit` clean.

- [ ] **Step 5: Commit**
```bash
git add backend/src/admin/admin-projects.service.ts backend/test/e2e/bom-alternatives.e2e-spec.ts frontend-admin/app/dashboard/projects/[id]/page.tsx frontend-admin/lib/types/index.ts
git commit -m "feat(admin): BOM line availability and candidates on project detail

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Admin pattern editor — alternatives editor and lossless save

**Files:**
- Create: `frontend-admin/components/bom/AlternativesEditor.tsx`
- Modify: `frontend-admin/lib/types/index.ts`, `frontend-admin/lib/api/client.ts`, `frontend-admin/lib/i18n/index.ts`
- Modify: `frontend-admin/app/dashboard/bom-patterns/new/page.tsx`, `frontend-admin/app/dashboard/bom-patterns/[id]/edit/page.tsx`
- Test: `backend/test/e2e/bom-alternatives.e2e-spec.ts` (round-trip through PATCH)

**Interfaces:**
- Consumes: `POST /bom-patterns/preview-alternative` (Task 9), `apiClient.getCategories`, `apiClient.getBrands`, `apiClient.searchItems`.
- Produces: `AlternativesEditor` props `{ value: BomAlternative[]; onChange: (v: BomAlternative[]) => void; categories: CategoryOption[]; brands: Array<{ id: string; name: string; nameAr?: string | null }> }`; editor pages send `bomCategory`, `categoryId`, `sortOrder`, `requiredAttributes`, `attributesFormula`, `alternatives` back unchanged.

- [ ] **Step 1: Failing round-trip e2e** — proves the API side preserves every field when the editor PATCHes them back:
```ts
  it('PATCH with the full item set round-trips every field', async () => {
    const before = (await http().get(`${P}/bom-patterns/${patternId}`).set(auth(admin)).expect(200)).body;
    const items = before.items.map((i: any) => ({
      label: i.label, bomCategory: i.bomCategory, productRole: i.productRole,
      quantityFormula: i.quantityFormula, unit: i.unit, requiredAttributes: i.requiredAttributes,
      itemSelectionRules: i.itemSelectionRules, attributesFormula: i.attributesFormula,
      categoryId: i.categoryId, sortOrder: i.sortOrder, alternatives: i.alternatives,
    }));
    await http().patch(`${P}/bom-patterns/${patternId}`).set(auth(admin)).send({ name: before.name, items }).expect(200);
    const after = (await http().get(`${P}/bom-patterns/${patternId}`).set(auth(admin)).expect(200)).body;
    const strip = (x: any) => x.items.map(({ id, patternId, createdAt, updatedAt, ...rest }: any) => rest);
    expect(strip(after)).toEqual(strip(before));
  });
```
Run — should already PASS on the backend after Task 6 (it guards the API contract the UI fix depends on). If it fails, fix the service field mapping first.

- [ ] **Step 2: Types, i18n and API client**

`lib/types/index.ts`:
```ts
export type BOMCategory =
  | "DOOR" | "MACHINE" | "CONTROLLER" | "RAIL" | "CABLE" | "ACCESSORY"
  | "SAFETY" | "ELECTRICAL" | "CABIN_FIXTURES";

export type SpecOp = "eq" | "in" | "gte" | "lte";
export interface SpecCondition { key: string; op: SpecOp; value: string | number | string[]; unit?: string }
export interface BomAlternative {
  label?: string;
  when?: string;
  categoryId: string;
  brandIds?: string[];
  specs?: SpecCondition[];
  pinnedItemIds?: string[];
}
export interface BomCoverageReport {
  patternId: string;
  patternName: string;
  totals: { activeItems: number; covered: number; excluded: number; uncovered: number; coveredPct: number };
  uncovered: Array<{ categoryId: string; categoryName: string; items: Array<{ id: string; name: string }> }>;
  deadAlternatives: Array<{ lineId: string; lineLabel: string; index: number; label: string }>;
  unsuppliedLines: Array<{ lineId: string; lineLabel: string }>;
  exclusions: { categoryIds: string[]; itemIds: string[] };
}
```
and extend `BomPatternItem` with `sortOrder?: number; alternatives?: BomAlternative[] | null;` and `BomPattern` with `coverageExclusions?: { categoryIds: string[]; itemIds: string[] } | null;`.

`lib/i18n/index.ts` — next to `ACCESSORY: "ملحق"` add `SAFETY: "أمان", ELECTRICAL: "كهرباء", CABIN_FIXTURES: "تجهيزات الكابينة",`.

`lib/api/client.ts` — widen the `items` element type of `createBomPattern`/`updateBomPattern` to `Partial<BomPatternItem> & { bomCategory: string; productRole: string; quantityFormula: string; unit: string }` and add:
```ts
  async getBomCoverage(patternId?: string): Promise<BomCoverageReport> {
    const response = await this.client.get("/bom-patterns/coverage", { params: patternId ? { patternId } : {} });
    return response.data;
  }

  async setBomExclusions(patternId: string, exclusions: { categoryIds: string[]; itemIds: string[] }): Promise<BomCoverageReport> {
    const response = await this.client.put(`/bom-patterns/${patternId}/exclusions`, exclusions);
    return response.data;
  }

  async previewBomAlternative(alternative: BomAlternative): Promise<{ matchCount: number; suppliedCount: number; sample: Array<{ id: string; name: string }> }> {
    const response = await this.client.post("/bom-patterns/preview-alternative", { alternative });
    return response.data;
  }
```

- [ ] **Step 3: `components/bom/AlternativesEditor.tsx`**

```tsx
"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { BomAlternative, SpecCondition, SpecOp } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

export interface CategoryOption { id: string; label: string }
interface BrandOption { id: string; name: string; nameAr?: string | null }

const OPS: { value: SpecOp; label: string }[] = [
  { value: "eq", label: "=" },
  { value: "gte", label: "≥" },
  { value: "lte", label: "≤" },
  { value: "in", label: "أحد القيم" },
];

function Preview({ alt }: { alt: BomAlternative }) {
  const [state, setState] = useState<{ matchCount: number; suppliedCount: number } | null>(null);
  const key = JSON.stringify(alt);
  useEffect(() => {
    if (!alt.categoryId) return setState(null);
    const t = setTimeout(() => {
      apiClient.previewBomAlternative(alt).then(setState).catch(() => setState(null));
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!state) return null;
  return (
    <Badge variant={state.matchCount === 0 ? "destructive" : "secondary"}>
      يطابق {state.matchCount} صنف · {state.suppliedCount} عليه مورد
    </Badge>
  );
}

export function AlternativesEditor({
  value,
  onChange,
  categories,
  brands,
}: {
  value: BomAlternative[];
  onChange: (v: BomAlternative[]) => void;
  categories: CategoryOption[];
  brands: BrandOption[];
}) {
  const update = (i: number, patch: Partial<BomAlternative>) =>
    onChange(value.map((a, idx) => (idx === i ? { ...a, ...patch } : a)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const updateSpec = (i: number, s: number, patch: Partial<SpecCondition>) =>
    update(i, { specs: (value[i].specs ?? []).map((c, k) => (k === s ? { ...c, ...patch } : c)) });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label>البدائل (بالترتيب — لو الأول مش متاح ياخد اللي بعده)</Label>
        <Button type="button" size="sm" variant="outline" className="gap-1"
          onClick={() => onChange([...value, { categoryId: "" }])}>
          <Plus className="h-4 w-4" /> بديل
        </Button>
      </div>

      {value.map((alt, i) => (
        <div key={i} className="rounded-lg border border-border/60 p-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{i + 1}</Badge>
            <Input className="h-8 max-w-[220px]" placeholder="اسم البديل (مثلاً: إيطالي)"
              value={alt.label ?? ""} onChange={(e) => update(i, { label: e.target.value || undefined })} />
            <Preview alt={alt} />
            <div className="ms-auto flex gap-1">
              <Button type="button" size="icon" variant="ghost" onClick={() => move(i, -1)} aria-label="لفوق"><ArrowUp className="h-4 w-4" /></Button>
              <Button type="button" size="icon" variant="ghost" onClick={() => move(i, 1)} aria-label="لتحت"><ArrowDown className="h-4 w-4" /></Button>
              <Button type="button" size="icon" variant="ghost" onClick={() => onChange(value.filter((_, k) => k !== i))} aria-label="حذف"><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">القسم</Label>
              <Select value={alt.categoryId} onValueChange={(v) => update(i, { categoryId: v })}>
                <SelectTrigger><SelectValue placeholder="اختار القسم" /></SelectTrigger>
                <SelectContent>
                  {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">شرط (اختياري)</Label>
              <Input className="font-mono" dir="ltr" placeholder="machineType == 'GEARED'"
                value={alt.when ?? ""} onChange={(e) => update(i, { when: e.target.value || undefined })} />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">الماركات (اختياري — أي واحدة منهم)</Label>
            <div className="flex flex-wrap gap-1">
              {brands.map((b) => {
                const on = alt.brandIds?.includes(b.id) ?? false;
                return (
                  <Badge key={b.id} variant={on ? "default" : "outline"} className="cursor-pointer"
                    onClick={() => update(i, {
                      brandIds: on ? alt.brandIds!.filter((x) => x !== b.id) : [...(alt.brandIds ?? []), b.id],
                    })}>
                    {b.nameAr || b.name}
                  </Badge>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs">المواصفات (كلها لازم تتحقق)</Label>
              <Button type="button" size="sm" variant="ghost" className="gap-1"
                onClick={() => update(i, { specs: [...(alt.specs ?? []), { key: "", op: "eq", value: "" }] })}>
                <Plus className="h-3 w-3" /> مواصفة
              </Button>
            </div>
            {(alt.specs ?? []).map((s, k) => (
              <div key={k} className="grid grid-cols-[1fr_90px_1fr_90px_auto] gap-2">
                <Input placeholder="المواصفة (مثلاً القدرة)" value={s.key} onChange={(e) => updateSpec(i, k, { key: e.target.value })} />
                <Select value={s.op} onValueChange={(v) => updateSpec(i, k, { op: v as SpecOp })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{OPS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Input placeholder="القيمة أو =requiredHp"
                  value={Array.isArray(s.value) ? s.value.join("، ") : String(s.value)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const value = s.op === "in" ? raw.split(/[,،]/).map((x) => x.trim()).filter(Boolean)
                      : /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
                    updateSpec(i, k, { value });
                  }} />
                <Input placeholder="الوحدة" value={s.unit ?? ""} onChange={(e) => updateSpec(i, k, { unit: e.target.value || undefined })} />
                <Button type="button" size="icon" variant="ghost" aria-label="حذف"
                  onClick={() => update(i, { specs: (alt.specs ?? []).filter((_, x) => x !== k) })}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
```
(Pinned items are kept as-is from the loaded data; editing pins is out of this task's UI — `pinnedItemIds` round-trips untouched because `update` spreads the existing alternative.)

- [ ] **Step 4: Editor pages carry every field**

In BOTH `new/page.tsx` and `[id]/edit/page.tsx`:
1. Extend `PatternItemForm` with:
```ts
  bomCategory: BOMCategory;
  categoryId?: string | null;
  sortOrder?: number;
  requiredAttributes?: Record<string, any>;
  attributesFormula?: Record<string, any> | null;
  alternatives: BomAlternative[];
```
2. Where a new empty line is created, default `bomCategory: "ACCESSORY", alternatives: []`.
3. Edit page `loadPattern` mapping: copy `bomCategory: it.bomCategory, categoryId: it.categoryId ?? null, sortOrder: it.sortOrder ?? idx, requiredAttributes: it.requiredAttributes, attributesFormula: it.attributesFormula ?? null, alternatives: it.alternatives ?? []`.
4. In `handleSubmit` replace `bomCategory: "ACCESSORY" as BOMCategory,` with:
```ts
            bomCategory: i.bomCategory,
            categoryId: i.categoryId ?? undefined,
            sortOrder: i.sortOrder ?? idx,
            requiredAttributes: i.requiredAttributes,
            attributesFormula: i.attributesFormula ?? undefined,
            alternatives: i.alternatives.filter((a) => a.categoryId),
```
(change `.map((i) =>` to `.map((i, idx) =>`).
5. Load categories and brands once:
```ts
  const [categoryOptions, setCategoryOptions] = useState<CategoryOption[]>([]);
  const [brandOptions, setBrandOptions] = useState<Array<{ id: string; name: string; nameAr?: string | null }>>([]);
  useEffect(() => {
    apiClient.getCategories(true).then((cats: any[]) => {
      const flat: CategoryOption[] = [];
      for (const c of cats ?? []) {
        flat.push({ id: c.id, label: c.nameAr || c.name });
        for (const ch of c.children ?? []) flat.push({ id: ch.id, label: `— ${ch.nameAr || ch.name}` });
      }
      setCategoryOptions(flat);
    });
    apiClient.getBrands().then((b) => setBrandOptions(b ?? []));
  }, []);
```
(Verify `getCategories(true)` returns roots with `children`; adapt the flattening to its actual shape.)
6. Per line, add a BOM category `Select` (options from the i18n labels for all 9 values) and render `<AlternativesEditor value={it.alternatives} onChange={(v) => updateLine(idx, { alternatives: v })} categories={categoryOptions} brands={brandOptions} />` below the quantity formula, where `updateLine` is the page's existing per-line setter (use whatever setter the page already uses for `quantityFormula`).
7. Add the new context variables to the `FormulaInput` highlight list: `"doorWidthCm","floorHeightM","pitDepthM","overheadM","travelM","shaftM","requiredHp","requiredKw","machineType","doorType","controlType"`.

- [ ] **Step 5: Typecheck + manual check**

Run: `cd frontend-admin && npx tsc --noEmit && npx next lint --dir app/dashboard/bom-patterns --dir components/bom`
Then start the admin app (see the `run` skill / project README for local dev) and verify: open the seeded pattern (after Task 13), click save without changes, reload → line categories, alternatives and order are unchanged.

- [ ] **Step 6: Commit**
```bash
git add frontend-admin/components/bom/AlternativesEditor.tsx frontend-admin/lib/types/index.ts frontend-admin/lib/api/client.ts frontend-admin/lib/i18n/index.ts frontend-admin/app/dashboard/bom-patterns/new/page.tsx "frontend-admin/app/dashboard/bom-patterns/[id]/edit/page.tsx" backend/test/e2e/bom-alternatives.e2e-spec.ts
git commit -m "feat(admin): BOM alternatives editor; pattern save keeps category, order and alternatives

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Admin coverage page + nav

**Files:**
- Create: `frontend-admin/app/dashboard/bom-patterns/coverage/page.tsx`
- Modify: `frontend-admin/app/dashboard/layout.tsx` (nav), `frontend-admin/app/dashboard/bom-patterns/page.tsx` (link button)

**Interfaces:**
- Consumes: `apiClient.getBomCoverage`, `apiClient.setBomExclusions`, `apiClient.getBomPatterns` (Task 11).

- [ ] **Step 1: Page**

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import type { BomCoverageReport, BomPattern } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, EyeOff, Undo2 } from "lucide-react";
import { toast } from "react-hot-toast";

export default function BomCoveragePage() {
  const [patterns, setPatterns] = useState<BomPattern[]>([]);
  const [patternId, setPatternId] = useState<string | undefined>();
  const [report, setReport] = useState<BomCoverageReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (id?: string) => {
    setLoading(true);
    try {
      const r = await apiClient.getBomCoverage(id);
      setReport(r);
      setPatternId(r.patternId);
    } catch {
      toast.error("مفيش قالب نشط أو حصل خطأ في تحميل التغطية");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    apiClient.getBomPatterns().then((p: BomPattern[]) => setPatterns(p ?? []));
    load();
  }, [load]);

  const saveExclusions = async (next: { categoryIds: string[]; itemIds: string[] }) => {
    if (!report) return;
    setSaving(true);
    try {
      setReport(await apiClient.setBomExclusions(report.patternId, next));
    } catch {
      toast.error("مقدرناش نحفظ الاستثناء");
    } finally {
      setSaving(false);
    }
  };
  const excludeCategory = (id: string) =>
    report && saveExclusions({ ...report.exclusions, categoryIds: [...report.exclusions.categoryIds, id] });
  const excludeItem = (id: string) =>
    report && saveExclusions({ ...report.exclusions, itemIds: [...report.exclusions.itemIds, id] });
  const clearExclusions = () => saveExclusions({ categoryIds: [], itemIds: [] });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">تغطية قائمة المواد</h1>
          <p className="text-muted-foreground mt-1">
            المنتجات اللي القالب مش بيغطيها، والبنود اللي مش لاقية منتج أو مورد.
          </p>
        </div>
        <Select value={patternId} onValueChange={(v) => load(v)}>
          <SelectTrigger className="w-[260px]"><SelectValue placeholder="القالب" /></SelectTrigger>
          <SelectContent>
            {patterns.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {loading || !report ? (
        <div className="grid gap-4 md:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            {[
              { label: "نسبة التغطية", value: `${report.totals.coveredPct}%` },
              { label: "منتجات غير مغطاة", value: report.totals.uncovered },
              { label: "مستثناة", value: report.totals.excluded },
              { label: "بنود بدون مورد", value: report.unsuppliedLines.length },
            ].map((k) => (
              <Card key={k.label}>
                <CardContent className="p-4">
                  <p className="text-sm text-muted-foreground">{k.label}</p>
                  <p className="text-2xl font-bold mt-1">{k.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {(report.deadAlternatives.length > 0 || report.unsuppliedLines.length > 0) && (
            <Card className="border-destructive/40">
              <CardHeader><CardTitle className="flex items-center gap-2 text-base"><AlertTriangle className="h-4 w-4 text-destructive" /> تنبيهات القالب</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {report.deadAlternatives.map((d) => (
                  <p key={`${d.lineId}-${d.index}`}>البند <b>{d.lineLabel}</b>: البديل «{d.label}» مش بيطابق أي منتج نشط.</p>
                ))}
                {report.unsuppliedLines.map((u) => (
                  <p key={u.lineId}>البند <b>{u.lineLabel}</b>: ولا منتج من بدائله عليه مورد نشط.</p>
                ))}
                <Link href={`/dashboard/bom-patterns/${report.patternId}/edit`} className="text-primary underline">تعديل القالب</Link>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">منتجات غير مغطاة ({report.totals.uncovered})</CardTitle>
              {(report.exclusions.categoryIds.length > 0 || report.exclusions.itemIds.length > 0) && (
                <Button size="sm" variant="ghost" className="gap-1" disabled={saving} onClick={clearExclusions}>
                  <Undo2 className="h-4 w-4" /> إلغاء كل الاستثناءات
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {report.uncovered.length === 0 ? (
                <p className="text-muted-foreground text-sm">كل المنتجات النشطة متغطية أو مستثناة.</p>
              ) : report.uncovered.map((g) => (
                <details key={g.categoryId} className="rounded-lg border border-border/60 p-3">
                  <summary className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="font-medium">{g.categoryName} <Badge variant="secondary">{g.items.length}</Badge></span>
                    <Button size="sm" variant="outline" className="gap-1" disabled={saving}
                      onClick={(e) => { e.preventDefault(); excludeCategory(g.categoryId); }}>
                      <EyeOff className="h-4 w-4" /> استثناء القسم
                    </Button>
                  </summary>
                  <ul className="mt-2 divide-y divide-border/60">
                    {g.items.map((it) => (
                      <li key={it.id} className="flex items-center justify-between py-1.5 text-sm">
                        <Link href={`/dashboard/items/${it.id}`} className="hover:underline">{it.name}</Link>
                        <Button size="sm" variant="ghost" disabled={saving} onClick={() => excludeItem(it.id)}>استثناء</Button>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
```
(Check the admin item detail route — if it is not `/dashboard/items/[id]`, use the route the items list links to.)

- [ ] **Step 2: Navigation** — in `app/dashboard/layout.tsx` next to the `bom-patterns` entry (line ~247) add an entry with the same shape: `href: "/dashboard/bom-patterns/coverage"`, label `"تغطية قائمة المواد"`, `key: "bom-coverage"`, icon `ShieldCheck` (import from lucide-react). In `bom-patterns/page.tsx` header buttons add `<Link href="/dashboard/bom-patterns/coverage"><Button variant="outline" size="sm">التغطية</Button></Link>`.

- [ ] **Step 3: Typecheck + visual check** — `cd frontend-admin && npx tsc --noEmit`; run the admin app, open `/dashboard/bom-patterns/coverage` in light and dark mode at desktop and 390px widths; exclude a category and confirm it disappears and survives reload.

- [ ] **Step 4: Commit**
```bash
git add frontend-admin/app/dashboard/bom-patterns/coverage/page.tsx frontend-admin/app/dashboard/layout.tsx frontend-admin/app/dashboard/bom-patterns/page.tsx
git commit -m "feat(admin): BOM coverage page with category/item exclusions

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: "Montra Standard — Traction" seeder

**Files:**
- Create: `backend/prisma/seed-bom-standard.ts`
- Test: `backend/test/seed-bom-standard.spec.ts`
- Modify: `backend/package.json` scripts (`"seed:bom": "ts-node prisma/seed-bom-standard.ts"`) — follow how other `seed-*.ts` scripts are wired (check `package.json` and the Dockerfile build list for `dist/prisma/*.js`).

**Interfaces:**
- Consumes: `parseAlternatives`, `itemsForAlternative` (Task 4), `BomResolverService` logic via a plain Prisma query (the seeder runs outside Nest).
- Produces: `seedBomStandard(prisma: PrismaClient, opts: { dryRun: boolean; requireMatches?: boolean }): Promise<SeedReport>` (`requireMatches` defaults to true; tests pass false) where `SeedReport = { patternId: string | null; lines: Array<{ label: string; alternatives: Array<{ label: string; matches: number }> }>; errors: string[] }`; CLI `node dist/prisma/seed-bom-standard.js [--dry-run]`.

- [ ] **Step 1: Failing test** (`test/seed-bom-standard.spec.ts`, runs against the e2e DB like the other `test/seed-*.spec.ts` files — copy their setup/teardown imports exactly)

```ts
import { PrismaClient } from '@prisma/client';
import { seedBomStandard, PATTERN_NAME, LINES } from '../prisma/seed-bom-standard';

describe('seed-bom-standard', () => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL } } });
  afterAll(() => prisma.$disconnect());

  it('fails loudly when a referenced category slug is missing', async () => {
    await prisma.bomPattern.deleteMany({ where: { name: PATTERN_NAME } });
    const report = await seedBomStandard(prisma, { dryRun: true, requireMatches: false });
    expect(report.errors.join('\n')).toMatch(/category slug/);
    expect(await prisma.bomPattern.count({ where: { name: PATTERN_NAME } })).toBe(0);
  });

  it('every line has a quantity formula that evaluates for a typical spec', () => {
    const { buildFormulaContext } = require('../src/projects/bom/bom-context');
    const { evaluateSafeExpression } = require('../src/common/safe-expression');
    const ctx = buildFormulaContext(
      { buildingsCount: 1, floorsPerBuilding: 8, elevatorsCount: 1 },
      { capacityKg: 630, speedMps: 1, stops: 8, doorType: 'AUTOMATIC', machineType: 'GEARED', controlType: 'PLC' },
    );
    for (const line of LINES) {
      const q = Number(evaluateSafeExpression(line.quantityFormula, ctx));
      expect(Number.isFinite(q)).toBe(true);
    }
  });

  it('creates the pattern once and is idempotent when categories exist', async () => {
    const slugs = [...new Set(LINES.flatMap((l) => l.alternatives.map((a) => a.categorySlug)))];
    for (const slug of slugs) {
      await prisma.category.upsert({ where: { slug }, update: {}, create: { slug, name: slug, isActive: true } });
    }
    const r1 = await seedBomStandard(prisma, { dryRun: false, requireMatches: false });
    const r2 = await seedBomStandard(prisma, { dryRun: false, requireMatches: false });
    expect(r1.errors).toEqual([]);
    expect(r2.patternId).toBe(r1.patternId);
    const items = await prisma.bomPatternItem.count({ where: { patternId: r1.patternId! } });
    expect(items).toBe(LINES.length);
  });
});
```

- [ ] **Step 2: Run — FAIL** (`Cannot find module '../prisma/seed-bom-standard'`). Use the same jest invocation the other `test/seed-*.spec.ts` use (check `test/jest-e2e.json` `testRegex` — if it only matches `e2e-spec`, run with `npx jest --config ./test/jest-e2e.json --testRegex 'seed-bom-standard.spec.ts$'`).

- [ ] **Step 3: Implement the seeder**

Data shape (slugs/brands resolved at run time):
```ts
type AltDef = Omit<BomAlternative, 'categoryId' | 'brandIds'> & { categorySlug: string; brandSlugs?: string[] };
type LineDef = { label: string; productRole: string; bomCategory: BOMCategory; quantityFormula: string; unit: BOMUnit; alternatives: AltDef[] };
```
`export const PATTERN_NAME = "Montra Standard — Traction";`

`export const LINES: LineDef[]` — exactly the spec §5 table, using the context variables from Task 3. Write each line out in full; the first four for reference of the expected density:
```ts
  {
    label: "أبواب الأدوار", productRole: "landing_door", bomCategory: "DOOR", unit: "PCS",
    quantityFormula: "stops",
    alternatives: [
      { label: "أوتوماتيك — المنشأ المفضل", when: "doorType == 'AUTOMATIC'", categorySlug: "automatic-doors",
        specs: [{ key: "النوع", op: "eq", value: "باب دور (خارجي)" }, { key: "العرض", op: "eq", value: "=doorWidthCm", unit: "سم" }, { key: "المنشأ", op: "eq", value: "=originAr(doorOriginPreference)" }] },
      { label: "أوتوماتيك — نفس العرض", when: "doorType == 'AUTOMATIC'", categorySlug: "automatic-doors",
        specs: [{ key: "النوع", op: "eq", value: "باب دور (خارجي)" }, { key: "العرض", op: "eq", value: "=doorWidthCm", unit: "سم" }] },
      { label: "نصف أوتوماتيك — نفس العرض", when: "doorType == 'SEMI_AUTOMATIC'", categorySlug: "semi-automatic-doors",
        specs: [{ key: "العرض", op: "eq", value: "=doorWidthCm", unit: "سم" }] },
      { label: "نصف أوتوماتيك — أي عرض", when: "doorType == 'SEMI_AUTOMATIC'", categorySlug: "semi-automatic-doors" },
    ],
  },
  {
    label: "باب الكابينة", productRole: "car_door", bomCategory: "DOOR", unit: "SET",
    quantityFormula: "doorType == 'AUTOMATIC' ? 1 : 0",
    alternatives: [
      { label: "نفس العرض", categorySlug: "automatic-doors", specs: [{ key: "النوع", op: "eq", value: "باب كابينة (داخلي)" }, { key: "العرض", op: "eq", value: "=doorWidthCm", unit: "سم" }] },
      { label: "أي عرض", categorySlug: "automatic-doors", specs: [{ key: "النوع", op: "eq", value: "باب كابينة (داخلي)" }] },
    ],
  },
  {
    label: "كوالين الأبواب", productRole: "door_lock", bomCategory: "DOOR", unit: "PCS",
    quantityFormula: "doorType == 'SEMI_AUTOMATIC' ? stops : 0",
    alternatives: [{ categorySlug: "door-locks-and-cams" }],
  },
  {
    label: "الماكينة", productRole: "traction_machine", bomCategory: "MACHINE", unit: "SET",
    quantityFormula: "1",
    alternatives: [
      { label: "جير — المنشأ المفضل", when: "machineType == 'GEARED'", categorySlug: "geared-machines",
        specs: [{ key: "المنشأ", op: "eq", value: "=originAr(machineOriginPreference)" }, { key: "القدرة", op: "gte", value: "=requiredHp", unit: "حصان" }] },
      { label: "جير — إيطالي", when: "machineType == 'GEARED'", categorySlug: "geared-machines",
        specs: [{ key: "المنشأ", op: "eq", value: "إيطالي" }, { key: "القدرة", op: "gte", value: "=requiredHp", unit: "حصان" }] },
      { label: "جير — تركي", when: "machineType == 'GEARED'", categorySlug: "geared-machines",
        specs: [{ key: "المنشأ", op: "eq", value: "تركي" }, { key: "القدرة", op: "gte", value: "=requiredHp", unit: "حصان" }] },
      { label: "جير — أي منشأ", when: "machineType == 'GEARED'", categorySlug: "geared-machines",
        specs: [{ key: "القدرة", op: "gte", value: "=requiredHp", unit: "حصان" }] },
      { label: "جيرلس — نفس الحمولة أو أكبر", when: "machineType == 'GEARLESS'", categorySlug: "gearless-machines",
        specs: [{ key: "الحمولة", op: "gte", value: "=capacityKg", unit: "كجم" }] },
      { label: "جيرلس — أي", when: "machineType == 'GEARLESS'", categorySlug: "gearless-machines" },
    ],
  },
```
Continue lines 5-27 from the spec table with the same pattern: every line ends with a broad last-resort alternative (category only) so a narrow spec never leaves the line empty. Rope diameters: main ropes `القطر` `in` `["10 مم","11 مم"]` then any; governor rope `القطر` `in` `["6 مم","6.5 مم"]` then any. Inverter: `القدرة gte =requiredKw unit "كيلو وات"` then any. Quantity formulas exactly as the spec table.

`export const DEFAULT_EXCLUSION_SLUGS = ["contactors","circuit-breakers","relays","overload-relays","transformers-and-chargers","batteries","control-cards","sheaves-and-pulleys","hydraulic-units","door-parts","passenger-cabins","decorative-cabins","panoramic-cabins","freight-cabins","cabin-flooring","cabin-accessories","access-control","folding-doors","home-lifts"];` (missing slugs here are skipped with a warning, not an error.)

`seedBomStandard(prisma, { dryRun, requireMatches = true })`:
1. Load `categories` (`slug → id`) and `brands` (`slug → id`). For every `AltDef`, a missing `categorySlug` pushes `"unknown category slug: <slug> (line <label>)"` to `errors`; missing brand slug likewise. If `errors.length`, return without writing.
2. Build `alternatives` per line (`categoryId`, `brandIds`) and run them through `parseAlternatives` (throws → error entry).
3. Load the catalogue the same way as `BomResolverService.loadCatalog` (copy the query; the seeder can't use Nest DI) and compute `matches = itemsForAlternative(alt, null, catalog).length` per alternative. When `requireMatches` and a line's alternatives ALL have zero matches → error `"line <label> matches no active product"`. Individual zero-match alternatives are reported (warning in the report), not fatal.
4. Print a table (`console.table`) of line → alternative → matches.
5. If `!dryRun`: in one `$transaction`, upsert the pattern by `name` (`findFirst` → `update`/`create`) with `priority: 100, isActive: true, description: "قالب مونترا القياسي لمصعد جر (لكل مصعد)", coverageExclusions: { categoryIds: <resolved DEFAULT_EXCLUSION_SLUGS>, itemIds: [] }`, then `bomPatternItem.deleteMany({ where: { patternId } })` and `createMany` with `sortOrder` = index, `categoryId` = first alternative's category id, `requiredAttributes: {}`.
6. Return the report.

CLI footer:
```ts
if (require.main === module) {
  const prisma = new PrismaClient();
  const dryRun = process.argv.includes('--dry-run');
  seedBomStandard(prisma, { dryRun })
    .then((r) => {
      if (r.errors.length) {
        console.error(r.errors.join('\n'));
        process.exitCode = 1;
      } else {
        console.log(dryRun ? 'Dry run OK — nothing written.' : `Pattern ${r.patternId} written.`);
      }
    })
    .finally(() => prisma.$disconnect());
}
```

- [ ] **Step 4: Run — PASS.**

- [ ] **Step 5: Validate against prod data (read-only) — REQUIRES the user's go-ahead before connecting to prod**

Ask the user to approve a read-only export first. Then:
```bash
ssh elevator@158.220.116.112 'cd /var/www/elevator-ecommerce && docker compose exec -T mysql sh -c "mysqldump --no-create-info --skip-triggers -u\$MYSQL_USER -p\$MYSQL_PASSWORD \$MYSQL_DATABASE categories brands items supplier_listings trader_profiles"' > /tmp/prod-catalog.sql
```
(Check the real compose service name and env var names in `docker-compose.prod.yml` first; never `source .env` on the VPS — see [[vps-production-ops]].) Load it into a scratch local schema, point `DATABASE_URL` at it and run `npx ts-node prisma/seed-bom-standard.ts --dry-run`. For every alternative with 0 matches, inspect the real spec values for that category (`SELECT specifications FROM items WHERE categoryId=…`) and correct the literal values in `LINES`; re-run until every line has ≥1 matching alternative and the narrow alternatives match the products you expect (e.g. Italian 10 HP → Montanari/GEM/Alberto Sassi/Sicor).

- [ ] **Step 6: Commit**
```bash
git add backend/prisma/seed-bom-standard.ts backend/test/seed-bom-standard.spec.ts backend/package.json
git commit -m "feat(bom): Montra Standard traction pattern seeder with match report

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: Customer project form fields + client labels

**Files:**
- Modify: `frontend-client/components/projects/ProjectForm.tsx`, `frontend-client/lib/types/index.ts`, client BOM category label map (grep `ACCESSORY` under `frontend-client/lib` and `frontend-client/components`).

**Interfaces:**
- Consumes: `CreateProjectSpecificationDto` new optional fields (Task 6).

- [ ] **Step 1: Types** — in `frontend-client/lib/types/index.ts` extend `BOMCategory` with `"SAFETY" | "ELECTRICAL" | "CABIN_FIXTURES"` and the project spec type with `doorWidthCm?: number; floorHeightM?: number; pitDepthM?: number; overheadM?: number;`. Add labels wherever the client maps BOM categories (`SAFETY: "أمان"`, `ELECTRICAL: "كهرباء"`, `CABIN_FIXTURES: "تجهيزات الكابينة"`, plus English equivalents if the map is bilingual).

- [ ] **Step 2: Form** — in `ProjectForm.tsx`, just before the notes field (line ~478), add a collapsible "advanced" block. Follow the file's existing field markup and its `locale`-based bilingual labels:
```tsx
<details className="rounded-lg border border-border/60 p-4">
  <summary className="cursor-pointer text-sm font-medium">
    {locale === "ar" ? "مقاسات البئر (اختياري)" : "Shaft dimensions (optional)"}
  </summary>
  <div className="mt-4 grid gap-4 sm:grid-cols-2">
    {([
      ["doorWidthCm", locale === "ar" ? "عرض الباب (سم)" : "Door width (cm)", 80, 1],
      ["floorHeightM", locale === "ar" ? "ارتفاع الدور (م)" : "Floor height (m)", 3, 0.1],
      ["pitDepthM", locale === "ar" ? "عمق البئر (م)" : "Pit depth (m)", 1.4, 0.1],
      ["overheadM", locale === "ar" ? "ارتفاع أعلى البئر (م)" : "Overhead (m)", 4, 0.1],
    ] as const).map(([key, label, placeholder, step]) => (
      <div key={key} className="space-y-1.5">
        <Label htmlFor={key}>{label}</Label>
        <Input
          id={key}
          type="number"
          inputMode="decimal"
          step={step}
          placeholder={String(placeholder)}
          value={form.spec[key] ?? ""}
          onChange={(e) =>
            setForm((s) => ({
              ...s,
              spec: { ...s.spec, [key]: e.target.value === "" ? undefined : Number(e.target.value) },
            }))
          }
        />
      </div>
    ))}
  </div>
</details>
```
Make sure the submit payload passes `form.spec` through (it already spreads `spec`; confirm `undefined` fields are dropped, not sent as `null`).

- [ ] **Step 3: Typecheck + check in the browser** — `cd frontend-client && npx tsc --noEmit`; run the storefront, create a project with and without the advanced fields, confirm 201 and that the BOM shows rails/ropes quantities that change with floor height.

- [ ] **Step 4: Commit**
```bash
git add frontend-client/components/projects/ProjectForm.tsx frontend-client/lib/types/index.ts
git add <the client label map file you edited>
git commit -m "feat(client): optional shaft dimensions on project form; new BOM category labels

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 15: Full verification

- [ ] **Step 1:** `cd backend && npx tsc --noEmit && npx jest && npx jest --config ./test/jest-e2e.json` — all green (compare failures against `master` before blaming this branch; memory notes 3 pre-existing commission e2e failures historically).
- [ ] **Step 2:** `cd frontend-admin && npx tsc --noEmit && npx next build`; `cd frontend-client && npx tsc --noEmit && npx next build`.
- [ ] **Step 3:** Local end-to-end: run seeder (local DB), create a project as a customer, confirm BOM, open the admin project → statuses shown; open coverage page → KPIs populated.
- [ ] **Step 4:** Update `BUSINESS_OVERVIEW.html` (Arabic business guide) with a short section on BOM alternatives + coverage, per the maintenance rule.
- [ ] **Step 5:** Commit any doc changes; hand off to superpowers:finishing-a-development-branch. Deployment needs: migration, then `node dist/prisma/seed-bom-standard.js --dry-run` then without `--dry-run` on prod.
