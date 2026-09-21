# Services Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Montra from a parts store into a supply, installation and maintenance platform. Customers book a paid inspection, pay it with a transfer receipt, receive a report and an online quote, and accept it with a deposit. The home page is decluttered and gets installation, maintenance and 3D cabin sections.

**Architecture:**
- **Backend:** one NestJS module, `service-requests`. It has one Prisma aggregate (`ServiceRequest` plus a 1:1 `ServiceQuote`) driven by a pure state machine and a pure quote calculator. Every status write is a conditional `updateMany`.
- **Settings:** the inspection fees live in the existing settings registry.
- **Storefront:** new `/services/*` pages and `/service-requests/*` pages.
- **Admin:** a list page and a detail page with one action panel per status.

**Tech Stack:** NestJS 10, Prisma (MySQL), class-validator, Jest (unit and e2e against real MySQL on port 3307). Next.js App Router, Tailwind with Montra tokens, framer-motion, three.js 0.186, lucide-react.

**Spec:** `docs/superpowers/specs/2026-09-21-services-platform-design.md`

## Global Constraints

- **Worktree:** `/Users/mahmoodmakhloof/Projects/elevator-ecommerce/.claude/worktrees/services-platform`, branch `feat/services-platform`. Other Claude sessions edit the main checkout. Stage explicit paths only; never `git add -A` outside `docs/`.
- **Language:** customer-facing copy is Egyptian professional Arabic, RTL-first. English equivalents go through the inline `L(ar, en)` pattern (see `frontend-client/app/design-cabin/page.tsx`).
- **Customers never see suppliers.** No new page or payload may name a trader or supplier.
- **Money:** Decimal (`@db.Decimal(19, 4)`) in the DB, computed only in `computeServiceQuote`. The inspection fee is always read server-side from settings.
- **Receipts:** uploaded through `apiClient.uploadReceipt` (private storage). Photos and report attachments go through `apiClient.uploadImage`.
- **Styling:** Montra design tokens only (`MONTRA_DESIGN_SYSTEM.md`). Must work in light and dark, and at 375px width with no horizontal scroll.
- **Commits:** end every commit message with `Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>`.
- **Backend test commands** (run from `backend/`):
  - Unit: `npx jest <path>`.
  - e2e: `npm run test:db:up` once, then `npx jest --config ./test/jest-e2e.json <path> --runInBand`.

## File map

**Backend**
- Modify: `backend/prisma/schema.prisma` (3 enums, 2 models, a User relation, 2 NotificationType values).
- Create: `backend/prisma/migrations/20260921120000_services_platform/migration.sql`.
- Create: `backend/src/service-requests/`, containing:
  - `service-quote.util.ts` and its `.spec.ts`: the pure money calculation.
  - `service-request.state.ts` and its `.spec.ts`: the pure transition table.
  - `service-settings.ts`: the fee keys and the config reader.
  - `service-requests.service.ts` and its `.spec.ts`: customer operations.
  - `service-requests-admin.service.ts` and its `.spec.ts`: admin operations.
  - `service-notifier.ts`: notification side effects.
  - `dto/service-request.dto.ts`: all DTOs.
  - `service-requests.controller.ts`, `service-requests-admin.controller.ts` and `services-config.controller.ts`.
  - `service-requests.module.ts`.
- Modify: `backend/src/app.module.ts`.
- Modify: `backend/src/settings/settings-registry.ts` (new tab and entries) and `backend/src/settings/settings-facade.service.ts` (public `getValues`).
- Modify: `backend/src/superadmin/targets/user-owned.ts` and `backend/test/helpers/purge.fixtures.ts`.
- Create: `backend/test/e2e/service-requests.e2e-spec.ts`.

**Storefront** (`frontend-client`)
- Create:
  - `lib/services/types.ts` and `lib/services/labels.ts`.
  - `components/services/*`.
  - `app/services/page.tsx`, `app/services/installation/page.tsx`, `app/services/maintenance/page.tsx`, `app/services/book/page.tsx`.
  - `app/service-requests/page.tsx` and `app/service-requests/[id]/page.tsx`.
  - `components/home/sections/*` and `components/home/HomeCabinShowcase.tsx`.
- Modify:
  - `lib/api/client.ts`, `lib/site-config.ts`.
  - `components/layout/Header.tsx`, `components/layout/Footer.tsx`.
  - `components/home/HomeContent.tsx`, `app/page.tsx`, `app/sitemap.ts`.

**Admin** (`frontend-admin`)
- Create: `app/dashboard/service-requests/page.tsx`, `app/dashboard/service-requests/[id]/page.tsx`, `components/service-requests/*`.
- Modify: `lib/api/client.ts`, `app/dashboard/layout.tsx`, `app/dashboard/settings/page.tsx`.

---

### Task 1: Schema and migration

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Create: `backend/prisma/migrations/20260921120000_services_platform/migration.sql`

**Interfaces:**
- Produces:
  - Prisma models `ServiceRequest` and `ServiceQuote`.
  - Enums `ServiceType`, `ServiceRequestStatus` and `ServiceDepositStatus`.
  - `NotificationType.SERVICE_REQUEST_CREATED` and `NotificationType.SERVICE_REQUEST_UPDATED`.
  - `User.serviceRequests`.

- [ ] **Step 1: Add the enums**, next to the other enums near `enum DepositStatus`:

```prisma
enum ServiceType {
  NEW_INSTALLATION
  REPAIR
  MAINTENANCE_CONTRACT
  MODERNIZATION
}

enum ServiceRequestStatus {
  PENDING_PAYMENT
  RECEIPT_SUBMITTED
  PAID
  SCHEDULED
  INSPECTED
  QUOTED
  ACCEPTED
  DECLINED
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

enum ServiceDepositStatus {
  NOT_DUE
  PENDING
  RECEIPT_SUBMITTED
  CONFIRMED
}
```

- [ ] **Step 2: Add the notification types.** In `enum NotificationType`, after `LISTING_PRICE_FLAGGED`, add:

```prisma
  SERVICE_REQUEST_CREATED
  SERVICE_REQUEST_UPDATED
```

- [ ] **Step 3: Add the models** at the end of the schema:

```prisma
/// One inspection-led service job: book → pay inspection → report → quote → deposit → work.
model ServiceRequest {
  id            String               @id @default(uuid())
  referenceCode String               @unique
  customerId    String
  customer      User                 @relation("ServiceRequestCustomer", fields: [customerId], references: [id])
  type          ServiceType
  status        ServiceRequestStatus @default(PENDING_PAYMENT)

  // Elevator
  buildingType       String
  floors             Int
  stops              Int?
  capacityKg         Int?
  doorType           String?
  existingBrand      String?
  problemDescription String? @db.Text
  photoUrls          Json?

  // Address
  governorate String
  city        String
  street      String
  landmark    String?
  mapUrl      String? @db.VarChar(500)

  // Contact
  contactName   String
  contactPhone  String
  altPhone      String?
  whatsapp      String?
  preferredDate DateTime?
  preferredSlot String?

  // Inspection fee (snapshotted from settings at creation)
  inspectionFee         Decimal   @db.Decimal(19, 4)
  receiptUrl            String?   @db.VarChar(500)
  receiptReference      String?
  receiptAt             DateTime?
  receiptRejectedReason String?   @db.Text
  paidAt                DateTime?
  paidConfirmedById     String?

  // Visit
  scheduledAt   DateTime?
  engineerName  String?
  engineerPhone String?

  // Report
  reportFindings       String?   @db.Text
  reportAttachmentUrls Json?
  inspectedAt          DateTime?

  // Execution deposit
  depositStatus         ServiceDepositStatus @default(NOT_DUE)
  depositAmount         Decimal?             @db.Decimal(19, 4)
  depositReceiptUrl     String?              @db.VarChar(500)
  depositReference      String?
  depositReceiptAt      DateTime?
  depositRejectedReason String?              @db.Text
  depositConfirmedAt    DateTime?
  depositConfirmedById  String?

  cancelReason String?   @db.Text
  cancelledAt  DateTime?
  completedAt  DateTime?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  quote ServiceQuote?

  @@index([customerId])
  @@index([status])
  @@index([type])
  @@map("service_requests")
}

model ServiceQuote {
  id               String         @id @default(uuid())
  requestId        String         @unique
  request          ServiceRequest @relation(fields: [requestId], references: [id], onDelete: Cascade)
  lines            Json
  subtotal         Decimal        @db.Decimal(19, 4)
  inspectionCredit Decimal        @db.Decimal(19, 4)
  total            Decimal        @db.Decimal(19, 4)
  depositPercent   Decimal        @db.Decimal(5, 2)
  depositAmount    Decimal        @db.Decimal(19, 4)
  validUntil       DateTime
  notes            String?        @db.Text
  contractMonths   Int?
  visitsPerMonth   Int?
  acceptedAt       DateTime?
  declinedAt       DateTime?
  declineReason    String?        @db.Text
  createdAt        DateTime       @default(now())
  updatedAt        DateTime       @updatedAt

  @@map("service_quotes")
}
```

- [ ] **Step 4: Add the back-relation** inside `model User`, next to its other relation lists:

```prisma
  serviceRequests ServiceRequest[] @relation("ServiceRequestCustomer")
```

- [ ] **Step 5: Validate the schema and generate the migration.** No database is needed.

```bash
cd backend
npx prisma validate
git show HEAD:backend/prisma/schema.prisma > /tmp/claude-old-schema.prisma
mkdir -p prisma/migrations/20260921120000_services_platform
npx prisma migrate diff --from-schema-datamodel /tmp/claude-old-schema.prisma \
  --to-schema-datamodel prisma/schema.prisma --script \
  > prisma/migrations/20260921120000_services_platform/migration.sql
npx prisma generate
```

Expected:
- `validate` passes.
- `migration.sql` contains `CREATE TABLE \`service_requests\``, `CREATE TABLE \`service_quotes\``, an `ALTER TABLE \`notifications\` MODIFY \`type\` ENUM(...)` statement that includes the two new values, and the two foreign keys.

- [ ] **Step 6: Apply the migration to the test DB and check nothing broke**

```bash
npm run test:db:up
npx jest --config ./test/jest-e2e.json test/e2e/notifications.e2e-spec.ts --runInBand
```

Expected: PASS. The global setup runs `migrate deploy`, so the new migration applies cleanly.

- [ ] **Step 7: Commit**

```bash
git add backend/prisma/schema.prisma backend/prisma/migrations/20260921120000_services_platform
git commit -m "feat(services): schema for inspection-led service requests and quotes"
```

---

### Task 2: Pure domain (quote calculator and state machine)

**Files:**
- Create: `backend/src/service-requests/service-quote.util.ts` and `service-quote.util.spec.ts`
- Create: `backend/src/service-requests/service-request.state.ts` and `service-request.state.spec.ts`

**Interfaces:**
- Produces:
  - `computeServiceQuote(lines: QuoteLineInput[], inspectionFee: Prisma.Decimal | number | string, depositPercent: number): ComputedQuote`
  - `QuoteLineInput = { description: string; quantity: number; unitPrice: number }`
  - `ComputedQuote = { lines: Array<QuoteLineInput & { lineTotal: string }>; subtotal: Prisma.Decimal; inspectionCredit: Prisma.Decimal; total: Prisma.Decimal; depositPercent: Prisma.Decimal; depositAmount: Prisma.Decimal }`
  - `ServiceAction` union and `nextStatus(action: ServiceAction, from: ServiceRequestStatus): ServiceRequestStatus`, which throws `BadRequestException`.
  - `ALLOWED_FROM: Record<ServiceAction, ServiceRequestStatus[]>`

- [ ] **Step 1: Write the failing tests**

`service-quote.util.spec.ts`:

```ts
import { computeServiceQuote } from './service-quote.util';

describe('computeServiceQuote', () => {
  const lines = [
    { description: 'ماكينة', quantity: 1, unitPrice: 40000 },
    { description: 'تركيب', quantity: 2, unitPrice: 5000.5 },
  ];

  it('sums lines, credits the inspection fee and computes the deposit', () => {
    const q = computeServiceQuote(lines, 1500, 30);
    expect(q.subtotal.toFixed(2)).toBe('50001.00');
    expect(q.inspectionCredit.toFixed(2)).toBe('1500.00');
    expect(q.total.toFixed(2)).toBe('48501.00');
    expect(q.depositAmount.toFixed(2)).toBe('14550.30');
    expect(q.lines[1].lineTotal).toBe('10001.00');
  });

  it('caps the credit at the subtotal so the total never goes negative', () => {
    const q = computeServiceQuote([{ description: 'x', quantity: 1, unitPrice: 300 }], 500, 30);
    expect(q.inspectionCredit.toFixed(2)).toBe('300.00');
    expect(q.total.toFixed(2)).toBe('0.00');
    expect(q.depositAmount.toFixed(2)).toBe('0.00');
  });

  it('rounds the deposit to 2 decimals', () => {
    const q = computeServiceQuote([{ description: 'x', quantity: 3, unitPrice: 333.33 }], 0, 33.33);
    expect(q.depositAmount.toFixed(2)).toBe('333.30');
  });

  it.each([
    [[], 0, 30, 'at least one line'],
    [[{ description: 'x', quantity: 0, unitPrice: 1 }], 0, 30, 'quantity'],
    [[{ description: 'x', quantity: 1, unitPrice: -1 }], 0, 30, 'price'],
    [[{ description: ' ', quantity: 1, unitPrice: 1 }], 0, 30, 'description'],
    [[{ description: 'x', quantity: 1, unitPrice: 1 }], 0, 101, 'deposit'],
    [[{ description: 'x', quantity: 1, unitPrice: 1 }], 0, -1, 'deposit'],
  ])('rejects invalid input %#', (l, fee, pct, msg) => {
    expect(() => computeServiceQuote(l as any, fee, pct)).toThrow(new RegExp(msg, 'i'));
  });
});
```

`service-request.state.spec.ts`:

