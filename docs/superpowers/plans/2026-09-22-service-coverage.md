# Governorate Coverage and Per-Governorate Pricing — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** The admin decides which governorates Montra serves, separately for each service type and for parts orders, and sets the inspection fee per governorate. Customers only ever see governorates that are actually served.

**Architecture:** Governorates already exist as the `Section` model (27 seeded, country EG) and already drive order shipping rates. This plan reuses them as the single source of truth and adds: a `ServiceCoverage` row per (section × service type) carrying an enable flag and an optional fee override, and an `ordersEnabled` flag on `Section` for parts orders.

**Spec:** extends `docs/superpowers/specs/2026-09-21-services-platform-design.md` (the services platform).

## Decisions (from the user, 2026-09-22)

| Question | Decision |
|---|---|
| Where do governorates come from | The existing Sections list — one list for orders, installation and maintenance. |
| A governorate that isn't served | Disappears from the customer's list entirely, with a "your governorate isn't listed? call us" line underneath. |
| The existing per-type fees in settings | Stay, as the default when a governorate has no explicit price. |
| A closed governorate for parts orders | No shipping at all: hidden at checkout and rejected by the server. |

## Global Constraints

- Worktree `/Users/mahmoodmakhloof/Projects/elevator-ecommerce/.claude/worktrees/services-platform`, branch `feat/services-platform`. Stage explicit paths; never `git add -A`.
- Every commit message ends with a blank line then exactly: `Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>`.
- Customer-facing copy is Egyptian professional Arabic, RTL-first, with English through the existing `L(ar, en)` pattern.
- Money stays Decimal in the DB and is always resolved server-side; the client never sends a fee.
- Storefront styling: tokens only (`frontend-client/MONTRA_DESIGN_SYSTEM.md`), light + dark, no horizontal scroll at 375px.
- Backend tests from `backend/`: `npx jest <path>`; e2e `npx jest --config ./test/jest-e2e.json <path> --runInBand`. The machine is memory-constrained: never run the full e2e suite alongside dev servers.

---

### Task 17: Backend — coverage model, fee resolution, order guard

**Files**
- Modify: `backend/prisma/schema.prisma`; create migration `backend/prisma/migrations/20260922120000_service_coverage/migration.sql` (generate with `prisma migrate diff` against the previous schema, as the services migration did).
- Create: `backend/src/service-requests/service-coverage.service.ts` (+ `.spec.ts`), `backend/src/service-requests/dto/service-coverage.dto.ts`.
- Modify: `backend/src/service-requests/service-requests.service.ts`, `services-config.controller.ts`, `service-requests-admin.controller.ts`, `service-requests.module.ts`, `dto/service-request.dto.ts`.
- Modify: `backend/src/orders/orders.service.ts` (+ its spec), `backend/src/sections/sections.service.ts` / `dto` (expose and filter the new flag).
- Modify: `backend/prisma/seed.ts` (seed coverage for every seeded governorate, enabled, fee null).
- Tests: `backend/test/e2e/service-requests.e2e-spec.ts`, `backend/test/e2e/orders.e2e-spec.ts` (or a focused new spec), `backend/src/superadmin/targets/*` only if a new FK demands it.

**Schema**

```prisma
model ServiceCoverage {
  id            String      @id @default(uuid())
  sectionId     String
  section       Section     @relation(fields: [sectionId], references: [id], onDelete: Cascade)
  type          ServiceType
  isEnabled     Boolean     @default(true)
  /// Null means "use the default fee from settings for this service type".
  inspectionFee Decimal?    @db.Decimal(19, 4)
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt

  @@unique([sectionId, type])
  @@index([type, isEnabled])
  @@map("service_coverage")
}
```

- `Section` gains `ordersEnabled Boolean @default(true)` and the back-relation `serviceCoverage ServiceCoverage[]`. `isActive` keeps its current meaning (the section exists at all); `ordersEnabled` is specifically "we ship parts here".
- `ServiceRequest` gains `sectionId String?` + relation (no cascade delete; keep the free-text `governorate` as the human label snapshot).

**Behaviour**

1. `ServiceCoverageService`:
   - `listPublic(type)` → enabled coverage rows joined to active sections, each with the resolved fee (`row.inspectionFee ?? settings default for that type`), ordered by Arabic name.
   - `resolveFee(sectionId, type)` → `{ section, fee }`, throwing `BadRequestException("المحافظة دي مش متاحة للخدمة دي حالياً")` when there's no enabled row or the section is inactive.
   - `minFees()` → per type, the lowest resolved fee across enabled rows (for "تبدأ من" on the marketing pages); null when a type has no coverage.
   - `listAdmin()` → every active section × all four types, including rows that don't exist yet (defaulted to disabled/null) plus `ordersEnabled`, so the admin screen renders a full grid.
   - `upsertAdmin(entries)` → bulk upsert of `{ sectionId, type, isEnabled, inspectionFee|null }`, and `setOrdersEnabled(sectionId, enabled)`.
