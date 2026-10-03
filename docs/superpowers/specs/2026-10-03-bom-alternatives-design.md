# BOM Alternatives, Availability Resolution & Coverage — Design

**Date:** 2026-10-03
**Branch:** `feature/bom-alternatives` (worktree `.claude/worktrees/bom-alternatives`)
**Status:** approved in chat, pending written-spec review

## Goal

Make the BOM pattern the real engine for project quotes:

1. A complete default pattern ("Montra Standard — Traction") built from the live
   catalogue, covering a full passenger lift per elevator.
2. Every BOM line holds **ordered alternatives** (an OR): "Italian geared machine
   10 HP" → any matching product; when the first isn't available the next one is used.
3. An admin **BOM coverage** page that warns about catalogue products the default
   pattern does not cover, lines that match nothing, and lines nobody can supply.

## Decisions (from the brainstorm)

| Question | Decision |
| --- | --- |
| How an alternative is defined | **Criteria** (sub-category + brand + spec conditions), optional pinned items first. New products join automatically. |
| What "available" means | An ACTIVE listing from an active + verified supplier with `stock >= quantity` (one line → one supplier). If no candidate qualifies, fall back to the first candidate with any active listing and flag the line **needs follow-up**. |
| When the choice is made | Candidates are stored (ordered) on the BOM line at generation; the pick is re-resolved at offer/quote time because stock moves. |
| Missing project data | Add optional spec fields with defaults: `doorWidthCm` 80, `floorHeightM` 3, `pitDepthM` 1.4, `overheadM` 4. |
| Cabin | **Out of the BOM** — cabins stay in the Cabin Studio / standard-catalog subsystem. |
| Elevator type in scope | Traction (geared with machine room, gearless). Hydraulic and home lifts are out of scope. |

## Prerequisite

`feature/seo-brands-catalog` (4 commits, already applied on prod, merges cleanly)
is merged first. It provides what the criteria match on:

- `Item.brandId` → 77 manufacturer brands with `Brand.country`.
- `Item.specifications` → Arabic spec map, e.g. `{"المنشأ":"إيطالي","القدرة":"10 حصان","الحمولة":"630 كجم","العرض":"70 سم","النوع":"باب دور نصف أوتوماتيك"}`.

## 1. Data model

### `BomPatternItem.alternatives Json?` (new)

Ordered array; index = priority.

```jsonc
[
  {
    "label": "إيطالي حسب الحمولة",          // shown in admin + coverage
    "when": "machineType == 'GEARED'",        // optional safe-expression; skipped when false
    "categoryId": "<geared-machines id>",     // required
    "brandIds": ["<montanari>", "<gem>"],     // optional, OR between brands
    "specs": [                                 // optional, AND between conditions
      { "key": "المنشأ", "op": "eq",  "value": "=originAr(machineOriginPreference)" },
      { "key": "القدرة", "op": "gte", "value": "=requiredHp", "unit": "حصان" }
    ],
    "pinnedItemIds": ["<item id>"]            // optional, tried before the rest of this alternative
  }
]
```

Spec condition semantics:
- `value` is a literal, or an expression when it starts with `=` (same
  `evaluateSafeExpression` interpreter, same context).
- `eq` / `in`: normalised text compare (trim, collapse spaces, Arabic digit→Latin,
  `أ/إ/آ→ا`, `ى→ي`, `ة→ه`).
- `gte` / `lte`: compare the leading number of the item's value; when `unit` is set
  the item's value must carry that unit (so `11 كيلو وات` never satisfies a `حصان` rule).
- An item lacking the key fails the condition.
- An alternative whose `when` throws or whose `=` value throws is skipped (logged), never fatal.

The legacy `itemSelectionRules` keeps working: when `alternatives` is empty the
old single-item rule path is used unchanged.

### `BomPattern.coverageExclusions Json?` (new)

`{ "categoryIds": string[], "itemIds": string[] }` — catalogue areas that are
deliberately not part of a new installation (maintenance spares: contactors,
breakers, relays, control cards, …). Used only by the coverage report.

### `BillOfMaterialItem` (new columns)

- `candidateItemIds Json?` — ordered, de-duplicated item ids resolved from the
  alternatives against the active catalogue at generation time.
- `customerPinned Boolean @default(false)` — true when the customer/admin chose an
  item by hand; then the candidates are `[thatItem]` and resolution never overrides it.
- `itemId` keeps its meaning: the **current** pick (first candidate at generation,
  updated on each resolution).

### `ProjectSpecification` (new optional columns)

`doorWidthCm Int?`, `floorHeightM Float?`, `pitDepthM Float?`, `overheadM Float?`.
Null → default in the formula context, so existing projects and forms keep working.

### `BOMCategory` enum

Add `SAFETY`, `ELECTRICAL`, `CABIN_FIXTURES`. Admin/client label maps updated.

## 2. Formula context additions

`buildFormulaContext` gains:

| Name | Value |
| --- | --- |
| `doorWidthCm`, `floorHeightM`, `pitDepthM`, `overheadM` | spec value or default |
| `travelM` | `(stops - 1) * floorHeightM` |
| `shaftM` | `travelM + pitDepthM + overheadM` |
| `requiredHp` | load table: ≤320→6, ≤450→7.5, ≤630→10, ≤800→12, ≤1000→15, else 20 (geared, 1 m/s) |
| `requiredKw` | `round(requiredHp * 0.746 * 10) / 10` |
| `originAr(x)` | `ITALY→إيطالي, TURKEY→تركي, CHINA→صيني, EGYPT→مصري, EUROPE→null…` |

`originAr` returning null makes that spec condition match nothing, so the next
alternative (e.g. "any Italian") takes over — that is how "preferred origin
first" is expressed.

## 3. Resolution — `BomResolverService`

One unit, two methods, used everywhere a line needs a product:

- `expandCandidates(patternItem, ctx, catalog)` → ordered item ids. For each
  alternative in order: skip if `when` is false; pinned items first, then every
  active item in `categoryId` (incl. its children) matching `brandIds` and `specs`,
  sorted by lowest active supplier price, then name. De-duplicate across alternatives.
- `resolveLine(bomLine, tx?)` → `{ itemId, listing, status: 'AVAILABLE' | 'NEEDS_FOLLOW_UP' | 'UNAVAILABLE' }`
  1. First candidate with an eligible listing (`ACTIVE`, supplier `isActive && isVerified`, `stock >= quantity`) → `AVAILABLE`.
  2. Else first candidate with any eligible listing → `NEEDS_FOLLOW_UP`.
  3. Else → `UNAVAILABLE` (itemId stays the first candidate so the line still describes what is wanted).

Callers:
- **Generation** (`projects.service.generateBomForProject`): store
  `candidateItemIds`; `itemId` = resolved pick. Lines with zero candidates are
  still created (itemId null) so the gap is visible instead of silently dropped.
- **Offers** (`offers.service`): before grouping suppliers, each line is resolved
  per supplier — for a given supplier, the line uses the first candidate that
  supplier stocks with enough quantity. This lets a single supplier cover a line
  with an alternative brand, and composite offers combine per-line winners. The
  "every line must have an itemId" error now only fires for lines with no
  candidates at all.
- **Customer matching** (`getMatchingItems`) and the **admin project page**: show
  candidates in order with their availability status.

`MatchingService`'s hard-coded slug map (`motors`, `rails`, … — dead since the
July taxonomy) is removed; category matching uses the line's candidates.

## 4. Admin — BOM coverage page

Route `frontend-admin/app/dashboard/bom-patterns/coverage` (+ nav link), backed by
`GET /admin/bom-patterns/:id/coverage` (defaults to the highest-priority active
pattern; a selector switches pattern).

Coverage ignores `when` and expressions that need a project — an item is
**covered** if it satisfies the static parts (category, brands, literal specs) of
any alternative, or is pinned. Expression-valued spec conditions are treated as
"any value" for coverage.

Three panels:

1. **Uncovered products** — active items not covered and not excluded, grouped by
   sub-category with counts; per row/group buttons: *Exclude* (adds to
   `coverageExclusions`) and *Open in catalogue*.
2. **Dead lines** — pattern lines (or individual alternatives) matching zero active items.
3. **Unsupplied lines** — lines where no matching item has an eligible supplier listing.

Header KPIs: covered %, excluded count, dead lines, unsupplied lines.

The pattern editor (`bom-patterns/new` and `[id]`) gains an **Alternatives**
editor per line: ordered cards (drag or ↑↓), category picker, brand multi-select,
spec rows (key from a dropdown of keys seen in that category, op, value), pinned
items search, and a live "matches N products (M with stock)" preview from
`POST /admin/bom-patterns/preview-alternative`.

## 5. The default pattern — "Montra Standard — Traction"

Seeded by an idempotent script `backend/prisma/seed-bom-standard.ts` (matches by
pattern name; re-run replaces its lines). Looks up categories by slug and brands
by slug, and **fails loudly** if a referenced slug is missing. Priority 100, active.
Quantities are per elevator spec.