```ts
import { ServiceRequestStatus as S } from '@prisma/client';
import { ALLOWED_FROM, nextStatus, ServiceAction } from './service-request.state';

describe('service request state machine', () => {
  const ALL = Object.values(S);

  it.each<[ServiceAction, S, S]>([
    ['SUBMIT_RECEIPT', S.PENDING_PAYMENT, S.RECEIPT_SUBMITTED],
    ['SUBMIT_RECEIPT', S.RECEIPT_SUBMITTED, S.RECEIPT_SUBMITTED],
    ['CONFIRM_PAYMENT', S.RECEIPT_SUBMITTED, S.PAID],
    ['REJECT_RECEIPT', S.RECEIPT_SUBMITTED, S.PENDING_PAYMENT],
    ['SCHEDULE', S.PAID, S.SCHEDULED],
    ['SCHEDULE', S.SCHEDULED, S.SCHEDULED],
    ['RECORD_REPORT', S.SCHEDULED, S.INSPECTED],
    ['RECORD_REPORT', S.INSPECTED, S.INSPECTED],
    ['PUBLISH_QUOTE', S.INSPECTED, S.QUOTED],
    ['PUBLISH_QUOTE', S.QUOTED, S.QUOTED],
    ['ACCEPT_QUOTE', S.QUOTED, S.ACCEPTED],
    ['DECLINE_QUOTE', S.QUOTED, S.DECLINED],
    ['START_WORK', S.ACCEPTED, S.IN_PROGRESS],
    ['COMPLETE', S.IN_PROGRESS, S.COMPLETED],
    ['CUSTOMER_CANCEL', S.PENDING_PAYMENT, S.CANCELLED],
    ['CUSTOMER_CANCEL', S.RECEIPT_SUBMITTED, S.CANCELLED],
    ['ADMIN_CANCEL', S.ACCEPTED, S.CANCELLED],
  ])('%s from %s goes to %s', (action, from, to) => {
    expect(nextStatus(action, from)).toBe(to);
  });

  it('rejects every transition not in the allow-list', () => {
    for (const action of Object.keys(ALLOWED_FROM) as ServiceAction[]) {
      for (const from of ALL.filter((s) => !ALLOWED_FROM[action].includes(s))) {
        expect(() => nextStatus(action, from)).toThrow();
      }
    }
  });

  it('never lets anything leave a terminal state', () => {
    for (const terminal of [S.COMPLETED, S.CANCELLED, S.DECLINED]) {
      for (const action of Object.keys(ALLOWED_FROM) as ServiceAction[]) {
        expect(ALLOWED_FROM[action]).not.toContain(terminal);
      }
    }
  });

  it('only lets the customer cancel before the fee is confirmed', () => {
    expect(ALLOWED_FROM.CUSTOMER_CANCEL).toEqual([S.PENDING_PAYMENT, S.RECEIPT_SUBMITTED]);
  });
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `cd backend && npx jest src/service-requests/service-quote.util.spec.ts src/service-requests/service-request.state.spec.ts`
Expected: FAIL with "Cannot find module".

- [ ] **Step 3: Implement**

`service-quote.util.ts`:

```ts
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const D = Prisma.Decimal;
type Dec = Prisma.Decimal;

export interface QuoteLineInput {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ComputedQuote {
  lines: Array<QuoteLineInput & { lineTotal: string }>;
  subtotal: Dec;
  inspectionCredit: Dec;
  total: Dec;
  depositPercent: Dec;
  depositAmount: Dec;
}

const money = (v: Dec) => v.toDecimalPlaces(2, D.ROUND_HALF_UP);

/**
 * The only place a service quote's money is computed. The admin screen shows a
 * live preview with the same formula, but the stored numbers always come from
 * here.
 *
 * The inspection fee is credited against the job, capped at the subtotal: a
 * tiny job can wipe out the credit, but it can never produce a negative total.
 */
export function computeServiceQuote(
  lines: QuoteLineInput[],
  inspectionFee: Dec | number | string,
  depositPercent: number,
): ComputedQuote {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new BadRequestException('A quote needs at least one line');
  }
  if (!(depositPercent >= 0 && depositPercent <= 100)) {
    throw new BadRequestException('deposit percent must be between 0 and 100');
  }

  const priced = lines.map((line, i) => {
    if (!line.description || !line.description.trim()) {
      throw new BadRequestException(`Line ${i + 1}: description is required`);
    }
    if (!(line.quantity > 0)) {
      throw new BadRequestException(`Line ${i + 1}: quantity must be greater than 0`);
    }
    if (!(line.unitPrice >= 0)) {
      throw new BadRequestException(`Line ${i + 1}: price cannot be negative`);
    }
    const lineTotal = money(new D(line.quantity).mul(line.unitPrice));
    return {
      description: line.description.trim(),
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: lineTotal.toFixed(2),
    };
  });

  const subtotal = money(priced.reduce((acc, l) => acc.add(l.lineTotal), new D(0)));
  const fee = money(new D(inspectionFee));
  const inspectionCredit = D.min(fee, subtotal);
  const total = money(subtotal.sub(inspectionCredit));
  const pct = new D(depositPercent);
  const depositAmount = money(total.mul(pct).div(100));

  return { lines: priced, subtotal, inspectionCredit, total, depositPercent: pct, depositAmount };
}
```

`service-request.state.ts`:

```ts
import { BadRequestException } from '@nestjs/common';
import { ServiceRequestStatus as S } from '@prisma/client';

export type ServiceAction =
  | 'SUBMIT_RECEIPT'
  | 'CONFIRM_PAYMENT'
  | 'REJECT_RECEIPT'
  | 'SCHEDULE'
  | 'RECORD_REPORT'
  | 'PUBLISH_QUOTE'
  | 'ACCEPT_QUOTE'
  | 'DECLINE_QUOTE'
  | 'START_WORK'
  | 'COMPLETE'
  | 'CUSTOMER_CANCEL'
  | 'ADMIN_CANCEL';

/**
 * The whole lifecycle as an allow-list. Anything not listed here is refused,
 * so a new status can't quietly become reachable. Deposit-receipt moves don't
 * change the request status and are guarded in the service instead.
 */
export const ALLOWED_FROM: Record<ServiceAction, S[]> = {
  SUBMIT_RECEIPT: [S.PENDING_PAYMENT, S.RECEIPT_SUBMITTED],
  CONFIRM_PAYMENT: [S.RECEIPT_SUBMITTED],
  REJECT_RECEIPT: [S.RECEIPT_SUBMITTED],
  SCHEDULE: [S.PAID, S.SCHEDULED],
  RECORD_REPORT: [S.SCHEDULED, S.INSPECTED],
  PUBLISH_QUOTE: [S.INSPECTED, S.QUOTED],
  ACCEPT_QUOTE: [S.QUOTED],
  DECLINE_QUOTE: [S.QUOTED],
  START_WORK: [S.ACCEPTED],
  COMPLETE: [S.IN_PROGRESS],
  CUSTOMER_CANCEL: [S.PENDING_PAYMENT, S.RECEIPT_SUBMITTED],
  ADMIN_CANCEL: [
    S.PENDING_PAYMENT,
    S.RECEIPT_SUBMITTED,
    S.PAID,
    S.SCHEDULED,
    S.INSPECTED,
    S.QUOTED,
    S.ACCEPTED,
  ],
};

const TARGET: Record<ServiceAction, S> = {
  SUBMIT_RECEIPT: S.RECEIPT_SUBMITTED,
  CONFIRM_PAYMENT: S.PAID,
  REJECT_RECEIPT: S.PENDING_PAYMENT,
  SCHEDULE: S.SCHEDULED,
  RECORD_REPORT: S.INSPECTED,
  PUBLISH_QUOTE: S.QUOTED,
  ACCEPT_QUOTE: S.ACCEPTED,
  DECLINE_QUOTE: S.DECLINED,
  START_WORK: S.IN_PROGRESS,
  COMPLETE: S.COMPLETED,
  CUSTOMER_CANCEL: S.CANCELLED,
  ADMIN_CANCEL: S.CANCELLED,
};

export function nextStatus(action: ServiceAction, from: S): S {
  if (!ALLOWED_FROM[action].includes(from)) {
    throw new BadRequestException(`Cannot ${action} a service request that is ${from}`);
  }
  return TARGET[action];
}
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npx jest src/service-requests/`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/service-requests/service-quote.util.ts backend/src/service-requests/service-quote.util.spec.ts backend/src/service-requests/service-request.state.ts backend/src/service-requests/service-request.state.spec.ts
git commit -m "feat(services): quote calculator and lifecycle allow-list"
```

---

### Task 3: Services settings

**Files:**
- Modify: `backend/src/settings/settings-registry.ts`
- Modify: `backend/src/settings/settings-facade.service.ts`
- Create: `backend/src/service-requests/service-settings.ts`
- Test: `backend/src/settings/settings-facade.service.spec.ts` (extend it)

**Interfaces:**
- Produces:
  - A `"services"` value in `SettingTabId`.
  - Registry keys `services.feeNewInstallation`, `services.feeRepair`, `services.feeMaintenanceContract`, `services.feeModernization`, `services.depositPercent` and `services.emergencyPhone`, all with `isPublic: true`.
  - `SettingsFacadeService.getValues(keys: string[]): Promise<Record<string, string>>`
  - `SERVICE_FEE_KEYS: Record<ServiceType, string>`
  - `readServicesConfig(facade: SettingsFacadeService): Promise<ServicesConfig>`, where `ServicesConfig = { fees: Record<ServiceType, number>; depositPercent: number; emergencyPhone: string }`

- [ ] **Step 1: Write the failing test.** Append it to `settings-facade.service.spec.ts` and mirror how that file builds the service with a mocked prisma (read the top of the file first):

```ts
  describe('services settings', () => {
    it('declares every service fee as a public number on the services tab', () => {
      const { SETTINGS_REGISTRY } = require('./settings-registry');
      for (const key of [
        'services.feeNewInstallation',
        'services.feeRepair',
        'services.feeMaintenanceContract',
        'services.feeModernization',
        'services.depositPercent',
      ]) {
        const d = SETTINGS_REGISTRY.find((x: any) => x.key === key);
        expect(d).toMatchObject({ type: 'number', tab: 'services', store: 'system', isPublic: true });
        expect(Number(d.defaultValue)).toBeGreaterThan(0);
      }
    });

    it('getValues falls back to the registry default when nothing is stored', async () => {
      // Use the same mocked-prisma setup as the rest of this file: both findMany calls return [].
      const values = await service.getValues(['services.feeRepair']);
      expect(values).toEqual({ 'services.feeRepair': '500' });
    });
  });
```

If the file's variable for the service under test is not `service`, use its actual name.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npx jest src/settings/settings-facade.service.spec.ts`
Expected: FAIL (no services entries, and `getValues` is not a function).

- [ ] **Step 3: Implement**

In `settings-registry.ts`:
- Change the tab type to `export type SettingTabId = "contact" | "company" | "services";`.
- Append this tab to `SETTING_TABS`:

```ts
  {
    id: "services",
    label: "الخدمات والمعاينات",
    description:
      "أسعار المعاينة لكل نوع خدمة (بتظهر للعملاء وقت الحجز)، ونسبة المقدم المطلوبة لبدء التنفيذ، ورقم الطوارئ.",
  },
```

Then append these entries to `SETTINGS_REGISTRY`, before the closing `];`:

```ts
  // --------------------------------------------------------------- services
  {
    key: "services.feeNewInstallation",
    store: "system",
    type: "number",
    tab: "services",
    label: "سعر معاينة التركيب الجديد (ج.م)",
    description: "بيدفعه العميل عشان يأكد حجز معاينة لتركيب أسانسير جديد، وبيتخصم من قيمة التنفيذ لو كمّل.",
    isPublic: true,
    defaultValue: "1500",
  },
  {
    key: "services.feeRepair",
    store: "system",
    type: "number",
    tab: "services",
    label: "سعر معاينة إصلاح عطل (ج.م)",
    isPublic: true,
    defaultValue: "500",
  },
  {
    key: "services.feeMaintenanceContract",
    store: "system",
    type: "number",
    tab: "services",
    label: "سعر معاينة عقد الصيانة الدورية (ج.م)",
    isPublic: true,
    defaultValue: "750",
  },
  {
    key: "services.feeModernization",
    store: "system",
    type: "number",
    tab: "services",
    label: "سعر معاينة التحديث والتجديد (ج.م)",
    isPublic: true,
    defaultValue: "1000",
  },
  {
    key: "services.depositPercent",
    store: "system",
    type: "number",
    tab: "services",
    label: "نسبة مقدم التنفيذ (%)",
    description: "النسبة الافتراضية من صافي عرض السعر اللي العميل بيدفعها عشان التنفيذ يبدأ. ممكن تتغير في كل عرض.",
    isPublic: true,
    defaultValue: "30",
  },
  {
    key: "services.emergencyPhone",
    store: "system",
    type: "phone",
    tab: "services",
    label: "رقم طوارئ الصيانة",
    description: "لو فاضي، الموقع بيستخدم تليفون المبيعات.",
    placeholder: "+20 100 000 0000",
    isPublic: true,
  },
```

In `settings-facade.service.ts`, add this public method directly above `readValues`:

```ts
  /** Values for specific registry keys (stored value, else registry default). */
  async getValues(keys: string[]): Promise<Record<string, string>> {
    const definitions = keys
      .map((key) => getSettingDefinition(key))
      .filter((d): d is SettingDefinition => Boolean(d));
    return this.readValues(definitions);
  }
```

Create `backend/src/service-requests/service-settings.ts`:

```ts
import { ServiceType } from '@prisma/client';
import { SettingsFacadeService } from '../settings/settings-facade.service';

export const SERVICE_FEE_KEYS: Record<ServiceType, string> = {
  NEW_INSTALLATION: 'services.feeNewInstallation',
  REPAIR: 'services.feeRepair',
  MAINTENANCE_CONTRACT: 'services.feeMaintenanceContract',
  MODERNIZATION: 'services.feeModernization',
};

export interface ServicesConfig {
  fees: Record<ServiceType, number>;
  depositPercent: number;
  emergencyPhone: string;
}

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export async function readServicesConfig(facade: SettingsFacadeService): Promise<ServicesConfig> {
  const v = await facade.getValues([
    ...Object.values(SERVICE_FEE_KEYS),
    'services.depositPercent',
    'services.emergencyPhone',
    'contact.phonePrimary',
  ]);
  const fees = Object.fromEntries(
    (Object.keys(SERVICE_FEE_KEYS) as ServiceType[]).map((t) => [t, num(v[SERVICE_FEE_KEYS[t]], 0)]),
  ) as Record<ServiceType, number>;
  return {
    fees,
    depositPercent: Math.min(100, num(v['services.depositPercent'], 30)),
    emergencyPhone: v['services.emergencyPhone'] || v['contact.phonePrimary'] || '',
  };
}
```

- [ ] **Step 4: Run the settings tests and confirm they pass**

Run: `npx jest src/settings/`
Expected: PASS. If an existing test asserts `SETTING_TABS` has exactly 2 tabs, update it to 3. That change is intended.

- [ ] **Step 5: Commit**

```bash
git add backend/src/settings/settings-registry.ts backend/src/settings/settings-facade.service.ts backend/src/settings/settings-facade.service.spec.ts backend/src/service-requests/service-settings.ts
git commit -m "feat(services): inspection fees and deposit percent as admin settings"
```

---

### Task 4: Customer service, notifier and DTOs

