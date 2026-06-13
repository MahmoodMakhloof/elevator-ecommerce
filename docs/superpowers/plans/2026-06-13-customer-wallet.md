# Customer Wallet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a per-customer ledger wallet that holds cashback/compensation/refund credits and penalty/forfeit debits, funded by manually-confirmed bank transfers (no payment gateway), where a negative balance blocks new orders.

**Architecture:** A new NestJS `WalletModule` (`backend/src/wallet/`) owns a `CustomerWallet` (cached balance) + append-only `WalletTransaction` ledger + `WalletTopup` request lifecycle. All balance changes flow through one atomic primitive (`applyEntry`) that locks the wallet row (`SELECT ... FOR UPDATE`) inside a Prisma transaction. Top-ups are confirmed by a new `FINANCE` role. Two small hooks integrate with existing code: an order-creation guard (`orders.service.ts`) and a failed-delivery penalty (`sub-orders.service.ts`). Customer UI lives in `frontend-client`; finance UI in `frontend-admin`.

**Tech Stack:** NestJS, Prisma, MySQL, Jest (unit + e2e with real MySQL + supertest), Next.js App Router (`frontend-client`, `frontend-admin`), shadcn/ui + Tailwind.

**Spec:** `docs/superpowers/specs/2026-06-13-customer-wallet-design.md`

---

## Conventions used throughout (read once)

- **Money:** `Float` in EGP (matches existing fields). Always round to 2 decimals with `round2()` (Task 2).
- **Auth:** `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles("ROLE")` + `@CurrentUser() user` (`user.id`, `user.role`). Guards/decorators live in `backend/src/common/`.
- **Route prefix:** global prefix is `api/v1`, so a `@Controller("wallet")` route is `GET /api/v1/wallet`. Controllers declare the bare path; e2e tests use the `/api/v1/...` full path.
- **Settings:** numeric/JSON policy values via `backend/src/common/platform-settings.util.ts` (`POLICY_KEYS`, `getNumericSetting`, `getJsonSetting`).
- **Unit tests:** `createMockPrisma([...models])` from `backend/test/helpers/prisma.mock.ts`; construct the service with `new XService(prisma as any)`.
- **e2e tests:** `createTestApp()`, `getPrisma(app)`, `truncateAll(prisma)`, `createActor(app, ROLE)`, `auth(actor)` from `backend/test/helpers/`.
- **Commit after every task.** Run the named tests before committing.

---

## Task 1: Schema — enums, models, FINANCE role, migration

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Create (generated): `backend/prisma/migrations/<timestamp>_customer_wallet/migration.sql`

- [ ] **Step 1: Add the `FINANCE` role to the `UserRole` enum**

In `backend/prisma/schema.prisma`, change the `UserRole` enum (currently lines ~14-19) to:

```prisma
enum UserRole {
  ADMIN
  TRADER
  CUSTOMER
  CABIN_MANUFACTURER // Cabin manufacturer (reuses TraderProfile + commission engine)
  FINANCE // Confirms wallet top-ups and posts manual ledger entries
}
```

- [ ] **Step 2: Add the wallet enums**

Add near the other enums (e.g. after `CustomerTrustStatus`, ~line 96):

```prisma
// ───────── Customer Wallet ─────────
enum WalletEntryType {
  CREDIT // money into the wallet (+)
  DEBIT  // money out of the wallet (-)
}

enum WalletEntryReason {
  CASHBACK                 // CREDIT — loyalty/goodwill (manual in v1)
  COMPENSATION             // CREDIT — service issue, delay, system fault (manual)
  REFUND                   // CREDIT — return-related refund (manual in v1)
  TOPUP                    // CREDIT — confirmed bank-transfer top-up
  PENALTY_FAILED_DELIVERY  // DEBIT  — customer-fault delivery failure
  DEPOSIT_FORFEIT          // DEBIT  — forfeited large-order deposit (manual in v1)
  ADJUSTMENT               // CREDIT or DEBIT — admin correction / manual payout-out
}

enum WalletTopupMethod {
  BANK_TRANSFER
  INSTAPAY
}

enum WalletTopupStatus {
  PENDING           // created; awaiting customer transfer + receipt
  RECEIPT_SUBMITTED // customer uploaded proof; in finance queue
  CONFIRMED         // finance verified funds → credited
  REJECTED          // finance rejected
  CANCELLED         // customer cancelled before confirmation
}
```

- [ ] **Step 3: Add the three models**

Add at the end of `schema.prisma` (before the final newline / alongside other models):

```prisma
model CustomerWallet {
  id        String   @id @default(uuid())
  userId    String   @unique
  user      User     @relation(fields: [userId], references: [id])
  balance   Float    @default(0) // cached; == sum(CREDIT) - sum(DEBIT). May be negative.
  currency  String   @default("EGP")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  transactions WalletTransaction[]
  topups       WalletTopup[]

  @@map("customer_wallets")
}

model WalletTransaction {
  id            String            @id @default(uuid())
  walletId      String
  wallet        CustomerWallet    @relation(fields: [walletId], references: [id])
  type          WalletEntryType
  reason        WalletEntryReason
  amount        Float // positive magnitude; sign implied by `type`
  balanceBefore Float
  balanceAfter  Float
  reference     String? // related orderId / subOrderId / returnId / topupId
  topupId       String? @unique // set for TOPUP entries → idempotency guard
  description   String? @db.Text
  createdById   String // finance/admin userId, or "SYSTEM" for auto entries
  createdAt     DateTime @default(now())

  @@index([walletId, createdAt])
  @@index([reason])
  @@map("wallet_transactions")
}

model WalletTopup {
  id              String            @id @default(uuid())
  walletId        String
  wallet          CustomerWallet    @relation(fields: [walletId], references: [id])
  amount          Float
  method          WalletTopupMethod @default(BANK_TRANSFER)
  referenceCode   String            @unique
  proofImageUrl   String?
  status          WalletTopupStatus @default(PENDING)
  reviewedById    String?
  reviewedAt      DateTime?
  rejectionReason String?           @db.Text
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  @@index([status])
  @@index([walletId])
  @@map("wallet_topups")
}
```

- [ ] **Step 4: Add the back-relation on `User`**

In the `User` model (starts ~line 187), add this line alongside the other relations:

```prisma
  wallet           CustomerWallet?
```

- [ ] **Step 5: Create and apply the migration**

Run: `cd backend && npm run prisma:migrate`
When prompted for a name, enter: `customer_wallet`
Expected: a new folder `backend/prisma/migrations/<timestamp>_customer_wallet/` with `migration.sql` that `ALTER`s the `users` enum, creates `customer_wallets`, `wallet_transactions`, `wallet_topups`, and the Prisma client regenerates without error.

- [ ] **Step 6: Verify the client typings exist**

Run: `cd backend && npx prisma generate && npx tsc --noEmit -p tsconfig.json 2>&1 | head -20`
Expected: no errors referencing `CustomerWallet`, `WalletTransaction`, `WalletTopup`, or `WalletEntryReason` (other pre-existing project errors, if any, are out of scope — but there should be none introduced by this task).

- [ ] **Step 7: Commit**

```bash
git add backend/prisma/schema.prisma backend/prisma/migrations
git commit -m "feat(wallet): schema — CustomerWallet, WalletTransaction, WalletTopup, FINANCE role"
```

---

## Task 2: `round2` money helper

**Files:**
- Create: `backend/src/common/money.util.ts`
- Test: `backend/src/common/money.util.spec.ts`

- [ ] **Step 1: Write the failing test**

`backend/src/common/money.util.spec.ts`:

```typescript
import { round2 } from "./money.util";

describe("round2", () => {
  it("rounds to 2 decimals", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(-50.555)).toBe(-50.56);
  });

  it("leaves clean values unchanged", () => {
    expect(round2(100)).toBe(100);
    expect(round2(-0)).toBe(0);
  });
});
```

- [ ] **Step 2: Run it (fails — module missing)**

Run: `cd backend && npx jest src/common/money.util.spec.ts`
Expected: FAIL ("Cannot find module './money.util'").

- [ ] **Step 3: Implement**

`backend/src/common/money.util.ts`:

```typescript
/** Round an EGP amount to 2 decimal places, avoiding binary-float drift. */
export function round2(value: number): number {
  const r = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}
```

- [ ] **Step 4: Run it (passes)**

Run: `cd backend && npx jest src/common/money.util.spec.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/common/money.util.ts backend/src/common/money.util.spec.ts
git commit -m "feat(wallet): add round2 money helper"
```

---

## Task 3: `WalletService` core ledger (getOrCreateWallet, applyEntry, getBalance)

**Files:**
- Create: `backend/src/wallet/wallet.service.ts`
- Test: `backend/src/wallet/wallet.service.spec.ts`

This is the single atomic primitive every balance change flows through.

- [ ] **Step 1: Write the failing test**