| # | Line | BOMCategory | Qty formula (unit) | Alternatives (in order) |
| --- | --- | --- | --- | --- |
| 1 | أبواب الأدوار | DOOR | `stops` PCS | auto: `automatic-doors`, النوع=باب دور, العرض=`doorWidthCm`, origin pref → any; semi: `semi-automatic-doors`, العرض=`doorWidthCm` → any width |
| 2 | باب الكابينة | DOOR | `1` SET | `automatic-doors` النوع=باب كابينة, width; when `doorType=='AUTOMATIC'` only |
| 3 | كوالين الأبواب | DOOR | `stops` PCS | `door-locks-and-cams`; when semi-automatic |
| 4 | الماكينة | MACHINE | `1` SET | geared: preferred origin + القدرة≥`requiredHp` → إيطالي → تركي → any; gearless: `gearless-machines` الحمولة≥`capacityKg` |
| 5 | الإنفرتر | CONTROLLER | `1` PCS | `inverters-and-drives` القدرة≥`requiredKw` كيلو وات |
| 6 | لوحة الكنترول | CONTROLLER | `1` SET | `control-panels` by `controlType` → any |
| 7 | دلائل الكابينة | RAIL | `ceil(shaftM / 5) * 2` PCS | `guide-rails` مقاس الدليل=16 مم → any rail |
| 8 | دلائل التقل | RAIL | `ceil(shaftM / 5) * 2` PCS | `guide-rails` مقاس الدليل=9 مم → 5 مم |
| 9 | سبورتينات الدلائل | RAIL | `ceil(shaftM / 2) * 4` PCS | `rail-brackets-and-fishplates` النوع=سبورتينة |
| 10 | فلانشات الوصل | RAIL | `max(0, ceil(shaftM / 5) - 1) * 4` PCS | `rail-brackets-and-fishplates` |
| 11 | كراسي الحركة | RAIL | `8` PCS | `guide-shoes-and-liners` (car 4 + counterweight 4) |
| 12 | الحبال الصلب | CABLE | `(capacityKg > 630 ? 5 : 4) * ceil(travelM * 2 + 12)` M | `steel-wire-ropes` القطر per machine (10/11 مم) → any |
| 13 | شدادات وكلبسات الحبال | ACCESSORY | `(capacityKg > 630 ? 5 : 4) * 2` PCS | `rope-attachments` |
| 14 | منظم السرعة والبراشوت | SAFETY | `1` SET | `governors-and-safety-gear` |
| 15 | حبل منظم السرعة | CABLE | `ceil(shaftM * 2 + 4)` M | `steel-wire-ropes` القطر=6 مم → 6.5 مم |
| 16 | الكابل المرن | CABLE | `ceil(travelM + 10)` M | `travelling-cables` |
| 17 | أسلاك البئر | CABLE | `ceil(shaftM / 50) + 1` PCS (rolls) | `wires-and-rolls` |
| 18 | ترنكات وروزتات | ELECTRICAL | `ceil(shaftM / 2)` PCS | `terminals-and-trunking` |
| 19 | نهايات المشوار | SAFETY | `4` PCS | `limit-switches` |
| 20 | المفاتيح المغناطيسية | SAFETY | `stops + 2` PCS | `magnetic-switches` |
| 21 | ستارة ضوئية / فوتوسيل | SAFETY | `1` PCS | `photocells-and-light-curtains`; when automatic |
| 22 | جهاز إنقاذ الطوارئ | SAFETY | `1` PCS | `emergency-rescue-devices` |
| 23 | بوتونيرة الكابينة | CABIN_FIXTURES | `1` PCS | `call-stations-and-cops` النوع=بوتونيرة كابينة |
| 24 | طلبات الأدوار | CABIN_FIXTURES | `stops` PCS | `call-stations-and-cops` → `push-buttons-and-indicators` |
| 25 | قطع التقل | ACCESSORY | `1` SET | `counterweight-parts` |
| 26 | مسامير وأنكور | ACCESSORY | `ceil(shaftM / 2) * 8` PCS | `bolts-beams-and-fixings` |
| 27 | زيوت وشحوم | ACCESSORY | `1` PCS | `oils-and-lubricants`; when geared |

Exact spec values are validated against prod data during implementation: any
alternative that matches zero items in the prod snapshot is either corrected or
dropped, and the seeder reports per-line match counts.

Default `coverageExclusions` (categories): contactors, circuit-breakers, relays,
overload-relays, transformers-and-chargers, batteries, control-cards,
sheaves-and-pulleys, hydraulic-units, door-parts, all cabin categories
(passenger/decorative/panoramic/freight cabins, cabin-flooring, cabin-accessories),
access-control, folding-doors, home-lifts.

## 6. Client & admin touch-points

- `ProjectForm.tsx` (client): optional "advanced" fields for door width, floor
  height, pit depth, overhead with the defaults as placeholders.
- Client project page: per BOM line show the picked product; if the customer
  switches the product the line becomes `customerPinned`.
- Admin project page: per line, candidates list with status chips
  (متاح / يحتاج متابعة / غير متاح).
- Supplier identity stays hidden from customers (customers-never-see-suppliers):
  candidate/availability payloads to the client carry item + status only.

## 7. Testing

- **Unit:** spec-condition matcher (normalisation, units, gte/lte, missing key);
  `expandCandidates` (ordering, `when`, pinned, de-dup, bad expressions skipped);
  `resolveLine` (available / follow-up / unavailable, customer pin); context
  helpers (`requiredHp`, `travelM`, `originAr`); coverage computation (exclusions,
  expression conditions treated as wildcard).
- **E2E (real MySQL):** project creation → BOM lines with candidates; offer
  generation picks the second alternative when the first has no stock; a single
  supplier stocking alternative brands produces a SINGLE offer; coverage endpoint
  returns uncovered/dead/unsupplied; exclusion persists; legacy pattern with only
  `itemSelectionRules` still generates as before.
- **Seeder:** dry-run against a prod snapshot prints match counts per alternative;
  zero-match alternatives fail the run.

## Out of scope

Hydraulic / MRL-specific patterns, home lifts, cabins, re-expanding candidates for
existing projects (pre-launch data is disposable), automatic re-quote when stock changes.