**Files:**
- Create: `backend/src/service-requests/dto/service-request.dto.ts`
- Create: `backend/src/service-requests/service-notifier.ts`
- Create: `backend/src/service-requests/service-requests.service.ts` and `service-requests.service.spec.ts`

**Interfaces:**
- Consumes: `nextStatus` (Task 2) and `readServicesConfig` (Task 3).
- Produces: class `ServiceRequestsService` with these methods:
  - `getPublicConfig(): Promise<ServicesConfig & { paymentDetails: unknown }>`
  - `create(userId: string, dto: CreateServiceRequestDto)`
  - `listMine(userId: string)`
  - `getMine(userId: string, id: string)`
  - `submitReceipt(userId: string, id: string, dto: ServiceReceiptDto)`
  - `acceptQuote(userId: string, id: string)`
  - `declineQuote(userId: string, id: string, reason?: string)`
  - `submitDepositReceipt(userId: string, id: string, dto: ServiceReceiptDto)`
  - `cancel(userId: string, id: string)`
  - Every method returns the request with `quote` included.
- Produces: class `ServiceNotifier` with `toCustomer(req: { id: string; customerId: string; referenceCode: string }, title: string, message: string): Promise<void>` and `toAdmin(req: { id: string; referenceCode: string }, title: string, message: string, created?: boolean): Promise<void>`.
- Produces: DTO classes `CreateServiceRequestDto`, `ServiceReceiptDto`, `DeclineQuoteDto`, `ReasonDto`, `ScheduleVisitDto`, `RecordReportDto`, `QuoteLineDto`, `UpsertQuoteDto` and `AdminListQueryDto`.

- [ ] **Step 1: Write the DTOs** in `dto/service-request.dto.ts`:

```ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ServiceRequestStatus, ServiceType } from '@prisma/client';
import { SubmitPaymentReceiptDto } from '../../orders/dto/submit-payment-receipt.dto';

export const BUILDING_TYPES = ['RESIDENTIAL', 'COMMERCIAL', 'MEDICAL', 'HOTEL', 'OTHER'] as const;
export const VISIT_SLOTS = ['MORNING', 'AFTERNOON', 'EVENING'] as const;
const PHONE = /^\+?[\d\s()-]{7,20}$/;
const HTTP_URL = /^https?:\/\/[^\s]+$/;
const UPLOAD_URL = /^(?:https?:\/\/[^\s]+|\/uploads\/[^\s]+)$/;

export class CreateServiceRequestDto {
  @ApiProperty({ enum: ServiceType }) @IsEnum(ServiceType) type: ServiceType;

  @ApiProperty({ enum: BUILDING_TYPES }) @IsIn(BUILDING_TYPES as unknown as string[]) buildingType: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(200) floors: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(2) @Max(200) stops?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(100) @Max(10000) capacityKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) doorType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) existingBrand?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(3000) problemDescription?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(8)
  @IsString({ each: true }) @MaxLength(500, { each: true }) @Matches(UPLOAD_URL, { each: true })
  photoUrls?: string[];

  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) governorate: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) city: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(300) street: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) landmark?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(HTTP_URL) @MaxLength(500) mapUrl?: string;

  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) contactName: string;
  @ApiProperty() @Matches(PHONE) contactPhone: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) altPhone?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) whatsapp?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() preferredDate?: string;
  @ApiPropertyOptional({ enum: VISIT_SLOTS }) @IsOptional() @IsIn(VISIT_SLOTS as unknown as string[]) preferredSlot?: string;
}

/** Same receipt rule as an order payment receipt. */
export class ServiceReceiptDto extends SubmitPaymentReceiptDto {}

export class DeclineQuoteDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class ReasonDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class ScheduleVisitDto {
  @ApiProperty() @IsDateString() scheduledAt: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) engineerName: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) engineerPhone?: string;
}

export class RecordReportDto {
  @ApiProperty() @IsString() @MinLength(10) @MaxLength(8000) findings: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(10)
  @IsString({ each: true }) @MaxLength(500, { each: true }) @Matches(UPLOAD_URL, { each: true })
  attachmentUrls?: string[];
}

export class QuoteLineDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(300) description: string;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0.01) @Max(100000) quantity: number;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0) @Max(100000000) unitPrice: number;
}

export class UpsertQuoteDto {
  @ApiProperty({ type: [QuoteLineDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => QuoteLineDto)
  lines: QuoteLineDto[];
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) depositPercent?: number;
  @ApiProperty() @IsDateString() validUntil: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) contractMonths?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(8) visitsPerMonth?: number;
}

export class AdminListQueryDto {
  @ApiPropertyOptional({ enum: ServiceRequestStatus }) @IsOptional() @IsEnum(ServiceRequestStatus) status?: ServiceRequestStatus;
  @ApiPropertyOptional({ enum: ServiceType }) @IsOptional() @IsEnum(ServiceType) type?: ServiceType;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}
```

- [ ] **Step 2: Write the notifier** in `service-notifier.ts`:

```ts
import { Injectable, Logger } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';

/** Notification side effects. A failed notification never fails the business write. */
@Injectable()
export class ServiceNotifier {
  private readonly logger = new Logger(ServiceNotifier.name);
  constructor(private readonly notifications: NotificationsService) {}

  async toCustomer(req: { id: string; customerId: string; referenceCode: string }, title: string, message: string) {
    try {
      await this.notifications.create({
        userId: req.customerId,
        type: NotificationType.SERVICE_REQUEST_UPDATED,
        title,
        message,
        link: `/service-requests/${req.id}`,
        metadata: { serviceRequestId: req.id, referenceCode: req.referenceCode },
      });
    } catch (err) {
      this.logger.error(`Customer notification failed for service request ${req.id}`, err as Error);
    }
  }

  async toAdmin(req: { id: string; referenceCode: string }, title: string, message: string, created = false) {
    try {
      await this.notifications.create({
        type: created ? NotificationType.SERVICE_REQUEST_CREATED : NotificationType.SERVICE_REQUEST_UPDATED,
        title,
        message,
        link: `/dashboard/service-requests/${req.id}`,
        metadata: { serviceRequestId: req.id, referenceCode: req.referenceCode },
      });
    } catch (err) {
      this.logger.error(`Admin notification failed for service request ${req.id}`, err as Error);
    }
  }
}
```

- [ ] **Step 3: Write the failing unit tests** in `service-requests.service.spec.ts`. They build the service directly with hand-rolled mocks:

```ts
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ServiceRequestsService } from './service-requests.service';

const REQ = {
  id: 'r1',
  customerId: 'u1',
  referenceCode: 'SRV-ABC',
  status: 'PENDING_PAYMENT',
  depositStatus: 'NOT_DUE',
  inspectionFee: new Prisma.Decimal(500),
  quote: null as any,
};

function build(overrides: Partial<typeof REQ> = {}) {
  const row = { ...REQ, ...overrides };
  const prisma: any = {
    serviceRequest: {
      create: jest.fn(async ({ data }) => ({ ...row, ...data, id: 'r1' })),
      findUnique: jest.fn(async () => row),
      findMany: jest.fn(async () => [row]),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    serviceQuote: { update: jest.fn(async () => ({})) },
    $transaction: jest.fn(async (fn: any) => fn(prisma)),
    systemSetting: { findUnique: jest.fn(async () => null) },
  };
  const facade: any = {
    getValues: jest.fn(async () => ({
      'services.feeNewInstallation': '1500',
      'services.feeRepair': '650',
      'services.feeMaintenanceContract': '750',
      'services.feeModernization': '1000',
      'services.depositPercent': '30',
      'services.emergencyPhone': '',
      'contact.phonePrimary': '+201000000000',
    })),
  };
  const notifier: any = { toCustomer: jest.fn(), toAdmin: jest.fn() };
  return { svc: new ServiceRequestsService(prisma, facade, notifier), prisma, notifier, row };
}

const dto: any = {
  type: 'REPAIR', buildingType: 'RESIDENTIAL', floors: 6, governorate: 'القاهرة', city: 'مدينة نصر',
  street: '12 شارع مكرم عبيد', contactName: 'أحمد', contactPhone: '01000000000',
};

describe('ServiceRequestsService (customer)', () => {
  it('create snapshots the fee for the type from settings', async () => {
    const { svc, prisma, notifier } = build();
    await svc.create('u1', dto);
    const data = prisma.serviceRequest.create.mock.calls[0][0].data;
    expect(data.inspectionFee).toBe(650);
    expect(data.customerId).toBe('u1');
    expect(data.status).toBe('PENDING_PAYMENT');
    expect(data.referenceCode).toMatch(/^SRV-[A-Z0-9]{8}$/);
    expect(notifier.toAdmin).toHaveBeenCalled();
  });

  it('getMine hides other customers\' requests behind 404', async () => {
    const { svc } = build({ customerId: 'someone-else' });
    await expect(svc.getMine('u1', 'r1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('submitReceipt is a guarded write from the current status', async () => {
    const { svc, prisma } = build();
    await svc.submitReceipt('u1', 'r1', { receiptUrl: 'https://x/r.png' } as any);
    const call = prisma.serviceRequest.updateMany.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'r1', status: 'PENDING_PAYMENT' });
    expect(call.data.status).toBe('RECEIPT_SUBMITTED');
    expect(call.data.receiptRejectedReason).toBeNull();
  });

  it('a lost race surfaces as a conflict', async () => {
    const { svc, prisma } = build();
    prisma.serviceRequest.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(svc.submitReceipt('u1', 'r1', { receiptUrl: 'https://x/r.png' } as any)).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses to accept an expired quote', async () => {
    const { svc } = build({
      status: 'QUOTED',
      quote: { id: 'q1', validUntil: new Date(Date.now() - 1000), depositAmount: new Prisma.Decimal(100) },
    });
    await expect(svc.acceptQuote('u1', 'r1')).rejects.toThrow(/expired/i);
  });

  it('accepting a quote with a deposit waits for the deposit', async () => {
    const { svc, prisma } = build({
      status: 'QUOTED',
      quote: { id: 'q1', validUntil: new Date(Date.now() + 86400000), depositAmount: new Prisma.Decimal(100) },
    });
    await svc.acceptQuote('u1', 'r1');
    const data = prisma.serviceRequest.updateMany.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: 'ACCEPTED', depositStatus: 'PENDING' });
  });

  it('accepting a zero-deposit quote starts the work immediately', async () => {
    const { svc, prisma } = build({
      status: 'QUOTED',
      quote: { id: 'q1', validUntil: new Date(Date.now() + 86400000), depositAmount: new Prisma.Decimal(0) },
    });
    await svc.acceptQuote('u1', 'r1');
    const data = prisma.serviceRequest.updateMany.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: 'IN_PROGRESS', depositStatus: 'CONFIRMED' });
  });

  it('deposit receipt only while ACCEPTED with a deposit due', async () => {
    const { svc } = build({ status: 'QUOTED' });
    await expect(svc.submitDepositReceipt('u1', 'r1', { receiptUrl: 'https://x/r.png' } as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('customer cannot cancel once the fee is confirmed', async () => {
    const { svc } = build({ status: 'PAID' });
    await expect(svc.cancel('u1', 'r1')).rejects.toBeInstanceOf(BadRequestException);
  });
});
```

- [ ] **Step 4: Run the tests and confirm they fail**

Run: `npx jest src/service-requests/service-requests.service.spec.ts`
Expected: FAIL with "Cannot find module './service-requests.service'".

- [ ] **Step 5: Implement** `service-requests.service.ts`:

```ts
import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ServiceRequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsFacadeService } from '../settings/settings-facade.service';
import { POLICY_KEYS, getJsonSetting } from '../common/platform-settings.util';
import { nextStatus } from './service-request.state';
import { readServicesConfig } from './service-settings';
import { ServiceNotifier } from './service-notifier';
import { CreateServiceRequestDto, ServiceReceiptDto } from './dto/service-request.dto';

export const WITH_QUOTE = { quote: true } as const;

@Injectable()
export class ServiceRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsFacadeService,
    private readonly notifier: ServiceNotifier,
  ) {}

  async getPublicConfig() {
    const config = await readServicesConfig(this.settings);
    const paymentDetails = await getJsonSetting(this.prisma, POLICY_KEYS.PLATFORM_BANK_DETAILS);
    return { ...config, paymentDetails };
  }

  async create(userId: string, dto: CreateServiceRequestDto) {
    const { fees } = await readServicesConfig(this.settings);
    const created = await this.prisma.serviceRequest.create({
      data: {
        referenceCode: `SRV-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`,
        customerId: userId,
        type: dto.type,
        status: ServiceRequestStatus.PENDING_PAYMENT,
        buildingType: dto.buildingType,
        floors: dto.floors,
        stops: dto.stops ?? null,
        capacityKg: dto.capacityKg ?? null,
        doorType: dto.doorType ?? null,
        existingBrand: dto.existingBrand ?? null,
        problemDescription: dto.problemDescription ?? null,
        photoUrls: dto.photoUrls ?? [],
        governorate: dto.governorate,
        city: dto.city,
        street: dto.street,
        landmark: dto.landmark ?? null,
        mapUrl: dto.mapUrl ?? null,
        contactName: dto.contactName,
        contactPhone: dto.contactPhone,
        altPhone: dto.altPhone ?? null,
        whatsapp: dto.whatsapp ?? null,
        preferredDate: dto.preferredDate ? new Date(dto.preferredDate) : null,
        preferredSlot: dto.preferredSlot ?? null,
        // The fee is ALWAYS read from settings here. The client never sends it.
        inspectionFee: fees[dto.type],
      },
      include: WITH_QUOTE,
    });
    await this.notifier.toAdmin(
      created,
      'طلب معاينة جديد',
      `طلب ${created.referenceCode} من ${created.contactName} (${created.city}). في انتظار إيصال رسوم المعاينة.`,
      true,
    );
    return created;
  }

  listMine(userId: string) {
    return this.prisma.serviceRequest.findMany({
      where: { customerId: userId },
      orderBy: { createdAt: 'desc' },
      include: WITH_QUOTE,
    });
  }

  async getMine(userId: string, id: string) {
    const req = await this.prisma.serviceRequest.findUnique({ where: { id }, include: WITH_QUOTE });
    // 404, not 403: another customer's request id must not be confirmable.
    if (!req || req.customerId !== userId) throw new NotFoundException('Service request not found');
    return req;
  }

  async submitReceipt(userId: string, id: string, dto: ServiceReceiptDto) {
    const req = await this.getMine(userId, id);
    const to = nextStatus('SUBMIT_RECEIPT', req.status);
    const updated = await this.guardedUpdate(id, { status: req.status }, {
      status: to,
      receiptUrl: dto.receiptUrl,
      receiptReference: dto.reference ?? null,
      receiptAt: new Date(),
      receiptRejectedReason: null,
    });
    await this.notifier.toAdmin(req, 'إيصال رسوم معاينة للمراجعة', `العميل رفع إيصال رسوم المعاينة للطلب ${req.referenceCode}.`);
    return updated;
  }

  async acceptQuote(userId: string, id: string) {
    const req = await this.getMine(userId, id);
    nextStatus('ACCEPT_QUOTE', req.status);
    const quote = req.quote;
    if (!quote) throw new BadRequestException('No quote to accept');
    if (quote.validUntil.getTime() < Date.now()) {
      throw new BadRequestException('This quote has expired — ask us for an updated one');
    }
    const noDeposit = new Prisma.Decimal(quote.depositAmount).lte(0);
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.serviceRequest.updateMany({
        where: { id, status: ServiceRequestStatus.QUOTED },
        data: noDeposit
          ? { status: 'IN_PROGRESS', depositStatus: 'CONFIRMED', depositAmount: 0, depositConfirmedAt: now }
          : { status: 'ACCEPTED', depositStatus: 'PENDING', depositAmount: quote.depositAmount },
      });
      if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
      await tx.serviceQuote.update({ where: { id: quote.id }, data: { acceptedAt: now } });
      return tx.serviceRequest.findUnique({ where: { id }, include: WITH_QUOTE });
    });
    await this.notifier.toAdmin(req, 'تمت الموافقة على عرض سعر', `العميل وافق على عرض السعر للطلب ${req.referenceCode}.`);
    return updated;
  }

  async declineQuote(userId: string, id: string, reason?: string) {
    const req = await this.getMine(userId, id);
    const to = nextStatus('DECLINE_QUOTE', req.status);
    const updated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.serviceRequest.updateMany({
        where: { id, status: req.status },
        data: { status: to },
      });
      if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
      if (req.quote) {
        await tx.serviceQuote.update({
          where: { id: req.quote.id },
          data: { declinedAt: new Date(), declineReason: reason ?? null },
        });
      }
      return tx.serviceRequest.findUnique({ where: { id }, include: WITH_QUOTE });
    });
    await this.notifier.toAdmin(req, 'تم رفض عرض سعر', `العميل رفض عرض السعر للطلب ${req.referenceCode}${reason ? `: ${reason}` : ''}.`);
    return updated;
  }

  async submitDepositReceipt(userId: string, id: string, dto: ServiceReceiptDto) {
    const req = await this.getMine(userId, id);
    if (
      req.status !== ServiceRequestStatus.ACCEPTED ||
      (req.depositStatus !== 'PENDING' && req.depositStatus !== 'RECEIPT_SUBMITTED')
    ) {
      throw new BadRequestException(`No deposit is due on a ${req.status} request`);
    }
    const updated = await this.guardedUpdate(
      id,
      { status: ServiceRequestStatus.ACCEPTED, depositStatus: req.depositStatus },
      {
        depositStatus: 'RECEIPT_SUBMITTED',
        depositReceiptUrl: dto.receiptUrl,
        depositReference: dto.reference ?? null,
        depositReceiptAt: new Date(),
        depositRejectedReason: null,
      },
    );
    await this.notifier.toAdmin(req, 'إيصال مقدم تنفيذ للمراجعة', `العميل رفع إيصال مقدم التنفيذ للطلب ${req.referenceCode}.`);
    return updated;
  }

  async cancel(userId: string, id: string) {
    const req = await this.getMine(userId, id);
    const to = nextStatus('CUSTOMER_CANCEL', req.status);
    const updated = await this.guardedUpdate(id, { status: req.status }, {
      status: to,
      cancelledAt: new Date(),
      cancelReason: 'ألغاه العميل',
    });
    await this.notifier.toAdmin(req, 'تم إلغاء طلب معاينة', `العميل ألغى الطلب ${req.referenceCode}.`);
    return updated;
  }

  /** Conditional write: fails with 409 if another request moved the row first. */
  private async guardedUpdate(
    id: string,
    where: Prisma.ServiceRequestWhereInput,
    data: Prisma.ServiceRequestUpdateManyMutationInput,
  ) {
    const { count } = await this.prisma.serviceRequest.updateMany({ where: { id, ...where }, data });
    if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
    return this.prisma.serviceRequest.findUnique({ where: { id }, include: WITH_QUOTE });
  }
}
```

- [ ] **Step 6: Run the tests and confirm they pass**

Run: `npx jest src/service-requests/`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/src/service-requests/dto backend/src/service-requests/service-notifier.ts backend/src/service-requests/service-requests.service.ts backend/src/service-requests/service-requests.service.spec.ts
git commit -m "feat(services): customer booking, receipts and quote acceptance"
```

---

### Task 5: Admin service

**Files:**
- Create: `backend/src/service-requests/service-requests-admin.service.ts` and `service-requests-admin.service.spec.ts`

**Interfaces:**
- Consumes: `nextStatus`, `computeServiceQuote`, `readServicesConfig`, `ServiceNotifier`, `WITH_QUOTE`, and the DTOs from Task 4.
- Produces: class `ServiceRequestsAdminService` with these methods:
  - `list(q: AdminListQueryDto): Promise<{ data; total; page; limit }>`
  - `getOne(id: string)`
  - `actionCount(): Promise<number>`
  - `confirmPayment(id: string, adminId: string)`
  - `rejectReceipt(id: string, reason: string)`
  - `schedule(id: string, dto: ScheduleVisitDto)`
  - `recordReport(id: string, dto: RecordReportDto)`
  - `upsertQuote(id: string, dto: UpsertQuoteDto)`
  - `confirmDeposit(id: string, adminId: string)`
  - `rejectDeposit(id: string, reason: string)`
  - `complete(id: string)`
  - `cancel(id: string, reason: string)`

- [ ] **Step 1: Write the failing tests** in `service-requests-admin.service.spec.ts`:

```ts
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ServiceRequestsAdminService } from './service-requests-admin.service';

function build(row: any) {
  const prisma: any = {
    serviceRequest: {
      findUnique: jest.fn(async () => row),
      findMany: jest.fn(async () => [row]),
      count: jest.fn(async () => 1),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    serviceQuote: { upsert: jest.fn(async () => ({})) },
    $transaction: jest.fn(async (fn: any) => fn(prisma)),
  };
  const facade: any = { getValues: jest.fn(async () => ({ 'services.depositPercent': '30' })) };
  const notifier: any = { toCustomer: jest.fn(), toAdmin: jest.fn() };
  return { svc: new ServiceRequestsAdminService(prisma, facade, notifier), prisma, notifier };
}

const base = { id: 'r1', customerId: 'u1', referenceCode: 'SRV-1', inspectionFee: new Prisma.Decimal(1500), quote: null };

describe('ServiceRequestsAdminService', () => {
  it('confirmPayment requires a receipt on file', async () => {
    const { svc } = build({ ...base, status: 'RECEIPT_SUBMITTED', receiptUrl: null });
    await expect(svc.confirmPayment('r1', 'a1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('confirmPayment moves RECEIPT_SUBMITTED → PAID and tells the customer', async () => {
    const { svc, prisma, notifier } = build({ ...base, status: 'RECEIPT_SUBMITTED', receiptUrl: 'https://x/r.png' });
    await svc.confirmPayment('r1', 'a1');
    const call = prisma.serviceRequest.updateMany.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'r1', status: 'RECEIPT_SUBMITTED' });
    expect(call.data).toMatchObject({ status: 'PAID', paidConfirmedById: 'a1' });
    expect(notifier.toCustomer).toHaveBeenCalled();
  });

  it('rejectReceipt sends the request back to PENDING_PAYMENT with the reason', async () => {
    const { svc, prisma } = build({ ...base, status: 'RECEIPT_SUBMITTED' });
    await svc.rejectReceipt('r1', 'المبلغ ناقص');
    expect(prisma.serviceRequest.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'PENDING_PAYMENT',
      receiptRejectedReason: 'المبلغ ناقص',
    });
  });

  it('upsertQuote stores computed money with the inspection credit', async () => {
    const { svc, prisma } = build({ ...base, status: 'INSPECTED' });
    await svc.upsertQuote('r1', {
      lines: [{ description: 'تركيب', quantity: 1, unitPrice: 100000 }],
      validUntil: new Date(Date.now() + 7 * 86400000).toISOString(),
    } as any);
    const { create } = prisma.serviceQuote.upsert.mock.calls[0][0];
    expect(create.subtotal.toFixed(2)).toBe('100000.00');
    expect(create.inspectionCredit.toFixed(2)).toBe('1500.00');
    expect(create.total.toFixed(2)).toBe('98500.00');
    expect(create.depositAmount.toFixed(2)).toBe('29550.00');
    expect(prisma.serviceRequest.updateMany.mock.calls[0][0].data.status).toBe('QUOTED');
  });

  it('upsertQuote refuses a validity date in the past', async () => {
    const { svc } = build({ ...base, status: 'INSPECTED' });
    await expect(
      svc.upsertQuote('r1', { lines: [{ description: 'x', quantity: 1, unitPrice: 1 }], validUntil: '2020-01-01T00:00:00Z' } as any),
    ).rejects.toThrow(/future/i);
  });

  it('revising a quote clears a previous accept/decline', async () => {
    const { svc, prisma } = build({ ...base, status: 'QUOTED', quote: { id: 'q1' } });
    await svc.upsertQuote('r1', {
      lines: [{ description: 'x', quantity: 1, unitPrice: 5000 }],
      validUntil: new Date(Date.now() + 86400000).toISOString(),
    } as any);
    expect(prisma.serviceQuote.upsert.mock.calls[0][0].update).toMatchObject({ acceptedAt: null, declinedAt: null, declineReason: null });
  });

  it('confirmDeposit only when a deposit receipt is waiting', async () => {
    const { svc } = build({ ...base, status: 'ACCEPTED', depositStatus: 'PENDING' });
    await expect(svc.confirmDeposit('r1', 'a1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('confirmDeposit starts the work', async () => {
    const { svc, prisma } = build({ ...base, status: 'ACCEPTED', depositStatus: 'RECEIPT_SUBMITTED' });
    await svc.confirmDeposit('r1', 'a1');
    const call = prisma.serviceRequest.updateMany.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'r1', status: 'ACCEPTED', depositStatus: 'RECEIPT_SUBMITTED' });
    expect(call.data).toMatchObject({ status: 'IN_PROGRESS', depositStatus: 'CONFIRMED', depositConfirmedById: 'a1' });
  });

  it('cannot cancel a job that is already in progress', async () => {
    const { svc } = build({ ...base, status: 'IN_PROGRESS' });
    await expect(svc.cancel('r1', 'سبب')).rejects.toBeInstanceOf(BadRequestException);
  });
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `npx jest src/service-requests/service-requests-admin.service.spec.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement** `service-requests-admin.service.ts`:

```ts
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ServiceRequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsFacadeService } from '../settings/settings-facade.service';
import { nextStatus } from './service-request.state';
import { computeServiceQuote } from './service-quote.util';
import { readServicesConfig } from './service-settings';
import { ServiceNotifier } from './service-notifier';
import { WITH_QUOTE } from './service-requests.service';
import { AdminListQueryDto, RecordReportDto, ScheduleVisitDto, UpsertQuoteDto } from './dto/service-request.dto';

const ADMIN_INCLUDE = {
  quote: true,
  customer: { select: { id: true, name: true, email: true, phone: true } },
} as const;

@Injectable()
export class ServiceRequestsAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsFacadeService,
    private readonly notifier: ServiceNotifier,
  ) {}

  async list(q: AdminListQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const term = q.q?.trim();
    const where: Prisma.ServiceRequestWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.type ? { type: q.type } : {}),
      ...(term
        ? { OR: [{ referenceCode: { contains: term } }, { contactName: { contains: term } }, { contactPhone: { contains: term } }] }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.serviceRequest.findMany({
        where,
        include: ADMIN_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  async getOne(id: string) {
    const req = await this.prisma.serviceRequest.findUnique({ where: { id }, include: ADMIN_INCLUDE });
    if (!req) throw new NotFoundException('Service request not found');
    return req;
  }

  /** What the sidebar badge counts: receipts waiting for a human. */
  actionCount() {
    return this.prisma.serviceRequest.count({
      where: { OR: [{ status: 'RECEIPT_SUBMITTED' }, { depositStatus: 'RECEIPT_SUBMITTED', status: 'ACCEPTED' }] },
    });
  }

  async confirmPayment(id: string, adminId: string) {
    const req = await this.getOne(id);
    const to = nextStatus('CONFIRM_PAYMENT', req.status);
    if (!req.receiptUrl) throw new BadRequestException('No receipt on file to confirm');
    const updated = await this.guardedUpdate(id, { status: req.status }, { status: to, paidAt: new Date(), paidConfirmedById: adminId });
    await this.notifier.toCustomer(req, 'تم تأكيد دفع رسوم المعاينة', `استلمنا رسوم معاينة الطلب ${req.referenceCode}. هنتواصل معاك لتحديد ميعاد الزيارة.`);
    return updated;
  }

  async rejectReceipt(id: string, reason: string) {
    const req = await this.getOne(id);
    const to = nextStatus('REJECT_RECEIPT', req.status);
    const updated = await this.guardedUpdate(id, { status: req.status }, { status: to, receiptRejectedReason: reason });
    await this.notifier.toCustomer(req, 'محتاجين إيصال تاني', `إيصال رسوم معاينة الطلب ${req.referenceCode} ما اتقبلش: ${reason}. ارفع إيصال صحيح من صفحة الطلب.`);
    return updated;
  }

  async schedule(id: string, dto: ScheduleVisitDto) {
    const req = await this.getOne(id);
    const to = nextStatus('SCHEDULE', req.status);
    const when = new Date(dto.scheduledAt);
    const updated = await this.guardedUpdate(id, { status: req.status }, {
      status: to,
      scheduledAt: when,
      engineerName: dto.engineerName,
      engineerPhone: dto.engineerPhone ?? null,
    });
    await this.notifier.toCustomer(
      req,
      'تم تحديد ميعاد المعاينة',
      `المهندس ${dto.engineerName} هيزورك يوم ${when.toLocaleString('ar-EG', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Cairo' })} لمعاينة الطلب ${req.referenceCode}.`,
    );
    return updated;
  }

  async recordReport(id: string, dto: RecordReportDto) {
    const req = await this.getOne(id);
    const to = nextStatus('RECORD_REPORT', req.status);
    const updated = await this.guardedUpdate(id, { status: req.status }, {
      status: to,
      reportFindings: dto.findings,
      reportAttachmentUrls: dto.attachmentUrls ?? [],
      inspectedAt: new Date(),
    });
    await this.notifier.toCustomer(req, 'تقرير المعاينة جاهز', `تقرير معاينة الطلب ${req.referenceCode} متاح دلوقتي. عرض السعر هيوصلك قريب.`);
    return updated;
  }

  async upsertQuote(id: string, dto: UpsertQuoteDto) {
    const req = await this.getOne(id);
    const to = nextStatus('PUBLISH_QUOTE', req.status);
    const validUntil = new Date(dto.validUntil);
    if (!(validUntil.getTime() > Date.now())) throw new BadRequestException('Quote validity must be in the future');
    const pct = dto.depositPercent ?? (await readServicesConfig(this.settings)).depositPercent;
    const q = computeServiceQuote(dto.lines, req.inspectionFee, pct);
    const isContract = req.type === 'MAINTENANCE_CONTRACT';
    const fields = {
      lines: q.lines as unknown as Prisma.InputJsonValue,
      subtotal: q.subtotal,
      inspectionCredit: q.inspectionCredit,
      total: q.total,
      depositPercent: q.depositPercent,
      depositAmount: q.depositAmount,
      validUntil,
      notes: dto.notes ?? null,
      contractMonths: isContract ? dto.contractMonths ?? null : null,
      visitsPerMonth: isContract ? dto.visitsPerMonth ?? null : null,
    };
    const updated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.serviceRequest.updateMany({ where: { id, status: req.status }, data: { status: to } });
      if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
      await tx.serviceQuote.upsert({
        where: { requestId: id },
        create: { requestId: id, ...fields },
        update: { ...fields, acceptedAt: null, declinedAt: null, declineReason: null },
      });
      return tx.serviceRequest.findUnique({ where: { id }, include: ADMIN_INCLUDE });
    });
    await this.notifier.toCustomer(
      req,
      req.quote ? 'تم تحديث عرض السعر' : 'عرض السعر جاهز',
      `عرض سعر الطلب ${req.referenceCode} جاهز للمراجعة والموافقة، ورسوم المعاينة مخصومة منه.`,
    );
    return updated;
  }

  async confirmDeposit(id: string, adminId: string) {
    const req = await this.getOne(id);
    const to = nextStatus('START_WORK', req.status);
    if (req.depositStatus !== 'RECEIPT_SUBMITTED') throw new BadRequestException('No deposit receipt waiting for confirmation');
    const updated = await this.guardedUpdate(
      id,
      { status: req.status, depositStatus: 'RECEIPT_SUBMITTED' },
      { status: to, depositStatus: 'CONFIRMED', depositConfirmedAt: new Date(), depositConfirmedById: adminId },
    );
    await this.notifier.toCustomer(req, 'تم تأكيد المقدم — بدأنا التنفيذ', `استلمنا مقدم الطلب ${req.referenceCode} وفريقنا بدأ التنفيذ.`);
    return updated;
  }

  async rejectDeposit(id: string, reason: string) {
    const req = await this.getOne(id);
    if (req.status !== ServiceRequestStatus.ACCEPTED || req.depositStatus !== 'RECEIPT_SUBMITTED') {
      throw new BadRequestException('No deposit receipt waiting for review');
    }
    const updated = await this.guardedUpdate(
      id,
      { status: req.status, depositStatus: 'RECEIPT_SUBMITTED' },
      { depositStatus: 'PENDING', depositRejectedReason: reason },
    );
    await this.notifier.toCustomer(req, 'محتاجين إيصال مقدم تاني', `إيصال مقدم الطلب ${req.referenceCode} ما اتقبلش: ${reason}.`);
    return updated;
  }

  async complete(id: string) {
    const req = await this.getOne(id);
    const to = nextStatus('COMPLETE', req.status);
    const updated = await this.guardedUpdate(id, { status: req.status }, { status: to, completedAt: new Date() });
    await this.notifier.toCustomer(req, 'تم تنفيذ الطلب', `الطلب ${req.referenceCode} اتنفذ بالكامل. شكراً لثقتك في مونترا.`);
    return updated;
  }

  async cancel(id: string, reason: string) {
    const req = await this.getOne(id);
    const to = nextStatus('ADMIN_CANCEL', req.status);
    const updated = await this.guardedUpdate(id, { status: req.status }, { status: to, cancelReason: reason, cancelledAt: new Date() });
    await this.notifier.toCustomer(req, 'تم إلغاء الطلب', `الطلب ${req.referenceCode} اتلغى: ${reason}.`);
    return updated;
  }

  private async guardedUpdate(
    id: string,
    where: Prisma.ServiceRequestWhereInput,
    data: Prisma.ServiceRequestUpdateManyMutationInput,
  ) {
    const { count } = await this.prisma.serviceRequest.updateMany({ where: { id, ...where }, data });
    if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
    return this.prisma.serviceRequest.findUnique({ where: { id }, include: ADMIN_INCLUDE });
  }
}
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npx jest src/service-requests/`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/service-requests/service-requests-admin.service.ts backend/src/service-requests/service-requests-admin.service.spec.ts
git commit -m "feat(services): admin confirms payments, schedules, reports and quotes"
```