`backend/src/wallet/wallet.service.spec.ts`:

```typescript
import { BadRequestException } from "@nestjs/common";
import { WalletService } from "./wallet.service";
import { createMockPrisma } from "../../test/helpers/prisma.mock";

function mockPrisma() {
  const prisma = createMockPrisma(["customerWallet", "walletTransaction", "walletTopup"]);
  // $transaction(cb) runs the callback with the same mock as the tx client
  (prisma as any).$transaction = jest.fn((cb: any) => cb(prisma));
  // FOR UPDATE row read
  (prisma as any).$queryRaw = jest.fn().mockResolvedValue([{ balance: 0 }]);
  return prisma;
}

describe("WalletService.applyEntry", () => {
  let prisma: ReturnType<typeof mockPrisma>;
  let service: WalletService;

  beforeEach(() => {
    prisma = mockPrisma();
    service = new WalletService(prisma as any);
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
    prisma.walletTransaction.create.mockImplementation(({ data }: any) => ({ id: "t1", ...data }));
    prisma.customerWallet.update.mockResolvedValue({});
  });

  it("rejects non-positive amounts", async () => {
    await expect(
      service.applyEntry({ userId: "u1", type: "CREDIT", reason: "TOPUP", amount: 0, createdById: "f1" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects a reason/type mismatch (penalty must be DEBIT)", async () => {
    await expect(
      service.applyEntry({ userId: "u1", type: "CREDIT", reason: "PENALTY_FAILED_DELIVERY", amount: 10, createdById: "f1" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("credits: balanceAfter = before + amount, persists entry + new balance", async () => {
    (prisma as any).$queryRaw.mockResolvedValue([{ balance: 100 }]);
    const res = await service.applyEntry({ userId: "u1", type: "CREDIT", reason: "CASHBACK", amount: 50, createdById: "f1" });
    expect(res.balanceAfter).toBe(150);
    expect(prisma.walletTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ type: "CREDIT", amount: 50, balanceBefore: 100, balanceAfter: 150 }) }),
    );
    expect(prisma.customerWallet.update).toHaveBeenCalledWith({ where: { id: "w1" }, data: { balance: 150 } });
  });

  it("debits below zero (negative balance allowed)", async () => {
    (prisma as any).$queryRaw.mockResolvedValue([{ balance: 20 }]);
    const res = await service.applyEntry({ userId: "u1", type: "DEBIT", reason: "PENALTY_FAILED_DELIVERY", amount: 50, createdById: "SYSTEM" });
    expect(res.balanceAfter).toBe(-30);
  });
});

describe("WalletService.getBalance", () => {
  it("returns 0 for a brand-new wallet", async () => {
    const prisma = mockPrisma();
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
    const service = new WalletService(prisma as any);
    expect(await service.getBalance("u1")).toBe(0);
  });
});
```

- [ ] **Step 2: Run it (fails — service missing)**

Run: `cd backend && npx jest src/wallet/wallet.service.spec.ts`
Expected: FAIL ("Cannot find module './wallet.service'").

- [ ] **Step 3: Implement**

`backend/src/wallet/wallet.service.ts`:

```typescript
import { BadRequestException, Injectable } from "@nestjs/common";
import { Prisma, WalletEntryReason, WalletEntryType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { round2 } from "../common/money.util";

const CREDIT_REASONS: WalletEntryReason[] = ["CASHBACK", "COMPENSATION", "REFUND", "TOPUP", "ADJUSTMENT"];
const DEBIT_REASONS: WalletEntryReason[] = ["PENALTY_FAILED_DELIVERY", "DEPOSIT_FORFEIT", "ADJUSTMENT"];

export interface ApplyEntryParams {
  userId: string;
  type: WalletEntryType;
  reason: WalletEntryReason;
  amount: number;
  reference?: string;
  description?: string;
  createdById: string;
  topupId?: string;
}

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  getOrCreateWallet(userId: string) {
    return this.prisma.customerWallet.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  async getBalance(userId: string): Promise<number> {
    const wallet = await this.getOrCreateWallet(userId);
    return round2(wallet.balance);
  }

  private assertReasonMatchesType(reason: WalletEntryReason, type: WalletEntryType) {
    const allowed = type === "CREDIT" ? CREDIT_REASONS : DEBIT_REASONS;
    if (!allowed.includes(reason)) {
      throw new BadRequestException(`Reason ${reason} is not valid for a ${type} entry`);
    }
  }

  /** Atomic, row-locked ledger write. Opens its own transaction. */
  async applyEntry(params: ApplyEntryParams): Promise<{ transactionId: string; balanceAfter: number }> {
    if (!(params.amount > 0)) throw new BadRequestException("amount must be greater than 0");
    this.assertReasonMatchesType(params.reason, params.type);
    const wallet = await this.getOrCreateWallet(params.userId);
    return this.prisma.$transaction((tx) => this.applyEntryTx(tx as PrismaService, wallet.id, params));
  }

  /** Same as applyEntry but runs inside an existing transaction; locks the wallet row. */
  async applyEntryTx(
    tx: Prisma.TransactionClient,
    walletId: string,
    params: ApplyEntryParams,
  ): Promise<{ transactionId: string; balanceAfter: number }> {
    const rows = await tx.$queryRaw<{ balance: number }[]>(
      Prisma.sql`SELECT balance FROM customer_wallets WHERE id = ${walletId} FOR UPDATE`,
    );
    const balanceBefore = round2(rows[0]?.balance ?? 0);
    const delta = params.type === "CREDIT" ? params.amount : -params.amount;
    const balanceAfter = round2(balanceBefore + delta);

    const entry = await tx.walletTransaction.create({
      data: {
        walletId,
        type: params.type,
        reason: params.reason,
        amount: round2(params.amount),
        balanceBefore,
        balanceAfter,
        reference: params.reference ?? null,
        topupId: params.topupId ?? null,
        description: params.description ?? null,
        createdById: params.createdById,
      },
    });

    await tx.customerWallet.update({ where: { id: walletId }, data: { balance: balanceAfter } });
    return { transactionId: entry.id, balanceAfter };
  }
}
```

> Note: `applyEntryTx` is typed against `Prisma.TransactionClient` but the unit test passes the mock; `$queryRaw` is mocked to return `[{ balance }]`. Real atomicity/locking is exercised in the e2e task.

- [ ] **Step 4: Run it (passes)**

Run: `cd backend && npx jest src/wallet/wallet.service.spec.ts`
Expected: PASS (all cases).

- [ ] **Step 5: Commit**

```bash
git add backend/src/wallet/wallet.service.ts backend/src/wallet/wallet.service.spec.ts
git commit -m "feat(wallet): WalletService core ledger (applyEntry, getBalance)"
```

---

## Task 4: `WalletService` manual credit/debit + summary/history + reconcile

**Files:**
- Modify: `backend/src/wallet/wallet.service.ts`
- Modify: `backend/src/wallet/wallet.service.spec.ts`

- [ ] **Step 1: Add failing tests**

Append to `backend/src/wallet/wallet.service.spec.ts`:

```typescript
describe("WalletService manual entries", () => {
  let prisma: any;
  let service: WalletService;

  beforeEach(() => {
    prisma = createMockPrisma(["customerWallet", "walletTransaction", "walletTopup"]);
    prisma.$transaction = jest.fn((cb: any) => cb(prisma));
    prisma.$queryRaw = jest.fn().mockResolvedValue([{ balance: 0 }]);
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
    prisma.walletTransaction.create.mockImplementation(({ data }: any) => ({ id: "t1", ...data }));
    prisma.customerWallet.update.mockResolvedValue({});
    service = new WalletService(prisma as any);
  });

  it("manualCredit requires a non-empty note", async () => {
    await expect(
      service.manualCredit("u1", { amount: 10, reason: "COMPENSATION", note: "  " }, "f1"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("manualDebit rejects a credit-only reason", async () => {
    await expect(
      service.manualDebit("u1", { amount: 10, reason: "CASHBACK" as any, note: "x" }, "f1"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("manualCredit posts a CREDIT entry with the note as description", async () => {
    prisma.$queryRaw.mockResolvedValue([{ balance: 0 }]);
    const res = await service.manualCredit("u1", { amount: 25, reason: "CASHBACK", note: "loyalty" }, "f1");
    expect(res.balanceAfter).toBe(25);
    expect(prisma.walletTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ type: "CREDIT", reason: "CASHBACK", description: "loyalty", createdById: "f1" }) }),
    );
  });
});

describe("WalletService.getWalletSummary / getTransactions", () => {
  let prisma: any;
  let service: WalletService;
  beforeEach(() => {
    prisma = createMockPrisma(["customerWallet", "walletTransaction", "walletTopup"]);
    prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: -30, currency: "EGP" });
    service = new WalletService(prisma as any);
  });

  it("summary exposes balance + isInDebt", async () => {
    const s = await service.getWalletSummary("u1");
    expect(s.balance).toBe(-30);
    expect(s.isInDebt).toBe(true);
    expect(s.currency).toBe("EGP");
  });

  it("getTransactions paginates by walletId", async () => {
    prisma.walletTransaction.findMany.mockResolvedValue([{ id: "t1" }]);
    prisma.walletTransaction.count.mockResolvedValue(1);
    const res = await service.getTransactions("u1", 1, 20);
    expect(prisma.walletTransaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { walletId: "w1" }, orderBy: { createdAt: "desc" }, skip: 0, take: 20 }),
    );
    expect(res.total).toBe(1);
    expect(res.data).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run (fails — methods missing)**

Run: `cd backend && npx jest src/wallet/wallet.service.spec.ts`
Expected: FAIL ("service.manualCredit is not a function").

- [ ] **Step 3: Implement — add to `WalletService`**

Add these methods to `backend/src/wallet/wallet.service.ts`:

```typescript
  private assertNote(note?: string) {
    if (!note || note.trim().length === 0) {
      throw new BadRequestException("A note is required for manual wallet entries");
    }
  }

  manualCredit(
    userId: string,
    body: { amount: number; reason: WalletEntryReason; note: string; reference?: string },
    financeUserId: string,
  ) {
    this.assertNote(body.note);
    return this.applyEntry({
      userId,
      type: "CREDIT",
      reason: body.reason,
      amount: body.amount,
      description: body.note.trim(),
      reference: body.reference,
      createdById: financeUserId,
    });
  }

  manualDebit(
    userId: string,
    body: { amount: number; reason: WalletEntryReason; note: string; reference?: string },
    financeUserId: string,
  ) {
    this.assertNote(body.note);
    return this.applyEntry({
      userId,
      type: "DEBIT",
      reason: body.reason,
      amount: body.amount,
      description: body.note.trim(),
      reference: body.reference,
      createdById: financeUserId,
    });
  }

  async getWalletSummary(userId: string) {
    const wallet = await this.getOrCreateWallet(userId);
    const balance = round2(wallet.balance);
    return { balance, currency: wallet.currency, isInDebt: balance < -0.005 };
  }

  async getTransactions(userId: string, page = 1, pageSize = 20) {
    const wallet = await this.getOrCreateWallet(userId);
    const skip = (Math.max(1, page) - 1) * pageSize;
    const [data, total] = await Promise.all([
      this.prisma.walletTransaction.findMany({
        where: { walletId: wallet.id },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      this.prisma.walletTransaction.count({ where: { walletId: wallet.id } }),
    ]);
    return { data, total, page, pageSize };
  }

  /** Audit helper: cached balance must equal the ledger sum. */
  async reconcile(userId: string) {
    const wallet = await this.getOrCreateWallet(userId);
    const entries = await this.prisma.walletTransaction.findMany({ where: { walletId: wallet.id } });
    const computed = round2(
      entries.reduce((sum, e) => sum + (e.type === "CREDIT" ? e.amount : -e.amount), 0),
    );
    return { cached: round2(wallet.balance), computed, consistent: round2(wallet.balance) === computed };
  }
```

- [ ] **Step 4: Run (passes)**

Run: `cd backend && npx jest src/wallet/wallet.service.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wallet/wallet.service.ts backend/src/wallet/wallet.service.spec.ts
git commit -m "feat(wallet): manual credit/debit, summary, history, reconcile"
```

---

## Task 5: Add the failed-delivery penalty setting

**Files:**
- Modify: `backend/src/common/platform-settings.util.ts`

- [ ] **Step 1: Add the key + default**

In `POLICY_KEYS` add:

```typescript
  WALLET_PENALTY_FAILED_DELIVERY: "wallet_penalty_failed_delivery_egp",
```

In `POLICY_DEFAULTS` add:

```typescript
  [POLICY_KEYS.WALLET_PENALTY_FAILED_DELIVERY]: 0, // 0 = auto-penalty disabled by default
```

- [ ] **Step 2: Type-check**

Run: `cd backend && npx tsc --noEmit -p tsconfig.json 2>&1 | grep platform-settings || echo OK`
Expected: `OK` (no new errors).

- [ ] **Step 3: Commit**

```bash
git add backend/src/common/platform-settings.util.ts
git commit -m "feat(wallet): add WALLET_PENALTY_FAILED_DELIVERY setting (default 0)"
```

---

## Task 6: `WalletTopupService` — create, submit receipt, cancel, list

**Files:**
- Create: `backend/src/wallet/wallet-topup.service.ts`
- Test: `backend/src/wallet/wallet-topup.service.spec.ts`

- [ ] **Step 1: Write the failing test**

`backend/src/wallet/wallet-topup.service.spec.ts`:

```typescript
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { WalletTopupService } from "./wallet-topup.service";
import { WalletService } from "./wallet.service";
import { createMockPrisma } from "../../test/helpers/prisma.mock";

function setup() {
  const prisma: any = createMockPrisma(["customerWallet", "walletTopup", "walletTransaction", "systemSetting"]);
  prisma.$transaction = jest.fn((cb: any) => cb(prisma));
  prisma.$queryRaw = jest.fn().mockResolvedValue([{ balance: 0 }]);
  const wallet = new WalletService(prisma as any);
  const service = new WalletTopupService(prisma as any, wallet);
  prisma.customerWallet.upsert.mockResolvedValue({ id: "w1", userId: "u1", balance: 0 });
  return { prisma, service };
}

describe("WalletTopupService.createTopup", () => {
  it("rejects non-positive amount", async () => {
    const { service } = setup();
    await expect(service.createTopup("u1", { amount: 0, method: "BANK_TRANSFER" })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("creates a PENDING topup with a unique referenceCode + company account", async () => {
    const { prisma, service } = setup();
    prisma.systemSetting.findUnique.mockResolvedValue({ key: "platform_bank_details", value: JSON.stringify({ bank: "X", iban: "EG..." }) });
    prisma.walletTopup.create.mockImplementation(({ data }: any) => ({ id: "tp1", status: "PENDING", ...data }));
    const res = await service.createTopup("u1", { amount: 5000, method: "INSTAPAY" });
    expect(res.topup.status).toBe("PENDING");
    expect(res.topup.referenceCode).toMatch(/^WALLET-/);
    expect(res.companyAccount).toEqual({ bank: "X", iban: "EG..." });
  });
});

describe("WalletTopupService.submitReceipt", () => {
  it("404 when topup not found / not owned", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue(null);
    await expect(service.submitReceipt("u1", "tp1", { proofImageUrl: "u" })).rejects.toBeInstanceOf(NotFoundException);
  });

  it("403 when topup belongs to another user", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "PENDING", wallet: { userId: "other" } });
    await expect(service.submitReceipt("u1", "tp1", { proofImageUrl: "u" })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("moves PENDING → RECEIPT_SUBMITTED", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", status: "PENDING", wallet: { userId: "u1" } });
    prisma.walletTopup.update.mockImplementation(({ data }: any) => ({ id: "tp1", ...data }));
    const res = await service.submitReceipt("u1", "tp1", { proofImageUrl: "https://img/r.png" });
    expect(res.status).toBe("RECEIPT_SUBMITTED");
    expect(prisma.walletTopup.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "tp1" }, data: expect.objectContaining({ status: "RECEIPT_SUBMITTED", proofImageUrl: "https://img/r.png" }) }),
    );
  });
});
```

- [ ] **Step 2: Run (fails — service missing)**

Run: `cd backend && npx jest src/wallet/wallet-topup.service.spec.ts`
Expected: FAIL ("Cannot find module './wallet-topup.service'").

- [ ] **Step 3: Implement**

`backend/src/wallet/wallet-topup.service.ts`:

```typescript
import { randomUUID } from "crypto";
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { WalletTopupMethod, WalletTopupStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { WalletService } from "./wallet.service";
import { POLICY_KEYS, getJsonSetting } from "../common/platform-settings.util";

@Injectable()
export class WalletTopupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
  ) {}

  async createTopup(userId: string, dto: { amount: number; method?: WalletTopupMethod }) {
    if (!(dto.amount > 0)) throw new BadRequestException("amount must be greater than 0");
    const wallet = await this.wallet.getOrCreateWallet(userId);
    const referenceCode = `WALLET-${randomUUID().slice(0, 8).toUpperCase()}`;
    const topup = await this.prisma.walletTopup.create({
      data: {
        walletId: wallet.id,
        amount: dto.amount,
        method: dto.method ?? "BANK_TRANSFER",
        referenceCode,
        status: "PENDING",
      },
    });
    const companyAccount = await getJsonSetting(this.prisma, POLICY_KEYS.PLATFORM_BANK_DETAILS);
    return { topup, companyAccount };
  }

  private async loadOwnedTopup(userId: string, topupId: string) {
    const topup = await this.prisma.walletTopup.findUnique({
      where: { id: topupId },
      include: { wallet: true },
    });
    if (!topup) throw new NotFoundException("Top-up not found");
    if (topup.wallet.userId !== userId) throw new ForbiddenException("Not your top-up");
    return topup;
  }

  async submitReceipt(userId: string, topupId: string, dto: { proofImageUrl: string }) {
    const topup = await this.loadOwnedTopup(userId, topupId);
    if (topup.status !== "PENDING" && topup.status !== "RECEIPT_SUBMITTED") {
      throw new BadRequestException(`Cannot attach a receipt to a ${topup.status} top-up`);
    }
    return this.prisma.walletTopup.update({
      where: { id: topupId },
      data: { proofImageUrl: dto.proofImageUrl, status: "RECEIPT_SUBMITTED" },
    });
  }

  async cancelTopup(userId: string, topupId: string) {
    const topup = await this.loadOwnedTopup(userId, topupId);
    if (topup.status === "CONFIRMED") throw new BadRequestException("Confirmed top-ups cannot be cancelled");
    if (topup.status === "REJECTED" || topup.status === "CANCELLED") return topup;
    return this.prisma.walletTopup.update({ where: { id: topupId }, data: { status: "CANCELLED" } });
  }

  async listMyTopups(userId: string, status?: WalletTopupStatus) {
    const wallet = await this.wallet.getOrCreateWallet(userId);
    return this.prisma.walletTopup.findMany({
      where: { walletId: wallet.id, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
    });
  }
}
```

- [ ] **Step 4: Run (passes)**

Run: `cd backend && npx jest src/wallet/wallet-topup.service.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wallet/wallet-topup.service.ts backend/src/wallet/wallet-topup.service.spec.ts
git commit -m "feat(wallet): top-up create/submit-receipt/cancel/list"
```

---

## Task 7: `WalletTopupService` — confirm (idempotent) + reject + queue

**Files:**
- Modify: `backend/src/wallet/wallet-topup.service.ts`
- Modify: `backend/src/wallet/wallet-topup.service.spec.ts`

- [ ] **Step 1: Add failing tests**

Append to `backend/src/wallet/wallet-topup.service.spec.ts`:

```typescript
describe("WalletTopupService.confirmTopup", () => {
  it("credits the wallet and marks CONFIRMED", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", walletId: "w1", amount: 5000, status: "RECEIPT_SUBMITTED" });
    prisma.$queryRaw.mockResolvedValue([{ balance: 0 }]);
    prisma.walletTransaction.create.mockImplementation(({ data }: any) => ({ id: "t1", ...data }));
    prisma.customerWallet.update.mockResolvedValue({});
    prisma.walletTopup.update.mockImplementation(({ data }: any) => ({ id: "tp1", ...data }));

    const res = await service.confirmTopup("tp1", "fin1");
    expect(res.status).toBe("CONFIRMED");
    expect(prisma.walletTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ reason: "TOPUP", type: "CREDIT", amount: 5000, topupId: "tp1", createdById: "fin1" }) }),
    );
  });

  it("is idempotent: confirming an already-CONFIRMED top-up throws and posts no credit", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", walletId: "w1", amount: 5000, status: "CONFIRMED" });
    await expect(service.confirmTopup("tp1", "fin1")).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
  });
});