2. `ServiceRequestsService.create` takes `sectionId` (new required DTO field, `@IsUUID()`), calls `resolveFee`, stores `sectionId`, sets `governorate` from the section's `nameAr` (ignoring any client-sent governorate string), and snapshots the resolved fee into `inspectionFee`. The old settings-only path is gone.
3. Public config: `GET /public/services/config` also returns `minFees` per type. New `GET /public/services/coverage?type=<ServiceType>` returns the governorates for that type (id, name, nameAr, fee). Both `@Public()`.
4. Admin: `GET /admin/service-requests/coverage` and `PUT /admin/service-requests/coverage` (bulk), plus `PATCH /admin/service-requests/coverage/orders` `{ sectionId, ordersEnabled }` — or a dedicated `admin/service-coverage` controller if that reads cleaner; keep ADMIN-guarded either way, and declare any literal path before `:id` routes.
5. Orders: in `orders.service.ts`, after the destination section is resolved, reject a section with `ordersEnabled === false` — `BadRequestException("مابنشحنش للمحافظة دي حالياً")` — and apply the same check in the shipping-estimate path. `SectionsService.findAll` gains an `ordersEnabled` filter so checkout can list only shippable sections.

**Tests (all required)**
- Unit: fee resolution (override wins, null falls back to settings, disabled throws, inactive section throws); `minFees` picks the lowest.
- e2e: booking into a disabled governorate → 400; booking into an enabled one snapshots the governorate's fee (not the settings default); `/public/services/coverage` hides disabled ones and needs no token; ordering to a governorate with `ordersEnabled=false` → 400, and to an enabled one still succeeds.
- Migration applies cleanly; `npx tsc --noEmit -p tsconfig.json` clean.

---

### Task 18: Admin — coverage screen

**Files:** create `frontend-admin/app/dashboard/service-coverage/page.tsx` (+ components under `frontend-admin/components/service-coverage/`); modify `frontend-admin/lib/api/client.ts`, `frontend-admin/app/dashboard/layout.tsx` (nav entry "تغطية المحافظات", near الخدمات/المناطق).

One table, a row per governorate, with:
- four service columns (تركيب جديد / إصلاح عطل / عقد صيانة / تحديث): a toggle plus a fee input; an empty fee shows the default as placeholder ("الافتراضي 1500") and saves as null.
- a fifth column "الطلبات" toggling `ordersEnabled`.
- header bulk actions: enable/disable a whole column, and a search box for the governorate name.
- one "حفظ التغييرات" that PUTs only changed rows, with a dirty-state indicator; errors surface the server message.

Mirror the existing admin table/dialog conventions (`app/dashboard/sections/page.tsx`, `components/settings/tabs/ShippingTab.tsx`). Verify with `npx tsc --noEmit`, eslint, and a live pass against the backend (toggle a governorate, set a fee, confirm it reaches the storefront).

---

### Task 19: Storefront — governorate-aware booking, pricing and checkout

**Files:** modify `frontend-client/lib/api/client.ts`, `lib/services/types.ts`, `lib/site-config.ts` (or wherever the min fees land), `components/services/booking/StepAddress.tsx`, `StepReview.tsx`, `app/services/book/BookServiceContent.tsx`, `components/services/ServiceTypeCard.tsx`, `components/services/ServiceJsonLd.tsx`, the installation/maintenance pages, `components/home/sections/*` where a fee is shown, and `app/checkout/page.tsx`. Delete `lib/services/governorates.ts` once nothing imports it.

- Booking step 3: the governorate `<select>` is populated from `GET /public/services/coverage?type=<chosen type>` (loading and error states; refetch when the type changes). The value is the section id; the request sends `sectionId`. Under the select: "محافظتك مش موجودة؟ كلمنا" linking to the contact/WhatsApp number from site config.
- The fee shown in step 3/step 4 and in the summary is the fee of the chosen governorate, not the global default. If the customer changes governorate after step 3, the review step must reflect the new fee.
- Marketing pages, `ServiceTypeCard`, the home installation/maintenance sections: show "تبدأ من {min fee}" (from `minFees`) instead of a single fee, and fall back to "السعر حسب المحافظة" when a type has no coverage. `ServiceJsonLd` offers use the min fee as `lowPrice` (or omit the offer when there's none).
- Checkout: list only sections with `ordersEnabled` (and handle the server's rejection message if a stale saved address points at a closed governorate).

Verify: `npx tsc --noEmit`, eslint, and a live pass — book into a governorate with a custom fee and confirm the created request carries that fee; confirm a closed governorate never appears in either list.

---

### Task 20: Verification and docs

- Backend: `npx tsc --noEmit -p tsconfig.json`, `npx jest`, and the e2e specs touched by Tasks 17 (service-requests, orders) — run e2e alone, nothing else heavy running, and retry once if the test DB drops out.
- Frontends: `npx tsc --noEmit`, `npm run lint`, `npm run build` for frontend-client and frontend-admin (one at a time); `npx tsc --noEmit` for frontend-trader.
- Browser pass: admin coverage screen, booking into a covered governorate, a closed governorate absent from both the booking list and checkout.
- Update `BUSINESS_OVERVIEW.html`'s services section to describe governorate coverage and per-governorate pricing, and update `docs/superpowers/specs/2026-09-21-services-platform-design.md` so the spec matches what shipped (fee per governorate, coverage gating).