---

### Task 6: Controllers, module and e2e

**Files:**
- Create: `backend/src/service-requests/service-requests.controller.ts`, `service-requests-admin.controller.ts`, `services-config.controller.ts` and `service-requests.module.ts`
- Modify: `backend/src/app.module.ts` (import `ServiceRequestsModule` and add it to `imports`)
- Create: `backend/test/e2e/service-requests.e2e-spec.ts`

**Interfaces:**
- Produces these HTTP routes under `/api/v1`:
  - Public: `GET /public/services/config`.
  - Customer: `POST|GET /service-requests`, `GET /service-requests/:id`, and `POST` on `/service-requests/:id/{receipt,quote/accept,quote/decline,deposit-receipt,cancel}`.
  - Admin: `GET /admin/service-requests`, `GET /admin/service-requests/action-count` and `GET /admin/service-requests/:id`.
  - Admin: `PATCH` on `/admin/service-requests/:id/{confirm-payment,reject-receipt,schedule,report,confirm-deposit,reject-deposit,complete,cancel}`, plus `PUT /admin/service-requests/:id/quote`.

- [ ] **Step 1: Write the failing e2e test** in `test/e2e/service-requests.e2e-spec.ts`:

```ts
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const RECEIPT = 'https://api.montralift.com/files/receipts/r-1.png';

describe('Service requests (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let alice: TestActor;
  let bob: TestActor;
  const http = () => request(app.getHttpServer());

  const booking = {
    type: 'NEW_INSTALLATION',
    buildingType: 'RESIDENTIAL',
    floors: 8,
    stops: 9,
    governorate: 'القاهرة',
    city: 'مدينة نصر',
    street: '12 شارع مكرم عبيد',
    contactName: 'أحمد علي',
    contactPhone: '01012345678',
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    alice = await createActor(app, 'CUSTOMER');
    bob = await createActor(app, 'CUSTOMER');
    await prisma.systemSetting.create({
      data: { key: 'services.feeNewInstallation', value: '1800', category: 'services', label: 'fee' },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('exposes the fees publicly without a token', async () => {
    const res = await http().get(`${P}/public/services/config`);
    expect(res.status).toBe(200);
    expect(res.body.fees.NEW_INSTALLATION).toBe(1800);
    expect(res.body.fees.REPAIR).toBe(500);
    expect(res.body.depositPercent).toBe(30);
  });

  it('requires a login to book', async () => {
    expect((await http().post(`${P}/service-requests`).send(booking)).status).toBe(401);
  });

  it('validates the booking', async () => {
    const res = await http().post(`${P}/service-requests`).set(auth(alice)).send({ ...booking, floors: 0 });
    expect(res.status).toBe(400);
  });

  it('runs the whole journey: book → pay → schedule → report → quote → accept → deposit → complete', async () => {
    const created = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking);
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('PENDING_PAYMENT');
    expect(Number(created.body.inspectionFee)).toBe(1800);
    const id = created.body.id;

    // Receipt, rejected once, then accepted.
    expect((await http().post(`${P}/service-requests/${id}/receipt`).set(auth(alice)).send({ receiptUrl: RECEIPT })).body.status).toBe('RECEIPT_SUBMITTED');
    const rejected = await http().patch(`${P}/admin/service-requests/${id}/reject-receipt`).set(auth(admin)).send({ reason: 'الصورة مش واضحة' });
    expect(rejected.body.status).toBe('PENDING_PAYMENT');
    expect(rejected.body.receiptRejectedReason).toBe('الصورة مش واضحة');
    const resubmitted = await http().post(`${P}/service-requests/${id}/receipt`).set(auth(alice)).send({ receiptUrl: RECEIPT, reference: 'TRX-1' });
    expect(resubmitted.body.receiptRejectedReason).toBeNull();
    expect((await http().get(`${P}/admin/service-requests/action-count`).set(auth(admin))).body.count).toBe(1);
    expect((await http().patch(`${P}/admin/service-requests/${id}/confirm-payment`).set(auth(admin))).body.status).toBe('PAID');

    const scheduledAt = new Date(Date.now() + 2 * 86400000).toISOString();
    expect((await http().patch(`${P}/admin/service-requests/${id}/schedule`).set(auth(admin)).send({ scheduledAt, engineerName: 'م. كريم' })).body.status).toBe('SCHEDULED');
    expect((await http().patch(`${P}/admin/service-requests/${id}/report`).set(auth(admin)).send({ findings: 'البئر مناسب لماكينة جيرلس 630 كجم.' })).body.status).toBe('INSPECTED');

    const quote = await http().put(`${P}/admin/service-requests/${id}/quote`).set(auth(admin)).send({
      lines: [{ description: 'توريد وتركيب أسانسير كامل', quantity: 1, unitPrice: 400000 }],
      validUntil: new Date(Date.now() + 14 * 86400000).toISOString(),
    });
    expect(quote.status).toBe(200);
    expect(quote.body.status).toBe('QUOTED');
    expect(Number(quote.body.quote.total)).toBe(398200);
    expect(Number(quote.body.quote.depositAmount)).toBe(119460);

    // Alice sees her quote; Bob cannot see or act on it.
    expect((await http().get(`${P}/service-requests/${id}`).set(auth(bob))).status).toBe(404);
    expect((await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(bob))).status).toBe(404);

    const accepted = await http().post(`${P}/service-requests/${id}/quote/accept`).set(auth(alice));
    expect(accepted.body).toMatchObject({ status: 'ACCEPTED', depositStatus: 'PENDING' });
    expect((await http().post(`${P}/service-requests/${id}/deposit-receipt`).set(auth(alice)).send({ receiptUrl: RECEIPT })).body.depositStatus).toBe('RECEIPT_SUBMITTED');
    expect((await http().patch(`${P}/admin/service-requests/${id}/confirm-deposit`).set(auth(admin))).body.status).toBe('IN_PROGRESS');
    expect((await http().patch(`${P}/admin/service-requests/${id}/complete`).set(auth(admin))).body.status).toBe('COMPLETED');

    const notes = await prisma.notification.count({ where: { userId: alice.id, type: 'SERVICE_REQUEST_UPDATED' } });
    expect(notes).toBeGreaterThanOrEqual(6);
  });

  it('lists only the caller\'s own requests', async () => {
    await http().post(`${P}/service-requests`).set(auth(bob)).send({ ...booking, type: 'REPAIR' });
    const mine = await http().get(`${P}/service-requests`).set(auth(bob));
    expect(mine.body.every((r: any) => r.customerId === bob.id)).toBe(true);
    expect(mine.body).toHaveLength(1);
  });

  it('refuses an expired quote', async () => {
    const { body } = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking);
    await prisma.serviceRequest.update({ where: { id: body.id }, data: { status: 'QUOTED' } });
    await prisma.serviceQuote.create({
      data: {
        requestId: body.id, lines: [], subtotal: 10, inspectionCredit: 0, total: 10,
        depositPercent: 30, depositAmount: 3, validUntil: new Date(Date.now() - 60000),
      },
    });
    const res = await http().post(`${P}/service-requests/${body.id}/quote/accept`).set(auth(alice));
    expect(res.status).toBe(400);
  });

  it('keeps admin routes admin-only', async () => {
    expect((await http().get(`${P}/admin/service-requests`).set(auth(alice))).status).toBe(403);
  });

  it('customer can cancel before payment is confirmed, but not after', async () => {
    const { body } = await http().post(`${P}/service-requests`).set(auth(alice)).send(booking);
    expect((await http().post(`${P}/service-requests/${body.id}/cancel`).set(auth(alice))).body.status).toBe('CANCELLED');
    const second = (await http().post(`${P}/service-requests`).set(auth(alice)).send(booking)).body;
    await http().post(`${P}/service-requests/${second.id}/receipt`).set(auth(alice)).send({ receiptUrl: RECEIPT });
    await http().patch(`${P}/admin/service-requests/${second.id}/confirm-payment`).set(auth(admin));
    expect((await http().post(`${P}/service-requests/${second.id}/cancel`).set(auth(alice))).status).toBe(400);
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npx jest --config ./test/jest-e2e.json test/e2e/service-requests.e2e-spec.ts --runInBand`
Expected: FAIL with 404s, because the routes don't exist yet.

- [ ] **Step 3: Implement the controllers and the module**

`services-config.controller.ts`:

```ts
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { ServiceRequestsService } from './service-requests.service';

/** Inspection fees + payment details for the storefront booking pages. Anonymous. */
@ApiTags('public')
@Controller('public/services')
export class ServicesConfigController {
  constructor(private readonly service: ServiceRequestsService) {}

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Inspection fees per service type, deposit percent, emergency phone, bank details' })
  config() {
    return this.service.getPublicConfig();
  }
}
```

`service-requests.controller.ts`:

```ts
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ServiceRequestsService } from './service-requests.service';
import { CreateServiceRequestDto, DeclineQuoteDto, ServiceReceiptDto } from './dto/service-request.dto';

@ApiTags('Service requests')
@ApiBearerAuth()
@Controller('service-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
export class ServiceRequestsController {
  constructor(private readonly service: ServiceRequestsService) {}

  @Post()
  create(@CurrentUser() user: any, @Body() dto: CreateServiceRequestDto) {
    return this.service.create(user.id, dto);
  }

  @Get()
  list(@CurrentUser() user: any) {
    return this.service.listMine(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getMine(user.id, id);
  }

  @Post(':id/receipt')
  receipt(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ServiceReceiptDto) {
    return this.service.submitReceipt(user.id, id, dto);
  }

  @Post(':id/quote/accept')
  accept(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.acceptQuote(user.id, id);
  }

  @Post(':id/quote/decline')
  decline(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeclineQuoteDto) {
    return this.service.declineQuote(user.id, id, dto.reason);
  }

  @Post(':id/deposit-receipt')
  deposit(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ServiceReceiptDto) {
    return this.service.submitDepositReceipt(user.id, id, dto);
  }

  @Post(':id/cancel')
  cancel(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(user.id, id);
  }
}
```