describe("WalletTopupService.rejectTopup", () => {
  it("marks REJECTED with a reason, no credit", async () => {
    const { prisma, service } = setup();
    prisma.walletTopup.findUnique.mockResolvedValue({ id: "tp1", walletId: "w1", amount: 5000, status: "RECEIPT_SUBMITTED" });
    prisma.walletTopup.update.mockImplementation(({ data }: any) => ({ id: "tp1", ...data }));
    const res = await service.rejectTopup("tp1", "fin1", "no funds received");
    expect(res.status).toBe("REJECTED");
    expect(res.rejectionReason).toBe("no funds received");
    expect(prisma.walletTransaction.create).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run (fails)**

Run: `cd backend && npx jest src/wallet/wallet-topup.service.spec.ts`
Expected: FAIL ("service.confirmTopup is not a function").

- [ ] **Step 3: Implement — add to `WalletTopupService`**

Add these methods (and the `WalletEntryReason` import is not needed; reason is a literal):

```typescript
  async confirmTopup(topupId: string, financeUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      const topup = await tx.walletTopup.findUnique({ where: { id: topupId } });
      if (!topup) throw new NotFoundException("Top-up not found");
      if (topup.status !== "PENDING" && topup.status !== "RECEIPT_SUBMITTED") {
        throw new BadRequestException(`Top-up already ${topup.status}`);
      }
      await this.wallet.applyEntryTx(tx, topup.walletId, {
        userId: "", // unused inside Tx path
        type: "CREDIT",
        reason: "TOPUP",
        amount: topup.amount,
        topupId: topup.id,
        reference: topup.id,
        description: `Top-up ${topup.referenceCode}`,
        createdById: financeUserId,
      });
      return tx.walletTopup.update({
        where: { id: topupId },
        data: { status: "CONFIRMED", reviewedById: financeUserId, reviewedAt: new Date() },
      });
    });
  }

  async rejectTopup(topupId: string, financeUserId: string, reason: string) {
    const topup = await this.prisma.walletTopup.findUnique({ where: { id: topupId } });
    if (!topup) throw new NotFoundException("Top-up not found");
    if (topup.status !== "PENDING" && topup.status !== "RECEIPT_SUBMITTED") {
      throw new BadRequestException(`Top-up already ${topup.status}`);
    }
    return this.prisma.walletTopup.update({
      where: { id: topupId },
      data: { status: "REJECTED", reviewedById: financeUserId, reviewedAt: new Date(), rejectionReason: reason },
    });
  }

  async listQueue(status?: WalletTopupStatus) {
    return this.prisma.walletTopup.findMany({
      where: status ? { status } : { status: "RECEIPT_SUBMITTED" },
      orderBy: { createdAt: "asc" },
      include: { wallet: { include: { user: { select: { id: true, name: true, email: true } } } } },
    });
  }
```

> The idempotency guarantee is double-layered: the status guard above **and** the `@unique` `topupId` column on `WalletTransaction` (a second confirm would violate the unique constraint even under a race).

- [ ] **Step 4: Run (passes)**

Run: `cd backend && npx jest src/wallet/wallet-topup.service.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wallet/wallet-topup.service.ts backend/src/wallet/wallet-topup.service.spec.ts
git commit -m "feat(wallet): idempotent top-up confirm, reject, finance queue"
```

---

## Task 8: DTOs + controllers + module wiring

**Files:**
- Create: `backend/src/wallet/dto/wallet.dto.ts`
- Create: `backend/src/wallet/wallet.controller.ts`
- Create: `backend/src/wallet/wallet-admin.controller.ts`
- Create: `backend/src/wallet/wallet.module.ts`
- Modify: `backend/src/app.module.ts`

- [ ] **Step 1: Create the DTOs**

`backend/src/wallet/dto/wallet.dto.ts`:

```typescript
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString } from "class-validator";
import { WalletEntryReason, WalletTopupMethod } from "@prisma/client";

export class CreateTopupDto {
  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsOptional()
  @IsEnum(WalletTopupMethod)
  method?: WalletTopupMethod;
}

export class SubmitReceiptDto {
  @IsString()
  @IsNotEmpty()
  proofImageUrl!: string;
}

export class RejectTopupDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class ManualEntryDto {
  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsEnum(WalletEntryReason)
  reason!: WalletEntryReason;

  @IsString()
  @IsNotEmpty()
  note!: string;

  @IsOptional()
  @IsString()
  reference?: string;
}
```

- [ ] **Step 2: Create the customer controller**

`backend/src/wallet/wallet.controller.ts`:

```typescript
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { WalletService } from "./wallet.service";
import { WalletTopupService } from "./wallet-topup.service";
import { CreateTopupDto, SubmitReceiptDto } from "./dto/wallet.dto";

@ApiTags("Wallet")
@Controller("wallet")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class WalletController {
  constructor(
    private readonly wallet: WalletService,
    private readonly topups: WalletTopupService,
  ) {}

  @Get()
  @Roles("CUSTOMER")
  getMyWallet(@CurrentUser() user: any) {
    return this.wallet.getWalletSummary(user.id);
  }

  @Get("transactions")
  @Roles("CUSTOMER")
  getTransactions(@CurrentUser() user: any, @Query("page") page = "1") {
    return this.wallet.getTransactions(user.id, parseInt(page, 10) || 1, 20);
  }

  @Get("topups")
  @Roles("CUSTOMER")
  listMyTopups(@CurrentUser() user: any) {
    return this.topups.listMyTopups(user.id);
  }

  @Post("topups")
  @Roles("CUSTOMER")
  createTopup(@CurrentUser() user: any, @Body() dto: CreateTopupDto) {
    return this.topups.createTopup(user.id, dto);
  }

  @Post("topups/:id/receipt")
  @Roles("CUSTOMER")
  submitReceipt(@CurrentUser() user: any, @Param("id", ParseUUIDPipe) id: string, @Body() dto: SubmitReceiptDto) {
    return this.topups.submitReceipt(user.id, id, dto);
  }

  @Post("topups/:id/cancel")
  @Roles("CUSTOMER")
  cancelTopup(@CurrentUser() user: any, @Param("id", ParseUUIDPipe) id: string) {
    return this.topups.cancelTopup(user.id, id);
  }
}
```

- [ ] **Step 3: Create the finance/admin controller**

`backend/src/wallet/wallet-admin.controller.ts`:

```typescript
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { WalletTopupStatus } from "@prisma/client";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { WalletService } from "./wallet.service";
import { WalletTopupService } from "./wallet-topup.service";
import { ManualEntryDto, RejectTopupDto } from "./dto/wallet.dto";

@ApiTags("Wallet Admin")
@Controller("admin/wallet")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("FINANCE", "ADMIN")
@ApiBearerAuth()
export class WalletAdminController {
  constructor(
    private readonly wallet: WalletService,
    private readonly topups: WalletTopupService,
  ) {}

  @Get("topups")
  queue(@Query("status") status?: WalletTopupStatus) {
    return this.topups.listQueue(status);
  }

  @Post("topups/:id/confirm")
  confirm(@CurrentUser() user: any, @Param("id", ParseUUIDPipe) id: string) {
    return this.topups.confirmTopup(id, user.id);
  }

  @Post("topups/:id/reject")
  reject(@CurrentUser() user: any, @Param("id", ParseUUIDPipe) id: string, @Body() dto: RejectTopupDto) {
    return this.topups.rejectTopup(id, user.id, dto.reason);
  }

  @Get(":userId")
  view(@Param("userId", ParseUUIDPipe) userId: string) {
    return this.wallet.getWalletSummary(userId).then(async (summary) => ({
      summary,
      reconcile: await this.wallet.reconcile(userId),
      transactions: (await this.wallet.getTransactions(userId, 1, 50)).data,
    }));
  }

  @Post(":userId/credit")
  credit(@CurrentUser() user: any, @Param("userId", ParseUUIDPipe) userId: string, @Body() dto: ManualEntryDto) {
    return this.wallet.manualCredit(userId, dto, user.id);
  }

  @Post(":userId/debit")
  debit(@CurrentUser() user: any, @Param("userId", ParseUUIDPipe) userId: string, @Body() dto: ManualEntryDto) {
    return this.wallet.manualDebit(userId, dto, user.id);
  }
}
```

- [ ] **Step 4: Create the module**

`backend/src/wallet/wallet.module.ts`:

```typescript
import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { WalletService } from "./wallet.service";
import { WalletTopupService } from "./wallet-topup.service";
import { WalletController } from "./wallet.controller";
import { WalletAdminController } from "./wallet-admin.controller";

@Module({
  imports: [PrismaModule],
  controllers: [WalletController, WalletAdminController],
  providers: [WalletService, WalletTopupService],
  exports: [WalletService],
})
export class WalletModule {}
```

- [ ] **Step 5: Register in `AppModule`**

In `backend/src/app.module.ts`, import `WalletModule` and add it to the `imports` array (follow the existing import style there).

- [ ] **Step 6: Build the app to verify wiring**

Run: `cd backend && npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "wallet|Wallet" || echo OK`
Expected: `OK` (no wallet-related type errors).

- [ ] **Step 7: Commit**

```bash
git add backend/src/wallet/dto backend/src/wallet/wallet.controller.ts backend/src/wallet/wallet-admin.controller.ts backend/src/wallet/wallet.module.ts backend/src/app.module.ts
git commit -m "feat(wallet): DTOs, customer + finance controllers, module wiring"
```

---

## Task 9: Order-creation guard (block on negative balance)

**Files:**
- Modify: `backend/src/orders/orders.service.ts` (in `create()`, after the `trustStatus === "BLOCKED"` check, ~line 42+)
- Test: `backend/src/orders/orders.service.spec.ts` (add a test; create the file if absent following the unit-test pattern)

- [ ] **Step 1: Write the failing test**

Add to `backend/src/orders/orders.service.spec.ts` a focused test for the guard. If the file does not exist, create it with this content (adjust the constructor args to match the real `OrdersService` constructor — inspect the top of `orders.service.ts` and pass mocks/`undefined` for unused deps):

```typescript
import { BadRequestException } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { createMockPrisma } from "../../test/helpers/prisma.mock";

describe("OrdersService.create — wallet debt guard", () => {
  it("rejects order creation when wallet balance is negative", async () => {
    const prisma: any = createMockPrisma(["user", "customerWallet"]);
    prisma.user.findUnique.mockResolvedValue({ id: "u1", name: "C", trustStatus: "NORMAL" });
    prisma.customerWallet.findUnique.mockResolvedValue({ id: "w1", userId: "u1", balance: -250 });
    // Construct with prisma; other deps unused before the guard runs.
    const service = new OrdersService(prisma as any /*, ...other mocks as undefined */);
    await expect(service.create("u1", { items: [] } as any)).rejects.toBeInstanceOf(BadRequestException);
  });
});
```

- [ ] **Step 2: Run (fails — no guard yet)**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts -t "wallet debt guard"`
Expected: FAIL (no exception thrown, or wrong type).

- [ ] **Step 3: Implement the guard**

In `backend/src/orders/orders.service.ts`, immediately after the existing `trustStatus === "BLOCKED"` block inside `create()`, add:

```typescript
    // WALLET DEBT GUARD: a negative wallet balance (unpaid penalties/forfeits)
    // blocks new orders until the customer settles it via a top-up.
    const debtWallet = await this.prisma.customerWallet.findUnique({ where: { userId } });
    if (debtWallet && debtWallet.balance < -0.005) {
      throw new BadRequestException(
        "Your wallet has an outstanding balance. Please settle it before placing new orders.",
      );
    }
```

Ensure `BadRequestException` is in the `@nestjs/common` import at the top of the file (add it if missing).

- [ ] **Step 4: Run (passes)**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts -t "wallet debt guard"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/orders/orders.service.ts backend/src/orders/orders.service.spec.ts
git commit -m "feat(wallet): block order creation on negative wallet balance"
```

---

## Task 10: Failed-delivery penalty hook

**Files:**
- Modify: `backend/src/sub-orders/sub-orders.service.ts` (inject `WalletService`; add the debit in `reportDeliveryFailure` where `customerFault` is handled)
- Modify: `backend/src/sub-orders/sub-orders.module.ts` (import `WalletModule`)
- Test: `backend/src/sub-orders/sub-orders.service.spec.ts` (add a test, or a new focused spec `sub-orders.penalty.spec.ts`)

- [ ] **Step 1: Write the failing test**

Create `backend/src/sub-orders/sub-orders.penalty.spec.ts`:

```typescript
import { SubOrdersService } from "./sub-orders.service";

describe("SubOrdersService — failed-delivery wallet penalty", () => {
  it("applies a DEBIT of the configured penalty amount on customer-fault failure", async () => {
    const walletService = { applyEntry: jest.fn().mockResolvedValue({ balanceAfter: -500 }) };
    // Minimal service with only the penalty helper exercised:
    const service = Object.create(SubOrdersService.prototype) as any;
    service.walletService = walletService;
    service.prisma = {
      systemSetting: { findUnique: jest.fn().mockResolvedValue({ key: "wallet_penalty_failed_delivery_egp", value: "500" }) },
    };

    await service.applyFailedDeliveryPenalty("u1", "so1");

    expect(walletService.applyEntry).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", type: "DEBIT", reason: "PENALTY_FAILED_DELIVERY", amount: 500, reference: "so1", createdById: "SYSTEM" }),
    );
  });

  it("does nothing when the penalty setting is 0", async () => {
    const walletService = { applyEntry: jest.fn() };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.walletService = walletService;
    service.prisma = { systemSetting: { findUnique: jest.fn().mockResolvedValue({ value: "0" }) } };

    await service.applyFailedDeliveryPenalty("u1", "so1");
    expect(walletService.applyEntry).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run (fails — method missing)**

Run: `cd backend && npx jest src/sub-orders/sub-orders.penalty.spec.ts`
Expected: FAIL ("service.applyFailedDeliveryPenalty is not a function").

- [ ] **Step 3: Implement**

In `backend/src/sub-orders/sub-orders.service.ts`:

1. Add imports at the top:

```typescript
import { WalletService } from "../wallet/wallet.service";
import { POLICY_KEYS, getNumericSetting } from "../common/platform-settings.util";
```

(If `getNumericSetting`/`POLICY_KEYS` are already imported, don't duplicate.)

2. Add `private readonly walletService: WalletService` to the constructor parameter list (append it after existing params).

3. Add the helper method:

```typescript
  /** Debit a customer's wallet by the configured penalty for a customer-fault delivery failure. */
  async applyFailedDeliveryPenalty(userId: string, subOrderId: string): Promise<void> {
    try {
      const penalty = await getNumericSetting(this.prisma, POLICY_KEYS.WALLET_PENALTY_FAILED_DELIVERY, 0);
      if (penalty > 0) {
        await this.walletService.applyEntry({
          userId,
          type: "DEBIT",
          reason: "PENALTY_FAILED_DELIVERY",
          amount: penalty,
          reference: subOrderId,
          description: "Customer-fault delivery failure penalty",
          createdById: "SYSTEM",
        });
      }
    } catch (err) {
      // Penalty must never block the delivery-failure flow; swallow and continue.
    }
  }
```

4. In `reportDeliveryFailure`, inside the `if (customerFault) { ... }` branch (right after `await this.applyCustomerTrustEvent(...)`), add:

```typescript
      await this.applyFailedDeliveryPenalty(subOrder.order.userId, subOrderId);
```

- [ ] **Step 4: Import `WalletModule` into `SubOrdersModule`**

In `backend/src/sub-orders/sub-orders.module.ts`, add `import { WalletModule } from "../wallet/wallet.module";` and add `WalletModule` to the `imports` array.

- [ ] **Step 5: Run (passes) + type-check**

Run: `cd backend && npx jest src/sub-orders/sub-orders.penalty.spec.ts && npx tsc --noEmit -p tsconfig.json 2>&1 | grep sub-orders || echo OK`
Expected: tests PASS; `OK` for type-check.

- [ ] **Step 6: Commit**

```bash
git add backend/src/sub-orders/sub-orders.service.ts backend/src/sub-orders/sub-orders.module.ts backend/src/sub-orders/sub-orders.penalty.spec.ts
git commit -m "feat(wallet): penalty debit on customer-fault delivery failure"
```

---

## Task 11: e2e — full wallet lifecycle, authz, order block, penalty

**Files:**
- Modify: `backend/test/helpers/auth.helper.ts` (add `"FINANCE"` to the role union)
- Create: `backend/test/e2e/wallet.e2e-spec.ts`

- [ ] **Step 1: Allow a FINANCE actor**

In `backend/test/helpers/auth.helper.ts`, change the `createActor` `role` parameter type from `'ADMIN' | 'TRADER' | 'CUSTOMER'` to `'ADMIN' | 'TRADER' | 'CUSTOMER' | 'FINANCE'`. Make the same change to the `TestActor.role` type if it is similarly constrained.

- [ ] **Step 2: Write the e2e spec**

`backend/test/e2e/wallet.e2e-spec.ts`:

```typescript
import { INestApplication } from "@nestjs/common";
import * as request from "supertest";
import { createTestApp, getPrisma } from "../helpers/app.factory";
import { createActor, auth, TestActor } from "../helpers/auth.helper";
import { truncateAll } from "../helpers/db.helper";

describe("Wallet (e2e)", () => {
  let app: INestApplication;
  let prisma: any;
  let customer: TestActor;
  let other: TestActor;
  let finance: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    customer = await createActor(app, "CUSTOMER");
    other = await createActor(app, "CUSTOMER");
    finance = await createActor(app, "FINANCE");
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it("new wallet starts at 0", async () => {
    const res = await http().get("/api/v1/wallet").set(auth(customer)).expect(200);
    expect(res.body.balance).toBe(0);
    expect(res.body.isInDebt).toBe(false);
  });

  it("full top-up lifecycle credits the balance", async () => {
    const create = await http().post("/api/v1/wallet/topups").set(auth(customer)).send({ amount: 5000, method: "INSTAPAY" }).expect(201);
    const topupId = create.body.topup.id;
    expect(create.body.topup.referenceCode).toMatch(/^WALLET-/);

    await http().post(`/api/v1/wallet/topups/${topupId}/receipt`).set(auth(customer)).send({ proofImageUrl: "https://img/r.png" }).expect(201);

    // another customer cannot confirm; only FINANCE
    await http().post(`/api/v1/admin/wallet/topups/${topupId}/confirm`).set(auth(customer)).expect(403);

    await http().post(`/api/v1/admin/wallet/topups/${topupId}/confirm`).set(auth(finance)).expect(201);

    const after = await http().get("/api/v1/wallet").set(auth(customer)).expect(200);
    expect(after.body.balance).toBe(5000);
  });

  it("double-confirm is rejected (idempotent)", async () => {
    const create = await http().post("/api/v1/wallet/topups").set(auth(customer)).send({ amount: 100 }).expect(201);
    const id = create.body.topup.id;
    await http().post(`/api/v1/admin/wallet/topups/${id}/confirm`).set(auth(finance)).expect(201);
    await http().post(`/api/v1/admin/wallet/topups/${id}/confirm`).set(auth(finance)).expect(400);
  });

  it("finance manual debit can push the wallet negative and block orders, top-up unblocks", async () => {
    // debit beyond balance → negative
    await http().post(`/api/v1/admin/wallet/${other.id}/debit`).set(auth(finance))
      .send({ amount: 300, reason: "DEPOSIT_FORFEIT", note: "abandoned large order" }).expect(201);

    const w = await http().get("/api/v1/wallet").set(auth(other)).expect(200);
    expect(w.body.balance).toBe(-300);
    expect(w.body.isInDebt).toBe(true);

    // a credit restores it
    await http().post(`/api/v1/admin/wallet/${other.id}/credit`).set(auth(finance))
      .send({ amount: 300, reason: "ADJUSTMENT", note: "settled offline" }).expect(201);
    const w2 = await http().get("/api/v1/wallet").set(auth(other)).expect(200);
    expect(w2.body.balance).toBe(0);
  });

  it("a customer cannot read another customer's admin wallet view", async () => {
    await http().get(`/api/v1/admin/wallet/${customer.id}`).set(auth(other)).expect(403);
  });

  it("manual debit requires a note", async () => {
    await http().post(`/api/v1/admin/wallet/${other.id}/debit`).set(auth(finance))
      .send({ amount: 50, reason: "ADJUSTMENT", note: "" }).expect(400);
  });
});
```

> If the order-block path is reachable in e2e (depends on how much order setup `create()` needs), add an order-creation test that expects `400` while the wallet is negative. If full order setup is heavy, the guard is already covered by the Task 9 unit test — note that in the commit message and keep the e2e focused on wallet endpoints.

- [ ] **Step 3: Run the e2e**

Run: `cd backend && npx jest --config test/jest-e2e.json test/e2e/wallet.e2e-spec.ts --runInBand`
Expected: PASS (all cases). (Requires the test MySQL running — see the project's test-DB setup.)

- [ ] **Step 4: Commit**

```bash
git add backend/test/helpers/auth.helper.ts backend/test/e2e/wallet.e2e-spec.ts
git commit -m "test(wallet): e2e lifecycle, idempotency, authz, debt + manual entries"
```

---

## Task 12: Frontend-client — API methods + i18n + Wallet page

**Files:**
- Modify: `frontend-client/lib/api/client.ts`
- Modify: `frontend-client/lib/i18n/translations.ts`
- Create: `frontend-client/app/wallet/page.tsx`
- Create: `frontend-client/components/wallet/WalletTopUpCard.tsx`

- [ ] **Step 1: Add API methods**

In `frontend-client/lib/api/client.ts`, add these methods to the api client class (mirror the existing `async getX()` style):

```typescript
  async getWallet() {
    return (await this.client.get("/wallet")).data;
  }
  async getWalletTransactions(page = 1) {
    return (await this.client.get(`/wallet/transactions?page=${page}`)).data;
  }
  async getWalletTopups() {
    return (await this.client.get("/wallet/topups")).data;
  }
  async createWalletTopup(data: { amount: number; method: "BANK_TRANSFER" | "INSTAPAY" }) {
    return (await this.client.post("/wallet/topups", data)).data;
  }
  async submitWalletTopupReceipt(id: string, proofImageUrl: string) {
    return (await this.client.post(`/wallet/topups/${id}/receipt`, { proofImageUrl })).data;
  }
  async cancelWalletTopup(id: string) {
    return (await this.client.post(`/wallet/topups/${id}/cancel`, {})).data;
  }
```

- [ ] **Step 2: Add i18n keys**

In `frontend-client/lib/i18n/translations.ts`, add a `wallet` block under both `ar` and `en` (place it alongside the other top-level feature keys):

```typescript
// inside ar:
    wallet: {
      title: "محفظتي",
      balance: "الرصيد الحالي",
      inDebt: "عليك مديونية — برجاء تسويتها لإتمام الطلبات",
      history: "سجل الحركات",
      topUp: "شحن المحفظة",
      amount: "المبلغ",
      method: "طريقة التحويل",
      bankTransfer: "تحويل بنكي",
      instapay: "إنستاباي",
      companyAccount: "حوّل إلى الحساب التالي",
      referenceNote: "اكتب هذا الكود في خانة ملاحظات التحويل",
      uploadReceipt: "رفع إيصال التحويل",
      uploading: "جاري الرفع…",
      submit: "إرسال للمراجعة",
      submitting: "جاري الإرسال…",
      pending: "في انتظار التأكيد من الإدارة",
      uploadError: "تعذّر رفع الإيصال",
      submitError: "تعذّر إرسال الطلب",
      empty: "لا توجد حركات بعد",
      reasons: {
        CASHBACK: "كاش باك",
        COMPENSATION: "تعويض",
        REFUND: "استرداد",
        TOPUP: "شحن",
        PENALTY_FAILED_DELIVERY: "غرامة فشل توصيل",
        DEPOSIT_FORFEIT: "مصادرة عربون",
        ADJUSTMENT: "تسوية",
      },
    },
// inside en (mirror with English strings):
    wallet: {
      title: "My Wallet",
      balance: "Current balance",
      inDebt: "You have an outstanding balance — settle it to place new orders",
      history: "Transaction history",
      topUp: "Top up",
      amount: "Amount",
      method: "Transfer method",
      bankTransfer: "Bank transfer",
      instapay: "InstaPay",
      companyAccount: "Transfer to the following account",
      referenceNote: "Put this code in the transfer note",
      uploadReceipt: "Upload transfer receipt",
      uploading: "Uploading…",
      submit: "Submit for review",
      submitting: "Submitting…",
      pending: "Awaiting confirmation",
      uploadError: "Could not upload the receipt",
      submitError: "Could not submit the request",
      empty: "No transactions yet",
      reasons: {
        CASHBACK: "Cashback",
        COMPENSATION: "Compensation",
        REFUND: "Refund",
        TOPUP: "Top-up",
        PENALTY_FAILED_DELIVERY: "Failed-delivery penalty",
        DEPOSIT_FORFEIT: "Deposit forfeit",
        ADJUSTMENT: "Adjustment",
      },
    },
```

- [ ] **Step 3: Create the top-up card**

`frontend-client/components/wallet/WalletTopUpCard.tsx`:

```typescript
"use client";
import { useRef, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function WalletTopUpCard({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"BANK_TRANSFER" | "INSTAPAY">("BANK_TRANSFER");
  const [topup, setTopup] = useState<any>(null);
  const [companyAccount, setCompanyAccount] = useState<any>(null);
  const [receiptUrl, setReceiptUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setError(null);
    const value = parseFloat(amount);
    if (!value || value <= 0) return;
    setSubmitting(true);
    try {
      const res = await apiClient.createWalletTopup({ amount: value, method });
      setTopup(res.topup);
      setCompanyAccount(res.companyAccount);
    } catch {
      setError(t.wallet.submitError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const res = await apiClient.uploadImage(file);
      setReceiptUrl(res?.url ?? "");
    } catch {
      setError(t.wallet.uploadError);
    } finally {
      setUploading(false);
    }
  };

  const submitReceipt = async () => {
    if (!topup || !receiptUrl) return;
    setSubmitting(true);
    try {
      await apiClient.submitWalletTopupReceipt(topup.id, receiptUrl);
      onDone();
    } catch {
      setError(t.wallet.submitError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        {!topup ? (
          <>
            <Input type="number" placeholder={t.wallet.amount} value={amount} onChange={(e) => setAmount(e.target.value)} />
            <div className="flex gap-2">
              <Button variant={method === "BANK_TRANSFER" ? "default" : "outline"} onClick={() => setMethod("BANK_TRANSFER")}>{t.wallet.bankTransfer}</Button>
              <Button variant={method === "INSTAPAY" ? "default" : "outline"} onClick={() => setMethod("INSTAPAY")}>{t.wallet.instapay}</Button>
            </div>
            <Button className="w-full" disabled={submitting} onClick={start}>{t.wallet.topUp}</Button>
          </>
        ) : (
          <>
            <div className="rounded-md bg-muted p-3 text-sm">
              <p className="font-semibold">{t.wallet.companyAccount}</p>
              <pre className="whitespace-pre-wrap text-xs">{JSON.stringify(companyAccount, null, 2)}</pre>
              <p className="mt-2">{t.wallet.referenceNote}: <span className="font-mono">{topup.referenceCode}</span></p>
            </div>
            <input ref={fileInputRef} type="file" accept="image/*,.pdf" onChange={handleFile} hidden />
            <Button variant="outline" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
              {uploading ? t.wallet.uploading : t.wallet.uploadReceipt}
            </Button>
            <Button className="w-full" disabled={!receiptUrl || submitting} onClick={submitReceipt}>
              {submitting ? t.wallet.submitting : t.wallet.submit}
            </Button>
          </>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: Create the wallet page**

`frontend-client/app/wallet/page.tsx`:

```typescript
"use client";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { WalletTopUpCard } from "@/components/wallet/WalletTopUpCard";

export default function WalletPage() {
  const { t } = useI18n();
  const { ready } = useRequireAuth();
  const [summary, setSummary] = useState<any>(null);
  const [txns, setTxns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [s, tx] = await Promise.all([apiClient.getWallet(), apiClient.getWalletTransactions(1)]);
      setSummary(s);
      setTxns(tx.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ready) load();
  }, [ready]);

  if (loading) return <PageContainer><p>…</p></PageContainer>;

  return (
    <PageContainer>
      <PageHeader title={t.wallet.title} />
      <Card>
        <CardContent className="p-6">
          <p className="text-sm text-muted-foreground">{t.wallet.balance}</p>
          <p className={`text-3xl font-bold ${summary?.isInDebt ? "text-destructive" : "text-primary"}`}>
            {summary?.balance?.toLocaleString()} {summary?.currency}
          </p>
          {summary?.isInDebt && <p className="mt-2 text-sm text-destructive">{t.wallet.inDebt}</p>}
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="mb-3 font-semibold">{t.wallet.topUp}</h2>
          <WalletTopUpCard onDone={load} />
        </div>
        <div>
          <h2 className="mb-3 font-semibold">{t.wallet.history}</h2>
          {txns.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.wallet.empty}</p>
          ) : (
            <div className="space-y-2">
              {txns.map((tx) => (
                <Card key={tx.id}>
                  <CardContent className="flex items-center justify-between p-3 text-sm">
                    <span>{(t.wallet.reasons as any)[tx.reason] ?? tx.reason}</span>
                    <span className={tx.type === "CREDIT" ? "text-green-600" : "text-destructive"}>
                      {tx.type === "CREDIT" ? "+" : "-"}{tx.amount?.toLocaleString()}
                    </span>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
```

> If `PageContainer`/`PageHeader`/`use-require-auth` import paths differ in this app, match what the existing `app/orders/page.tsx` imports.

- [ ] **Step 5: Type-check the client app**

Run: `cd frontend-client && npx tsc --noEmit 2>&1 | grep -E "wallet|Wallet" || echo OK`
Expected: `OK`.

- [ ] **Step 6: Commit**

```bash
git add frontend-client/lib/api/client.ts frontend-client/lib/i18n/translations.ts frontend-client/app/wallet frontend-client/components/wallet
git commit -m "feat(wallet): customer wallet page — balance, history, manual top-up"
```

---

## Task 13: Frontend-admin — API methods + top-up queue + customer wallet detail

**Files:**
- Modify: `frontend-admin/lib/api/client.ts`
- Create: `frontend-admin/app/dashboard/wallet/page.tsx`
- Create: `frontend-admin/app/dashboard/wallet/[userId]/page.tsx`

- [ ] **Step 1: Add admin API methods**

In `frontend-admin/lib/api/client.ts` add:

```typescript
  async getWalletTopups(status?: string) {
    const q = status && status !== "all" ? `?status=${status}` : "";
    return (await this.client.get(`/admin/wallet/topups${q}`)).data;
  }
  async confirmWalletTopup(id: string) {
    return (await this.client.post(`/admin/wallet/topups/${id}/confirm`, {})).data;
  }
  async rejectWalletTopup(id: string, reason: string) {
    return (await this.client.post(`/admin/wallet/topups/${id}/reject`, { reason })).data;
  }
  async getCustomerWallet(userId: string) {
    return (await this.client.get(`/admin/wallet/${userId}`)).data;
  }
  async creditWallet(userId: string, data: { amount: number; reason: string; note: string; reference?: string }) {
    return (await this.client.post(`/admin/wallet/${userId}/credit`, data)).data;
  }
  async debitWallet(userId: string, data: { amount: number; reason: string; note: string; reference?: string }) {
    return (await this.client.post(`/admin/wallet/${userId}/debit`, data)).data;
  }
```

- [ ] **Step 2: Create the top-up review queue page**

`frontend-admin/app/dashboard/wallet/page.tsx`:

```typescript
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "react-hot-toast";

const statusLabels: Record<string, string> = {
  PENDING: "بانتظار التحويل",
  RECEIPT_SUBMITTED: "بانتظار التأكيد",
  CONFIRMED: "مؤكَّد",
  REJECTED: "مرفوض",
  CANCELLED: "ملغي",
};

export default function WalletTopupQueuePage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("RECEIPT_SUBMITTED");

  const fetchItems = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getWalletTopups(statusFilter);
      setItems(Array.isArray(data) ? data : data.data || []);
    } catch {
      toast.error("فشل تحميل الطلبات");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [statusFilter]);

  const confirm = async (id: string) => {
    try {
      await apiClient.confirmWalletTopup(id);
      toast.success("تم تأكيد الشحن");
      fetchItems();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "فشل التأكيد");
    }
  };

  const reject = async (id: string) => {
    const reason = window.prompt("سبب الرفض؟") || "";
    if (!reason.trim()) return;
    try {
      await apiClient.rejectWalletTopup(id, reason.trim());
      toast.success("تم الرفض");
      fetchItems();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "فشل الرفض");
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">شحن المحافظ</h1>
      <div className="flex gap-2">
        {["RECEIPT_SUBMITTED", "PENDING", "CONFIRMED", "REJECTED", "all"].map((s) => (
          <Button key={s} size="sm" variant={statusFilter === s ? "default" : "outline"} onClick={() => setStatusFilter(s)}>
            {statusLabels[s] ?? "الكل"}
          </Button>
        ))}
      </div>

      {loading ? (
        <p>جاري التحميل…</p>
      ) : items.length === 0 ? (
        <p className="text-muted-foreground">لا توجد طلبات</p>
      ) : (
        <div className="space-y-4">
          {items.map((tp) => (
            <Card key={tp.id}>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="font-semibold">
                    {tp.amount?.toLocaleString()} ج.م · {tp.method}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    كود: <span className="font-mono">{tp.referenceCode}</span> ·{" "}
                    <Link className="underline" href={`/dashboard/wallet/${tp.wallet?.user?.id}`}>
                      {tp.wallet?.user?.name ?? tp.wallet?.user?.email}
                    </Link>
                  </p>
                  {tp.proofImageUrl && (
                    <a className="text-sm text-blue-600 underline" href={tp.proofImageUrl} target="_blank" rel="noreferrer">
                      عرض الإيصال
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{statusLabels[tp.status]}</Badge>
                  {(tp.status === "RECEIPT_SUBMITTED" || tp.status === "PENDING") && (
                    <>
                      <Button size="sm" onClick={() => confirm(tp.id)}>تأكيد</Button>
                      <Button size="sm" variant="destructive" onClick={() => reject(tp.id)}>رفض</Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Create the customer wallet detail page**

`frontend-admin/app/dashboard/wallet/[userId]/page.tsx`:

```typescript
"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "react-hot-toast";

const CREDIT_REASONS = ["CASHBACK", "COMPENSATION", "REFUND", "ADJUSTMENT"];
const DEBIT_REASONS = ["PENALTY_FAILED_DELIVERY", "DEPOSIT_FORFEIT", "ADJUSTMENT"];

export default function AdminCustomerWalletPage() {
  const params = useParams();
  const userId = params.userId as string;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ type: "CREDIT", amount: "", reason: "COMPENSATION", note: "" });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      setData(await apiClient.getCustomerWallet(userId));
    } catch {
      toast.error("فشل تحميل المحفظة");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userId) load();
  }, [userId]);

  const submit = async () => {
    const amount = parseFloat(form.amount);
    if (!amount || amount <= 0 || !form.note.trim()) {
      toast.error("أدخل مبلغًا صحيحًا وسببًا");
      return;
    }
    setSaving(true);
    try {
      const payload = { amount, reason: form.reason, note: form.note.trim() };
      if (form.type === "CREDIT") await apiClient.creditWallet(userId, payload);
      else await apiClient.debitWallet(userId, payload);
      toast.success("تم تسجيل القيد");
      setForm({ ...form, amount: "", note: "" });
      load();
    } catch (e: any) {
      toast.error(e.response?.data?.message || "فشل");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p>جاري التحميل…</p>;
  if (!data) return null;

  const reasons = form.type === "CREDIT" ? CREDIT_REASONS : DEBIT_REASONS;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">محفظة العميل</h1>

      <Card>
        <CardHeader><CardTitle>الرصيد</CardTitle></CardHeader>
        <CardContent>
          <p className={`text-3xl font-bold ${data.summary.isInDebt ? "text-red-600" : "text-green-600"}`}>
            {data.summary.balance?.toLocaleString()} {data.summary.currency}
          </p>
          {!data.reconcile.consistent && <p className="text-sm text-red-600">⚠ عدم تطابق الرصيد المخزّن مع مجموع القيود</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>قيد يدوي</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Button variant={form.type === "CREDIT" ? "default" : "outline"} onClick={() => setForm({ ...form, type: "CREDIT", reason: "COMPENSATION" })}>إضافة رصيد</Button>
            <Button variant={form.type === "DEBIT" ? "default" : "outline"} onClick={() => setForm({ ...form, type: "DEBIT", reason: "DEPOSIT_FORFEIT" })}>خصم / غرامة</Button>
          </div>
          <div>
            <Label>المبلغ</Label>
            <Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </div>
          <div>
            <Label>السبب</Label>
            <select className="w-full rounded-md border p-2" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}>
              {reasons.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <Label>ملاحظة (إلزامية)</Label>
            <Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          <Button disabled={saving} onClick={submit}>{saving ? "جاري الحفظ…" : "تسجيل القيد"}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>سجل الحركات</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {data.transactions.map((tx: any) => (
            <div key={tx.id} className="flex items-center justify-between border-b py-2 text-sm">
              <span>{tx.reason} · {tx.description ?? ""}</span>
              <span className={tx.type === "CREDIT" ? "text-green-600" : "text-red-600"}>
                {tx.type === "CREDIT" ? "+" : "-"}{tx.amount?.toLocaleString()} → {tx.balanceAfter?.toLocaleString()}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **Step 4: Type-check the admin app**

Run: `cd frontend-admin && npx tsc --noEmit 2>&1 | grep -E "wallet|Wallet" || echo OK`
Expected: `OK`.

- [ ] **Step 5: Commit**

```bash
git add frontend-admin/lib/api/client.ts frontend-admin/app/dashboard/wallet
git commit -m "feat(wallet): admin top-up queue + customer wallet ledger & manual entries"
```

---

## Task 14: Docs follow-up (non-blocking)

**Files:**
- Modify: `BUSINESS_OVERVIEW.html`

- [ ] **Step 1:** Add a short "محفظة العملاء (Customer Wallet)" subsystem section to `BUSINESS_OVERVIEW.html` describing: ledger model, cashback/compensation credits, penalties/forfeit debits, manual bank-transfer top-up + finance confirmation, negative-balance order block, and that Paymob/withdrawal/deposit-checkout are Phase 2. Match the existing Arabic RTL section style.

- [ ] **Step 2: Commit**

```bash
git add BUSINESS_OVERVIEW.html
git commit -m "docs: add Customer Wallet subsystem to business overview"
```

---

## Self-Review (completed during authoring)

**Spec coverage:**
- Ledger model (CustomerWallet/WalletTransaction/WalletTopup) → Task 1. ✓
- Atomic, row-locked balance mutation + idempotent top-up → Tasks 3, 7. ✓
- Credits (cashback/compensation/refund/top-up) → Tasks 4, 6/7. ✓
- Debits (failed-delivery penalty, manual deposit forfeit) → Tasks 5, 10 (auto) + Task 4/13 (manual). ✓
- Negative balance blocks new orders → Task 9. ✓
- FINANCE role + finance tooling → Tasks 1, 8, 13. ✓
- Manual bank-transfer/InstaPay top-up + manual confirmation → Tasks 6, 7, 12, 13. ✓
- Customer UI + finance UI → Tasks 12, 13. ✓
- Tests (unit + e2e + authz) → Tasks 2-11. ✓
- Phase-2 deferrals (Paymob, deposit-checkout, withdrawal) → not implemented, documented in spec + Task 14. ✓

**Type consistency:** `applyEntry`/`applyEntryTx`, `manualCredit`/`manualDebit`, `createTopup`/`submitReceipt`/`confirmTopup`/`rejectTopup`/`listQueue`/`listMyTopups`, reason/type maps, and DTO field names are consistent across backend tasks and the two frontends' API method names.

**Placeholders:** none — every step carries concrete code or an exact command.

**Known adaptation points (verify against real code, don't guess):** the exact `OrdersService` constructor signature (Task 9), the exact location of the `customerFault` branch and `subOrder.order.userId` accessor in `reportDeliveryFailure` (Task 10), and the client app's layout/auth import paths (Task 12) must be matched to the actual files when implementing.