`service-requests-admin.controller.ts`:

```ts
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ServiceRequestsAdminService } from './service-requests-admin.service';
import { AdminListQueryDto, ReasonDto, RecordReportDto, ScheduleVisitDto, UpsertQuoteDto } from './dto/service-request.dto';

@ApiTags('Service requests (admin)')
@ApiBearerAuth()
@Controller('admin/service-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class ServiceRequestsAdminController {
  constructor(private readonly admin: ServiceRequestsAdminService) {}

  @Get()
  list(@Query() q: AdminListQueryDto) {
    return this.admin.list(q);
  }

  // Declared before ':id' so it isn't swallowed by the UUID route.
  @Get('action-count')
  async actionCount() {
    return { count: await this.admin.actionCount() };
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.getOne(id);
  }

  @Patch(':id/confirm-payment')
  confirmPayment(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.confirmPayment(id, user.id);
  }

  @Patch(':id/reject-receipt')
  rejectReceipt(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.admin.rejectReceipt(id, dto.reason);
  }

  @Patch(':id/schedule')
  schedule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ScheduleVisitDto) {
    return this.admin.schedule(id, dto);
  }

  @Patch(':id/report')
  report(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordReportDto) {
    return this.admin.recordReport(id, dto);
  }

  @Put(':id/quote')
  quote(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpsertQuoteDto) {
    return this.admin.upsertQuote(id, dto);
  }

  @Patch(':id/confirm-deposit')
  confirmDeposit(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.confirmDeposit(id, user.id);
  }

  @Patch(':id/reject-deposit')
  rejectDeposit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.admin.rejectDeposit(id, dto.reason);
  }

  @Patch(':id/complete')
  complete(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.complete(id);
  }

  @Patch(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.admin.cancel(id, dto.reason);
  }
}
```

`service-requests.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { ServiceRequestsService } from './service-requests.service';
import { ServiceRequestsAdminService } from './service-requests-admin.service';
import { ServiceNotifier } from './service-notifier';
import { ServiceRequestsController } from './service-requests.controller';
import { ServiceRequestsAdminController } from './service-requests-admin.controller';
import { ServicesConfigController } from './services-config.controller';

@Module({
  imports: [PrismaModule, NotificationsModule, SettingsModule],
  controllers: [ServicesConfigController, ServiceRequestsController, ServiceRequestsAdminController],
  providers: [ServiceRequestsService, ServiceRequestsAdminService, ServiceNotifier],
})
export class ServiceRequestsModule {}
```

Before relying on `NotificationsModule`, check that it exports `NotificationsService` (`grep -n exports backend/src/notifications/notifications.module.ts`). If it doesn't, add `exports: [NotificationsService]`.

In `app.module.ts`, add `import { ServiceRequestsModule } from "./service-requests/service-requests.module";` and put `ServiceRequestsModule` at the end of the `imports` array.

- [ ] **Step 4: Run the e2e suite and the build**

Run: `npx jest --config ./test/jest-e2e.json test/e2e/service-requests.e2e-spec.ts --runInBand && npx tsc --noEmit -p tsconfig.json`
Expected: all tests PASS and tsc reports no errors.

If the global `ValidationPipe` is not configured with `transform: true`, `@Query() q: AdminListQueryDto` still works because of the `@Type(() => Number)` decorators. Check `test/helpers/app.factory.ts` and `src/main.ts` and keep them consistent.

- [ ] **Step 5: Commit**

```bash
git add backend/src/service-requests backend/src/app.module.ts backend/test/e2e/service-requests.e2e-spec.ts backend/src/notifications/notifications.module.ts
git commit -m "feat(services): customer, admin and public service-request endpoints"
```

---

### Task 7: Superadmin purge covers service requests

**Files:**
- Modify: `backend/src/superadmin/targets/user-owned.ts`
- Modify: `backend/test/helpers/purge.fixtures.ts` (`seedCustomerSubtree`)
- Test: `backend/test/e2e/superadmin-purge-user.e2e-spec.ts` (the existing dangling-reference test proves coverage)

**Interfaces:**
- Consumes: the Prisma `serviceRequest` and `serviceQuote` models.
- Produces: a `UserOwned.serviceRequestIds: string[]` field, and the purge counts `serviceQuotes`, `serviceRequests` and `serviceRequestConfirmerCleared`.

- [ ] **Step 1: Make the test fail.** In `purge.fixtures.ts` `seedCustomerSubtree`, after the customer user is created (use the variable that holds the customer's id, e.g. `customer.id`), add:

```ts
  const serviceRequest = await prisma.serviceRequest.create({
    data: {
      referenceCode: `SRV-PURGE${Date.now().toString(36).slice(-4).toUpperCase()}`,
      customerId: customer.id,
      type: 'REPAIR',
      status: 'QUOTED',
      buildingType: 'RESIDENTIAL',
      floors: 5,
      governorate: 'Cairo',
      city: 'Cairo',
      street: '1 Test St',
      contactName: 'Purge Me',
      contactPhone: '01000000000',
      inspectionFee: 500,
    },
  });
  await prisma.serviceQuote.create({
    data: {
      requestId: serviceRequest.id,
      lines: [],
      subtotal: 1000,
      inspectionCredit: 500,
      total: 500,
      depositPercent: 30,
      depositAmount: 150,
      validUntil: new Date(Date.now() + 86400000),
    },
  });
```

Run: `npx jest --config ./test/jest-e2e.json test/e2e/superadmin-purge-user.e2e-spec.ts --runInBand`
Expected: FAIL. The purge hits a foreign-key restriction on `service_requests_customerId_fkey`, or the dangling scan finds `service_requests.customerId`.

- [ ] **Step 2: Implement** in `user-owned.ts`:
1. Add `serviceRequestIds: string[];` to `interface UserOwned`.
2. In `collectUserOwned`, add this field to the returned object:

```ts
    serviceRequestIds: ids(
      await tx.serviceRequest.findMany({ where: { customerId: userId }, select: { id: true } }),
    ),
```

3. In `snapshotUserOwned`, add this to the returned object:

```ts
    serviceRequests: await tx.serviceRequest.findMany({
      where: { id: { in: o.serviceRequestIds } },
      include: { quote: true },
    }),
```

4. In the purge function, directly after the `invoices` line, add:

```ts
  add(
    'serviceQuotes',
    (await tx.serviceQuote.deleteMany({ where: { requestId: { in: o.serviceRequestIds } } })).count,
  );
  add(
    'serviceRequests',
    (await tx.serviceRequest.deleteMany({ where: { id: { in: o.serviceRequestIds } } })).count,
  );
```

5. Next to `walletTopupReviewerCleared`, add:

```ts
  add(
    'serviceRequestConfirmerCleared',
    (await tx.serviceRequest.updateMany({
      where: { OR: [{ paidConfirmedById: o.userId }, { depositConfirmedById: o.userId }] },
      data: { paidConfirmedById: null, depositConfirmedById: null },
    })).count,
  );
```

Clearing both columns on a matching row is acceptable. Both hold admin ids, and an admin who is being purged loses both traces.

- [ ] **Step 3: Run all three purge suites**

Run: `npx jest --config ./test/jest-e2e.json test/e2e/superadmin-purge --runInBand`
Expected: PASS, with no dangling references.

- [ ] **Step 4: Commit**

```bash
git add backend/src/superadmin/targets/user-owned.ts backend/test/helpers/purge.fixtures.ts
git commit -m "fix(superadmin): purging a customer also removes their service requests"
```

---

### Task 8: Storefront data layer

**Files:**
- Create: `frontend-client/lib/services/types.ts` and `frontend-client/lib/services/labels.ts`
- Modify: `frontend-client/lib/api/client.ts` (add methods after `uploadReceipt`)
- Modify: `frontend-client/lib/site-config.ts` and `frontend-client/lib/site-config.test.ts`

**Interfaces:**
- Produces these types: `ServiceType`, `ServiceRequestStatus`, `ServiceDepositStatus`, `ServiceRequest`, `ServiceQuote`, `ServicesConfig` and `CreateServiceRequestInput`.
- Produces these `apiClient` methods: `getServicesConfig()`, `createServiceRequest(input)`, `getMyServiceRequests()`, `getServiceRequest(id)`, `submitServiceReceipt(id, { receiptUrl, reference? })`, `acceptServiceQuote(id)`, `declineServiceQuote(id, reason?)`, `submitServiceDepositReceipt(id, { receiptUrl, reference? })` and `cancelServiceRequest(id)`.
- Produces from labels: `SERVICE_TYPE_META: Record<ServiceType, { ar: string; en: string; shortAr: string; descAr: string; descEn: string; feeKey: keyof SiteConfig["services"]; icon: LucideIcon }>`, `STATUS_META: Record<ServiceRequestStatus, { ar: string; en: string; tone: "neutral" | "warning" | "info" | "success" | "danger" }>`, `JOURNEY: Array<{ key: string; ar: string; en: string; reachedAt: ServiceRequestStatus[] }>` and `serviceFee(config: SiteConfig, type: ServiceType): number | null`.
- Produces: `SiteConfig.services = { feeNewInstallation?; feeRepair?; feeMaintenanceContract?; feeModernization?; depositPercent?; emergencyPhone? }`, all strings.

- [ ] **Step 1: Write the failing test.** Extend `lib/site-config.test.ts`, following the file's existing mocking of `fetchFromApi`:

```ts
it("passes the services group through", async () => {
  mockFetch({ services: { feeRepair: "650", depositPercent: "30" } });
  const config = await getSiteConfig();
  expect(config.services.feeRepair).toBe("650");
});

it("gives an empty services group when the API is down", async () => {
  mockFetchFailure();
  expect((await getSiteConfig()).services).toEqual({});
});
```

Use whatever helper names the file already defines for mocking success and failure. Run: `cd frontend-client && npx vitest run lib/site-config.test.ts`. If the project uses jest, check `package.json` and use `npx jest` instead. Expected: FAIL.

- [ ] **Step 2: Implement.**
- `site-config.ts`:
  - Add a `services` group to the interface, with the six optional string fields.
  - Add `services: {}` to `FALLBACK`.
  - Add `services: { ...(raw?.services ?? {}) },` to the merged return.
- `types.ts`: mirror the Prisma model field names exactly. Decimals arrive from the API as strings, so type every money field as `string`, and dates as ISO `string`.
- `labels.ts`: the Arabic copy below is canonical, so use it verbatim.

```ts
import { Building2, Wrench, CalendarCheck, Sparkles, type LucideIcon } from "lucide-react";
import type { SiteConfig } from "@/lib/site-config";
import type { ServiceRequestStatus, ServiceType } from "./types";

export const SERVICE_TYPE_META: Record<ServiceType, {
  ar: string; en: string; shortAr: string; descAr: string; descEn: string;
  feeKey: keyof SiteConfig["services"]; icon: LucideIcon;
}> = {
  NEW_INSTALLATION: {
    ar: "تركيب أسانسير جديد", en: "New elevator installation", shortAr: "تركيب جديد",
    descAr: "من المعاينة والتصميم لحد التسليم والتشغيل — لمبنى جديد أو بئر جاهز.",
    descEn: "From survey and design to handover — for a new building or a ready shaft.",
    feeKey: "feeNewInstallation", icon: Building2,
  },
  REPAIR: {
    ar: "إصلاح عطل", en: "Breakdown repair", shortAr: "إصلاح عطل",
    descAr: "الأسانسير واقف أو فيه صوت أو رعشة؟ مهندس يعاين ويحدد العطل وتكلفة الإصلاح.",
    descEn: "Stopped, noisy or shaking? An engineer diagnoses the fault and prices the fix.",
    feeKey: "feeRepair", icon: Wrench,
  },
  MAINTENANCE_CONTRACT: {
    ar: "عقد صيانة دورية", en: "Maintenance contract", shortAr: "صيانة دورية",
    descAr: "زيارات شهرية منتظمة تحافظ على الأمان وتقلل الأعطال المفاجئة.",
    descEn: "Regular monthly visits that keep it safe and cut sudden breakdowns.",
    feeKey: "feeMaintenanceContract", icon: CalendarCheck,
  },
  MODERNIZATION: {
    ar: "تحديث وتجديد", en: "Modernization", shortAr: "تحديث",
    descAr: "تغيير الكنترول أو الكابينة أو الأبواب لأسانسير قديم بدل تغييره بالكامل.",
    descEn: "Replace the controller, cabin or doors of an older lift instead of the whole unit.",
    feeKey: "feeModernization", icon: Sparkles,
  },
};

export const STATUS_META: Record<ServiceRequestStatus, { ar: string; en: string; tone: "neutral" | "warning" | "info" | "success" | "danger" }> = {
  PENDING_PAYMENT: { ar: "في انتظار دفع المعاينة", en: "Awaiting inspection payment", tone: "warning" },
  RECEIPT_SUBMITTED: { ar: "جاري مراجعة الإيصال", en: "Receipt under review", tone: "info" },
  PAID: { ar: "تم الدفع — جاري تحديد الميعاد", en: "Paid — scheduling", tone: "info" },
  SCHEDULED: { ar: "تم تحديد ميعاد المعاينة", en: "Visit scheduled", tone: "info" },
  INSPECTED: { ar: "تمت المعاينة — جاري تجهيز العرض", en: "Inspected — preparing quote", tone: "info" },
  QUOTED: { ar: "عرض السعر جاهز", en: "Quote ready", tone: "warning" },
  ACCEPTED: { ar: "في انتظار المقدم", en: "Awaiting deposit", tone: "warning" },
  DECLINED: { ar: "تم رفض العرض", en: "Quote declined", tone: "neutral" },
  IN_PROGRESS: { ar: "جاري التنفيذ", en: "In progress", tone: "info" },
  COMPLETED: { ar: "تم التنفيذ", en: "Completed", tone: "success" },
  CANCELLED: { ar: "ملغي", en: "Cancelled", tone: "danger" },
};

const AFTER = (...s: ServiceRequestStatus[]) => s;
export const JOURNEY = [
  { key: "book", ar: "الحجز", en: "Booked", reachedAt: AFTER("PENDING_PAYMENT", "RECEIPT_SUBMITTED", "PAID", "SCHEDULED", "INSPECTED", "QUOTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "DECLINED") },
  { key: "pay", ar: "دفع المعاينة", en: "Inspection paid", reachedAt: AFTER("PAID", "SCHEDULED", "INSPECTED", "QUOTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "DECLINED") },
  { key: "visit", ar: "المعاينة", en: "Inspection", reachedAt: AFTER("INSPECTED", "QUOTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "DECLINED") },
  { key: "quote", ar: "عرض السعر", en: "Quote", reachedAt: AFTER("QUOTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "DECLINED") },
  { key: "work", ar: "التنفيذ", en: "Work", reachedAt: AFTER("IN_PROGRESS", "COMPLETED") },
  { key: "done", ar: "التسليم", en: "Handover", reachedAt: AFTER("COMPLETED") },
];

export function serviceFee(config: SiteConfig, type: ServiceType): number | null {
  const raw = config.services?.[SERVICE_TYPE_META[type].feeKey];
  const n = Number(raw);
  return raw && Number.isFinite(n) ? n : null;
}
```

- `client.ts`: add the nine methods with the existing axios style, for example:

```ts
  // Services (installation / maintenance inspections)
  async getServicesConfig() {
    const response = await this.client.get("/public/services/config");
    return response.data as ServicesConfig;
  }
  async createServiceRequest(input: CreateServiceRequestInput) {
    const response = await this.client.post("/service-requests", input);
    return response.data as ServiceRequest;
  }
```

The rest follow the same shape, mapping one-to-one onto the routes from Task 6.

- [ ] **Step 3: Run the tests and the type check**

Run: `npx vitest run lib/site-config.test.ts && npx tsc --noEmit`
Expected: PASS, and tsc is clean.

- [ ] **Step 4: Commit**

```bash
git add frontend-client/lib/services frontend-client/lib/api/client.ts frontend-client/lib/site-config.ts frontend-client/lib/site-config.test.ts
git commit -m "feat(client): services data layer, labels and site-config fees"
```

---

### Task 9: Service landing pages and navigation

**Files:**
- Create: `frontend-client/components/services/ServiceSteps.tsx`, `ServiceTypeCard.tsx`, `EmergencyCallout.tsx` and `ServiceJsonLd.tsx`
- Create: `frontend-client/app/services/page.tsx`, `app/services/installation/page.tsx`, `app/services/maintenance/page.tsx`, and a `*Content.tsx` client file next to each.
- Modify: `frontend-client/components/layout/Header.tsx`, `Footer.tsx` and `app/sitemap.ts`

**Interfaces:**
- Consumes: `SERVICE_TYPE_META`, `serviceFee` and `useSiteConfig()`.
- Produces:
  - `<ServiceSteps steps={Array<{ title: string; body: string; icon: LucideIcon }>} />`: a numbered horizontal stepper that stacks vertically on mobile.
  - `<ServiceTypeCard type={ServiceType} />`: icon, title, description, a fee line ("المعاينة: {formatCurrency(fee)}" or "السعر بعد المعاينة" when the fee is null), and a CTA to `/services/book?type=TYPE`.
  - `<EmergencyCallout />`: a `tel:` link to `config.services.emergencyPhone || config.contact.phonePrimary`, plus a WhatsApp link.

- [ ] **Step 1: Study the patterns.** Read these files before writing any page:
  - `app/guides/page.tsx`, for the server shell with `metadata` and a client content component.
  - `components/guides/GuideJsonLd.tsx`, for JSON-LD.
  - `components/ui/section-header.tsx` and `MONTRA_DESIGN_SYSTEM.md`.

- [ ] **Step 2: Build the components and pages.** Page content, in Arabic:
  - `/services`: H1 "توريد · تركيب · صيانة — كل اللي الأسانسير محتاجه في مكان واحد".
    - Three pillar cards:
      - توريد قطع الغيار → `/items`.
      - تركيب أسانسير جديد → `/services/installation`.
      - الصيانة والإصلاح → `/services/maintenance`.
    - Then the "صمّم كابينتك" link to `/design-cabin`.
  - `/services/installation`:
    - H1 "تركيب أسانسير جديد بمعاينة هندسية أولاً".
    - Steps:
      1. احجز المعاينة وادفع رسومها.
      2. مهندس يزور الموقع ويقيس البئر.
      3. تقرير فني وعرض سعر أونلاين (رسوم المعاينة مخصومة).
      4. توريد وتركيب وتشغيل وتسليم بضمان.
    - "المعاينة بتشمل" list: مقاسات البئر والغرفة، الحمولة والسرعة المناسبة، مصدر الكهرباء، اختيار الماكينة والكنترول، ومتطلبات الأمان.
    - Fee panel: `serviceFee(config, "NEW_INSTALLATION")`.
    - FAQ of 4 items: هل رسوم المعاينة بتتخصم؟ (أيوه من قيمة التنفيذ)، المعاينة بتاخد قد إيه؟، بتغطوا أنهي محافظات؟ (كل محافظات مصر — الميعاد بيتحدد بعد تأكيد الدفع)، إزاي بدفع؟ (تحويل بنكي أو إنستاباي وترفع الإيصال).
    - Primary CTA to `/services/book?type=NEW_INSTALLATION`.
  - `/services/maintenance`: H1 "صيانة وإصلاح الأسانسيرات". Show three `ServiceTypeCard`s (REPAIR, MAINTENANCE_CONTRACT, MODERNIZATION), then `EmergencyCallout`, then the "دليل الصيانة" link to `/guides`, then the FAQ.
  - Every page `export const metadata` with an Arabic `title` and `description`, and a canonical via `alternates.canonical`. `ServiceJsonLd` emits `@type: "Service"` with `provider` Organization "Montra", `areaServed` "EG", and `offers.price` set to the inspection fee in EGP.
- [ ] **Step 3: Update the navigation.**
  - `Header.tsx`:
    - Add a "خدماتنا" entry to `navLinks` after `/items`. Make it a dropdown if the header already supports one; otherwise use three links, following the existing `companyLinks` popover pattern.
    - The entries are: توريد قطع الغيار `/items`, تركيب أسانسير `/services/installation`, الصيانة والإصلاح `/services/maintenance`.
    - Mirror them in `mobileGroups`.
    - Add "طلبات الخدمة" `/service-requests` to the user menu, after `/orders`.
  - `Footer.tsx`: add a "خدماتنا" column with the same three links plus احجز معاينة `/services/book`.
  - `sitemap.ts`: add `/services`, `/services/installation` and `/services/maintenance` with `changeFrequency: "monthly"` and `priority: 0.8`.
- [ ] **Step 4: Verify**

Run: `cd frontend-client && npx tsc --noEmit && npx eslint app/services components/services components/layout`
Expected: clean.

Then run `npm run dev` and open `/services/installation` and `/services/maintenance` at 375px and at 1280px, in both themes. Expected: no horizontal scroll, the fees render, and the CTAs link correctly.

- [ ] **Step 5: Commit**

```bash
git add frontend-client/app/services frontend-client/components/services frontend-client/components/layout/Header.tsx frontend-client/components/layout/Footer.tsx frontend-client/app/sitemap.ts
git commit -m "feat(client): installation and maintenance service pages and nav"
```

---

### Task 10: Booking wizard

**Files:**
- Create: `frontend-client/app/services/book/page.tsx` (server shell with `robots: { index: false }`) and `BookServiceContent.tsx`
- Create: `frontend-client/components/services/booking/StepType.tsx`, `StepElevator.tsx`, `StepAddress.tsx`, `StepReview.tsx`, `useBookingDraft.ts` and `PaymentDetailsCard.tsx`

**Interfaces:**
- Consumes: `apiClient.getServicesConfig/createServiceRequest/submitServiceReceipt/uploadReceipt/uploadImage` and `SERVICE_TYPE_META`.
- Produces:
  - `useBookingDraft()` returns `{ draft: Partial<CreateServiceRequestInput>, update(patch), clear() }`. It persists to `sessionStorage` under the key `montra.serviceBooking.v1`, with every access wrapped in try/catch.
  - `<PaymentDetailsCard details={unknown} amount={number} />` renders the bank and InstaPay details. Reuse the rendering from `components/cabin/CabinDepositCard.tsx` by extracting it; read that file first.

- [ ] **Step 1: Wizard behaviour.**
  - The `?type=` query preselects step 1 and skips to step 2.
  - Step 1 shows four `SERVICE_TYPE_META` cards with fees, and they are selectable.
  - Step 2 collects:
    - `buildingType` as chips: سكني / تجاري / طبي / فندقي / أخرى.
    - `floors` and `stops` as numbers.
    - `capacityKg` as chips (320, 450, 630, 800, 1000, and "مش عارف", which sends nothing).
    - For any type except NEW_INSTALLATION: `existingBrand` and `doorType`.
    - `problemDescription`, which is required for REPAIR.
    - Up to 8 photos through `uploadImage`, shown as thumbnails with remove buttons.
  - Step 3 collects:
    - `governorate` from a select of the 27 Egyptian governorates. Reuse the existing list if `grep -rn "الإسكندرية" frontend-client/lib` finds one; otherwise add it in `lib/services/governorates.ts`.
    - `city`, `street`, `landmark` and `mapUrl`.
    - `contactName` and `contactPhone`, prefilled from the auth store user.
    - `altPhone`, `whatsapp` (with a "نفس الرقم" checkbox), `preferredDate` (must be today or later) and `preferredSlot` (صباحاً / بعد الظهر / مساءً).
  - Step 4 shows a summary, the fee, the `PaymentDetailsCard` and an optional receipt upload. The submit button reads "تأكيد الحجز".
  - Validation matches the backend DTO rules, and errors show inline in Arabic. The "التالي" button is disabled until the step is valid.
  - Auth: when the user presses submit without being logged in, keep the draft and `router.push("/login?redirect=/services/book")`. Use the redirect parameter name the login page already reads (check `app/login`). On return, the draft restores at step 4.
  - Submit calls `createServiceRequest`. If a receipt file was attached, it then calls `uploadReceipt` followed by `submitServiceReceipt`. Finally it clears the draft and goes to `router.push("/service-requests/" + id + "?new=1")`.
  - If the receipt upload fails after the request was created, still navigate. The detail page lets the customer retry the payment.
  - A top progress indicator shows 4 labelled steps, and a back button returns to the previous step.
- [ ] **Step 2: Verify**
  - `npx tsc --noEmit && npx eslint app/services/book components/services/booking` is clean.
  - Manual run: with the backend running locally, book a REPAIR while logged out, get redirected to login, come back to step 4 with the data intact, submit with a receipt, and land on the detail page.
- [ ] **Step 3: Commit**

```bash
git add frontend-client/app/services/book frontend-client/components/services/booking frontend-client/components/cabin/CabinDepositCard.tsx frontend-client/lib/services
git commit -m "feat(client): four-step inspection booking with receipt upload"
```

---

### Task 11: My service requests (list and detail)

**Files:**
- Create: `frontend-client/app/service-requests/page.tsx` and `app/service-requests/[id]/page.tsx`. Both are client pages behind the existing auth guard pattern; mirror `app/orders/page.tsx` and `app/orders/[id]/page.tsx`.
- Create: `frontend-client/components/services/request/RequestTimeline.tsx`, `ReceiptUploadCard.tsx`, `VisitCard.tsx`, `ReportCard.tsx`, `QuoteCard.tsx` and `DepositCard.tsx`

**Interfaces:**
- Consumes: the `apiClient` service methods, plus `STATUS_META`, `JOURNEY` and `PaymentDetailsCard`.
- Produces:
  - `<ReceiptUploadCard title amount details rejectedReason onSubmit={(receiptUrl, reference) => Promise<void>} />`. It is reused for the inspection fee and for the deposit. Model it on `components/orders/OrderPaymentReceiptCard.tsx` (read it first) and keep its file-type and size checks.

- [ ] **Step 1: List page.** Show cards with the reference, type label, status badge (`STATUS_META` tone mapped to the Badge variant), city, date and fee. The empty state shows the CTA "احجز معاينة" linking to `/services`.
- [ ] **Step 2: Detail page.**
  - Header: reference, type, status badge.
  - `RequestTimeline`: the six `JOURNEY` steps, with reached steps filled. For CANCELLED or DECLINED, show a banner instead of the timeline.
  - `?new=1` shows a success banner: "تم استلام طلبك رقم {ref}".
  - The action card depends on the status:
    - PENDING_PAYMENT: `ReceiptUploadCard` for the inspection fee. If `receiptRejectedReason` is set, show it in a danger callout. Also offer a "إلغاء الطلب" button with a confirm dialog.
    - RECEIPT_SUBMITTED: "بنراجع الإيصال" info, plus the cancel button.
    - PAID: "هنتصل بيك لتحديد الميعاد".
    - SCHEDULED: `VisitCard` with the date formatted `ar-EG` in `Africa/Cairo`, and the engineer's name and phone.
    - INSPECTED, QUOTED and later: `ReportCard` with the findings (preserve line breaks) and attachment thumbnails.
    - QUOTED: `QuoteCard` with the lines table, subtotal, a "خصم رسوم المعاينة −X" row, the total, the deposit (percent and amount), the validity date, the notes, and the contract months and visits when present. Offer "موافقة على العرض" (primary) and "رفض" (a dialog with an optional reason). If the quote has expired, disable the accept button and show "العرض انتهت صلاحيته — تواصل معانا لتحديثه".
    - ACCEPTED: `DepositCard`, which wraps `ReceiptUploadCard` for the deposit amount and shows `depositRejectedReason` when present.
    - IN_PROGRESS and COMPLETED: status copy plus a read-only quote.
  - The request's elevator, address and contact details are always visible in a collapsible "بيانات الطلب" section.
  - After every action, re-fetch and show a toast using the existing toast mechanism (check `components/ui`).
- [ ] **Step 3: Verify.** `npx tsc --noEmit` and eslint are clean. Then walk through the flow manually alongside Task 15, or drive the admin side with curl.
- [ ] **Step 4: Commit**

```bash
git add frontend-client/app/service-requests frontend-client/components/services/request
git commit -m "feat(client): service request tracking with receipts, report and quote"
```

---

### Task 12: Home page restructure

**Files:**
- Create: `frontend-client/components/home/sections/HeroSection.tsx`, `CategoriesSection.tsx`, `InstallationSection.tsx`, `MaintenanceSection.tsx`, `FeaturedProductsSection.tsx` and `FinalCtaSection.tsx`
- Modify: `frontend-client/components/home/HomeContent.tsx`, which becomes a composer of about 60 lines
- Modify: `frontend-client/app/page.tsx`, which drops the `/traders` fetch and the `featuredTraders` prop

**Interfaces:**
- Consumes: `useSiteConfig()`, `serviceFee`, `SERVICE_TYPE_META`, `ServiceTypeCard`, `EmergencyCallout` and `ServiceSteps`.
- Produces: `HomeContent({ banners, featuredItems })`.

- [ ] **Step 1: Move the kept sections.** Cut the categories JSX (the block starting at the `CATEGORIES` comment, around line 330) and the most-requested block (around line 606) verbatim into `CategoriesSection` and `FeaturedProductsSection`, along with the state and effects they use; categories load client-side. Delete the How it works, Trusted suppliers, Why Montra and BOM sections, and the old cabin teaser. The cabin teaser is replaced in Task 13.
- [ ] **Step 2: HeroSection.** Keep the dark "ink" surface and the search box from the current hero.
  - H1: "توريد · تركيب · صيانة".
  - Sub: "قطع غيار أصلية، تركيب أسانسيرات جديدة، وصيانة بمهندسين معتمدين — كله من مكان واحد."
  - Below the search, three pillar cards linking to `/items`, `/services/installation` and `/services/maintenance`, each with an icon and a one-liner. Drop the stats column and the trust strip.
  - Target height is at most 80vh on desktop.
- [ ] **Step 3: InstallationSection.** Use `SectionHeader` with the title "ركّب أسانسير جديد" and the subtitle "معاينة هندسية أولاً، وبعدها عرض سعر واضح — ورسوم المعاينة بتتخصم من التنفيذ." Then `ServiceSteps` with the four installation steps from Task 9, then a fee chip reading "المعاينة {formatCurrency(fee)}", then the primary CTA "احجز معاينة" linking to `/services/book?type=NEW_INSTALLATION` and the secondary CTA "اعرف أكتر" linking to `/services/installation`.
- [ ] **Step 4: MaintenanceSection.** Title "صيانة وإصلاح". Three `ServiceTypeCard`s (REPAIR, MAINTENANCE_CONTRACT, MODERNIZATION) in a grid (1, 2 or 3 columns by breakpoint), then a compact `EmergencyCallout`, then the link "دليل الأعطال الشائعة" to `/guides`.
- [ ] **Step 5: FinalCtaSection.** One slim band: "محتاج معاينة؟" with two buttons, "احجز معاينة" linking to `/services/book` and "كلمنا واتساب" linking to `https://wa.me/{config.contact.whatsapp}`.
- [ ] **Step 6: Compose.** `HomeContent` renders these in order:
  1. `HeroBannerSlider`, only if there are banners.
  2. `HeroSection`.
  3. `CategoriesSection`.
  4. `InstallationSection`.
  5. `CabinShowcaseSection`, which comes from Task 13. Until then, render nothing in its place.
  6. `MaintenanceSection`.
  7. `FeaturedProductsSection`.
  8. `FinalCtaSection`.

  In `app/page.tsx`, remove the traders fetch and the prop.
- [ ] **Step 7: Verify**
  - `npx tsc --noEmit && npx eslint components/home app/page.tsx` is clean, and `grep -rn "featuredTraders" frontend-client` finds nothing.
  - Run the dev server and check the home page in light and dark, at 375px and at 1280px.
- [ ] **Step 8: Commit**

```bash
git add frontend-client/components/home frontend-client/app/page.tsx
git commit -m "feat(client): home page leads with supply, installation and maintenance"
```

---

### Task 13: 3D cabin showcase

**Files:**
- Create: `frontend-client/components/home/HomeCabinShowcase.tsx` (three.js, client only)
- Create: `frontend-client/components/home/sections/CabinShowcaseSection.tsx`
- Modify: `frontend-client/components/home/HomeContent.tsx` (render the section in slot 5)

**Interfaces:**
- Produces:
  - `HomeCabinShowcase({ preset: CabinPreset; autoRotate: boolean })`.
  - `CABIN_PRESETS: CabinPreset[]`, where `CabinPreset = { id: string; ar: string; en: string; wall: { color: number; metalness: number; roughness: number }; floor: { color: number; roughness: number }; ceilingLight: number; trim: number }`.

- [ ] **Step 1: Build the scene.** Read `Cabin3DView.tsx` lines 160–260 for the renderer, environment and lighting setup, and copy that setup: ACES tone mapping, `RoomEnvironment` via PMREM, and hemisphere plus directional light. The cabin is 1.6 m wide, 1.4 m deep and 2.3 m high, with its front open so the interior is visible. It contains:
  - A floor slab.
  - Three walls, each split into three vertical panels with 4 mm trim gaps.
  - A ceiling with four emissive downlight discs.
  - A brushed-steel handrail on the back and side walls (a cylinder plus brackets).
  - A mirror panel on the upper half of the back wall (`metalness: 1`, `roughness: 0.05`).
  - A car operating panel on the right wall: a thin box with 8 small emissive button discs.
  - A contact shadow plane.

  Use `OrbitControls` with `enableZoom: false`, `enablePan: false`, `autoRotate` from the prop at speed 0.6, and polar angle limits of 60°–95°. Render on demand: request a frame on control change and while auto-rotating. Handle `ResizeObserver`. Dispose everything on unmount. Wrap the renderer creation in try/catch and render a static fallback if WebGL fails.
- [ ] **Step 2: Presets.** Swapping a preset mutates the existing materials' color, metalness and roughness in place, with no rebuild, and tweens over 300 ms. Define three presets:
  - "ستانلس هيرلاين": wall `0xb8bcc2`, metalness 0.9, roughness 0.35; floor `0x2b2d31`; light `0xffffff`.
  - "ذهبي فاخر": wall `0xc9a45c`, metalness 0.85, roughness 0.3; floor `0x1c1c1c`; light `0xfff1d6`.
  - "خشب دافئ": wall `0x8a5a3b`, metalness 0.05, roughness 0.7; floor `0xe8e2d6`; light `0xfff4e0`.
- [ ] **Step 3: The section.** Use a two-column layout, with copy on the start side and the canvas at a 4:5 aspect ratio on the other; on mobile the canvas stacks on top.
  - Title: "صمّم كابينة أسانسيرك بتقنية 3D".
  - Sub: "اختار الخامات والألوان والإضاءة وشوف الكابينة قدامك قبل التنفيذ."
  - Preset chips switch the finish; the selected chip uses the `aria-pressed` style.
  - Show a hint: "اسحب للف الكابينة".
  - CTA: "ابدأ التصميم" linking to `/design-cabin`.
  - Load the canvas with `dynamic(() => import("../HomeCabinShowcase"), { ssr: false })`, mounted only after an `IntersectionObserver` reports it within 200px of the viewport. Until then, render a token-colored skeleton at the same aspect ratio.
  - `autoRotate` is false when `window.matchMedia("(prefers-reduced-motion: reduce)")` matches.
- [ ] **Step 4: Verify**
  - `npx tsc --noEmit` and eslint are clean.
  - In the dev server: it rotates and can be dragged, presets switch instantly, and there are no console errors.
  - Run a Lighthouse audit of the home page on mobile with chrome-devtools-mcp and confirm three.js is not in the initial JS. The chunk should load only after scrolling (check the network panel).
- [ ] **Step 5: Commit**

```bash
git add frontend-client/components/home/HomeCabinShowcase.tsx frontend-client/components/home/sections/CabinShowcaseSection.tsx frontend-client/components/home/HomeContent.tsx
git commit -m "feat(client): interactive 3D cabin showcase on the home page"
```

---

### Task 14: Admin list page, sidebar and settings tab

**Files:**
- Modify: `frontend-admin/lib/api/client.ts` (add the service-request methods)
- Create: `frontend-admin/lib/service-requests.ts` (admin copies of the type and status labels; the admin app cannot import from `frontend-client`)
- Create: `frontend-admin/app/dashboard/service-requests/page.tsx`
- Modify: `frontend-admin/app/dashboard/layout.tsx` (sidebar entry and badge)
- Modify: `frontend-admin/app/dashboard/settings/page.tsx` (add the `services` tab, rendered by `RegistrySettingsTab`)

**Interfaces:**
- Produces these `apiClient` methods:
  - `getServiceRequests(params)`, `getServiceRequest(id)` and `getServiceRequestActionCount()`.
  - `confirmServicePayment(id)`, `rejectServiceReceipt(id, reason)`, `scheduleServiceVisit(id, dto)`, `recordServiceReport(id, dto)`, `upsertServiceQuote(id, dto)`, `confirmServiceDeposit(id)`, `rejectServiceDeposit(id, reason)`, `completeServiceRequest(id)` and `cancelServiceRequest(id, reason)`.

- [ ] **Step 1: API client methods.** Follow the admin client's existing axios style, one method per admin route from Task 6.
- [ ] **Step 2: List page.** Mirror `app/dashboard/wallet/page.tsx` or `order-deposits/page.tsx` (read one first) for the table, filters and pagination.
  - Columns: reference, type, customer or contact name with phone, governorate and city, fee, status badge, created date, and "فتح".
  - Status filter tabs: الكل, محتاج مراجعة (RECEIPT_SUBMITTED), مدفوع, متحدد ميعاد, عرض سعر, تنفيذ, مكتمل, ملغي.
  - Also a type select and a search input with a 300 ms debounce.
- [ ] **Step 3: Sidebar.** Add `{ name: "طلبات الخدمة", href: "/dashboard/service-requests", icon: Wrench, key: "service-requests" }` near the orders entries. Show a count badge from `getServiceRequestActionCount()`, fetched with the unread-notification count and using the same polling.
- [ ] **Step 4: Settings tab.** Add `{ id: "services", label: "الخدمات والمعاينات" }` to the settings page's tab list, rendered by `RegistrySettingsTab` with `tab="services"` the same way the contact and company tabs are. Also add a "الخدمات" child to the sidebar's settings children, if children are listed there.
- [ ] **Step 5: Verify.** `cd frontend-admin && npx tsc --noEmit` and eslint are clean. With the dev server running, the list loads, the filters work, and the settings tab saves the fees and they show on the storefront.
- [ ] **Step 6: Commit**

```bash
git add frontend-admin/lib frontend-admin/app/dashboard/service-requests/page.tsx frontend-admin/app/dashboard/layout.tsx frontend-admin/app/dashboard/settings/page.tsx
git commit -m "feat(admin): service request queue, sidebar badge and services settings"
```

---

### Task 15: Admin detail page with action panels

**Files:**
- Create: `frontend-admin/app/dashboard/service-requests/[id]/page.tsx`
- Create: `frontend-admin/components/service-requests/RequestSummary.tsx`, `ReceiptReview.tsx`, `ScheduleForm.tsx`, `ReportForm.tsx`, `QuoteBuilder.tsx` and `CancelDialog.tsx`

**Interfaces:**
- Consumes: the Task 14 API methods.
- Produces:
  - `<QuoteBuilder request onSaved />` shows a live preview. It re-implements the formula from `computeServiceQuote` in a local pure function, `previewQuote(lines, fee, pct)`, rounding half-up to 2 decimals. The server's result is authoritative.

- [ ] **Step 1: Layout.**
  - The left column is `RequestSummary`: customer (name, email, phone), contact numbers as `tel:` and WhatsApp links, the address with the map link, elevator details, photos in a lightbox grid, preferred date and slot, and the fee.
  - The right column holds the action panel for the current status:
    - RECEIPT_SUBMITTED: `ReceiptReview` shows the receipt image through the authenticated receipt route, as `order-deposits/page.tsx` does (read that page to copy how it opens `/files/receipts/...`), plus the reference. It has "تأكيد استلام المبلغ" and "رفض" (a reason dialog).
    - PAID or SCHEDULED: `ScheduleForm` with a datetime-local input, engineer name and engineer phone. It reads "إعادة جدولة" when the status is already SCHEDULED.
    - SCHEDULED or INSPECTED: `ReportForm` with a findings textarea and attachments uploaded through `uploadImage`.
    - INSPECTED or QUOTED: `QuoteBuilder`.
      - Editable rows of description, quantity and unit price, with add and remove.
      - Deposit percent, prefilled from the settings default via `/public/services/config`.
      - "صالح حتى" date, defaulting to today plus 14 days.
      - Notes.
      - Contract months and visits per month, shown only for `MAINTENANCE_CONTRACT`.
      - A live totals box: الإجمالي، خصم المعاينة، الصافي، المقدم.
      - The button reads "نشر العرض", or "تحديث العرض" when a quote already exists.
    - ACCEPTED: the deposit amount. When `depositStatus` is RECEIPT_SUBMITTED, reuse `ReceiptReview` for the deposit, confirming with `confirmServiceDeposit` and rejecting with `rejectServiceDeposit`. Otherwise show "في انتظار إيصال المقدم".
    - IN_PROGRESS: "تم التنفيذ" (a confirm dialog), which calls `completeServiceRequest`.
  - `CancelDialog` requires a reason and is available in every status that `ADMIN_CANCEL` allows (PENDING_PAYMENT through ACCEPTED).
  - Read-only history cards for the report and the quote whenever they exist.
  - Every mutation disables its button while pending, shows the server's error message on failure, and re-fetches on success.
- [ ] **Step 2: Verify.**
  - `npx tsc --noEmit` and eslint are clean.
  - Full manual loop with both dev servers:
    - Customer books with a receipt.
    - Admin rejects it, the customer re-uploads, and the admin confirms.
    - Admin schedules, writes a report and publishes a quote. Check that the live preview equals the saved totals.
    - Customer accepts and uploads the deposit.
    - Admin confirms, then completes.
  - Both apps show the correct state at every step, and the customer receives notifications.
- [ ] **Step 3: Commit**

```bash
git add frontend-admin/app/dashboard/service-requests frontend-admin/components/service-requests
git commit -m "feat(admin): service request detail with payment, visit, report and quote panels"
```

---

### Task 16: Full verification

- [ ] **Step 1: Backend**

```bash
cd backend && npx tsc --noEmit && npx jest && npx jest --config ./test/jest-e2e.json --runInBand
```

Expected: all green. Record the counts. The memory notes 3 pre-existing commission e2e failures in older runs; if any failure appears, confirm it also fails on `origin/master` before calling it pre-existing.

- [ ] **Step 2: Frontends**

```bash
cd frontend-client && npx tsc --noEmit && npm run lint && npm run build
cd ../frontend-admin && npx tsc --noEmit && npm run lint && npm run build
cd ../frontend-trader && npx tsc --noEmit
```

Expected: clean builds.

- [ ] **Step 3: Browser pass** with chrome-devtools-mcp: take screenshots of the home page, `/services/installation`, `/services/maintenance`, the booking wizard steps, the request detail at QUOTED, and the admin detail. Cover light and dark themes, at 375px and 1280px. There must be no console errors.

- [ ] **Step 4: Update the business guide.** Per memory, update `BUSINESS_OVERVIEW.html`, the Arabic business guide: add a "الخدمات: تركيب وصيانة" section with the lifecycle diagram.

- [ ] **Step 5: Commit any fixes, then use superpowers:finishing-a-development-branch.**
