# Offline Payment via Transfer Receipts — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Delete every online-payment path from the platform and replace it with bank transfer, where the customer attaches a photo of the transfer receipt and an admin approves it before the order is released to a supplier.

**Architecture:** `Order.depositStatus` already means "has the platform got the money it needs before releasing fulfillment," and `depositPercent` says how much. Bank transfer is therefore modeled as a deposit of 100%, so the existing `settleDeposit` / `findPendingDeposit` / `releasePaidOrder` machinery carries the new flow with one new endpoint and one new enum branch. The Paymob module, its webhook, and the `CARD` / `MOBILE_WALLET` enum values are deleted outright.

**Tech Stack:** NestJS 10 + Prisma + MySQL (backend), Next.js App Router + Tailwind + shadcn/ui (frontend-client, frontend-admin, frontend-trader), Jest unit tests, Jest e2e against a real MySQL on port 3307, Playwright.

**Spec:** [docs/superpowers/specs/2026-08-13-offline-payment-receipts-design.md](../specs/2026-08-13-offline-payment-receipts-design.md)

## Global Constraints

- **No payment gateway, no online payment, anywhere.** Do not add a replacement provider, a "pay now" button, or a card form. The only payment methods that may exist after this plan are `CASH_ON_DELIVERY` and `BANK_TRANSFER`.
- **Only an admin approves a receipt.** Traders and customers must never reach a confirm/reject/waive path. Every new admin action checks `user.role !== "ADMIN"` and throws `ForbiddenException`, matching [orders.controller.ts:62](../../../backend/src/orders/orders.controller.ts#L62).
- **Arabic-first copy.** Customer-facing notification text and UI strings are Arabic, with English provided through the existing `locale === "ar" ? ... : ...` pattern in frontend-client. Never romanise Arabic.
- **Bank details come from the existing `platform_bank_details` setting** (`POLICY_KEYS.PLATFORM_BANK_DETAILS` in [backend/src/common/platform-settings.util.ts](../../../backend/src/common/platform-settings.util.ts)). Do not introduce a new setting key.
- **Money rounding:** deposit amounts are quoted in whole pounds — `.toDecimalPlaces(0)`, matching `resolveDepositRequirement`.
- **Migrations:** this repo generates migrations with `npx prisma migrate dev`; when the shadow database is unavailable use `prisma migrate diff` + `prisma db execute` + `prisma migrate resolve --applied`, as recorded in prior work on this repo.
- **Commit after every task.**

---

### Task 1: Delete the Paymob backend module

Removes the card gateway from the API surface. Nothing else in this plan can touch the `PaymentMethod` enum until the code referencing `CARD` is gone.

**Files:**
- Delete: `backend/src/payments/paymob.controller.ts`
- Delete: `backend/src/payments/paymob.service.ts`
- Delete: `backend/src/payments/dto/create-paymob-payment.dto.ts`
- Delete: `backend/src/payments/paymob.webhook.security.spec.ts`
- Delete: `e2e/tests/paymob-webhook-security.spec.ts`
- Modify: `backend/src/payments/payments.module.ts`
- Modify: `backend/.env.example`, `backend/.env.test`, `.env.example`, `.env.production.example`

**Interfaces:**
- Consumes: nothing.
- Produces: `PaymentsModule` exporting only `InvoiceService` and `FinancialService`. `OrdersService.releasePaidOrder(orderId: string): Promise<{ message: string }>` survives untouched and becomes callable only from `settleDeposit` (Task 6).

- [ ] **Step 1: Delete the five Paymob files**

Run from the repository root of the workspace you are working in — never an absolute path to another checkout:

```bash
rm backend/src/payments/paymob.controller.ts \
   backend/src/payments/paymob.service.ts \
   backend/src/payments/dto/create-paymob-payment.dto.ts \
   backend/src/payments/paymob.webhook.security.spec.ts \
   e2e/tests/paymob-webhook-security.spec.ts
```

- [ ] **Step 2: Unwire the module**

Replace the whole of `backend/src/payments/payments.module.ts` with:

```typescript
import { Module, forwardRef } from "@nestjs/common";
import { InvoiceController } from "./invoice.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { InvoiceService } from "./invoice.service";
import { FinancialService } from "./financial.service";
import { ConfigModule } from "@nestjs/config";
import { RolesGuard } from "../common/guards/roles.guard";
import { SettingsModule } from "../settings/settings.module";
import { OrdersModule } from "../orders/orders.module";

@Module({
  imports: [PrismaModule, ConfigModule, SettingsModule, forwardRef(() => OrdersModule)],
  providers: [InvoiceService, FinancialService, RolesGuard],
  controllers: [InvoiceController],
  exports: [InvoiceService, FinancialService],
})
export class PaymentsModule {}
```

- [ ] **Step 3: Strip the PAYMOB_* keys from all four env files**

Delete these four lines wherever they appear in `backend/.env.example`, `backend/.env.test`, `.env.example`, and `.env.production.example` (values differ per file; the keys are the same):

```
PAYMOB_API_KEY
PAYMOB_INTEGRATION_ID
PAYMOB_IFRAME_ID
PAYMOB_HMAC_SECRET
```

- [ ] **Step 4: Confirm no Paymob reference survives in the backend**

Run: `grep -rni "paymob" backend/src backend/prisma e2e .env.example .env.production.example`
Expected: no output. If `backend/dist/` still matches, that is stale build output — ignore it, it is regenerated.

- [ ] **Step 5: Build the backend**

Run: `cd backend && npx tsc --noEmit`
Expected: exits 0. Any error naming `PaymobService` means a reference was missed.

- [ ] **Step 6: Run the payments and orders unit suites**

Run: `cd backend && npx jest src/payments src/orders --runInBand`
Expected: PASS. The deleted `paymob.webhook.security.spec.ts` is simply gone from the run.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(payments): delete the Paymob card gateway"
```

---

### Task 2: Delete the Paymob frontend

**Files:**
- Delete: `frontend-client/app/payment/page.tsx`
- Modify: `frontend-client/lib/api/client.ts:455-470`

**Interfaces:**
- Consumes: Task 1's removed `/payments/paymob` route.
- Produces: an `apiClient` with no `createPaymobPayment`. The `CARD` branch in `frontend-client/app/checkout/page.tsx` is left temporarily broken and is fixed in Task 9.

- [ ] **Step 1: Delete the payment page**

```bash
rm -r frontend-client/app/payment
```

- [ ] **Step 2: Remove the API method**

In `frontend-client/lib/api/client.ts`, delete the entire `createPaymobPayment` method (it begins at line 455 with `async createPaymobPayment(data: {` and ends at the closing brace after `const response = await this.client.post("/payments/paymob", data);` and its `return`).

- [ ] **Step 3: Verify no reference survives**

Run: `grep -rni "paymob" frontend-client frontend-admin frontend-trader --include="*.ts" --include="*.tsx" | grep -v node_modules`
Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat(client): remove the Paymob payment page and API method"
```

---

### Task 3: Schema — receipt columns and retired enum values

**Files:**
- Modify: `backend/prisma/schema.prisma` (the `PaymentMethod` enum at line 48, the `Order` model around line 622)
- Create: `backend/prisma/migrations/<timestamp>_offline_payment_receipts/migration.sql`

**Interfaces:**
- Produces: `Order.paymentReceiptUrl`, `Order.paymentReceiptRef`, `Order.paymentReceiptAt`, `Order.paymentReceiptRejectedReason` — all nullable. `PaymentMethod` reduced to `CASH_ON_DELIVERY | BANK_TRANSFER | MANUAL`.

- [ ] **Step 1: Shrink the PaymentMethod enum**

In `backend/prisma/schema.prisma`, replace the enum at line 48:

```prisma
enum PaymentMethod {
  CASH_ON_DELIVERY
  BANK_TRANSFER
  MANUAL // Manual payment (for payouts)
}
```

`CARD` and `MOBILE_WALLET` are gone. `MANUAL` stays — it is used for payouts, not customer payment.

- [ ] **Step 2: Add the receipt columns to Order**

In the `Order` model, immediately after the `depositConfirmedBy String?` line, add:

```prisma
  // Bank-transfer proof: the customer attaches a photo of the transfer and an
  // admin verifies it before fulfillment is released. Mirrors CabinOrder's
  // deposit receipt fields.
  paymentReceiptUrl            String?
  paymentReceiptRef            String? // bank / InstaPay transfer reference
  paymentReceiptAt             DateTime?
  paymentReceiptRejectedReason String? @db.Text
```

- [ ] **Step 3: Generate the migration**

Run: `cd backend && npx prisma migrate dev --name offline_payment_receipts --create-only`
Expected: a new folder under `backend/prisma/migrations/`. If the shadow database is unavailable, fall back to:

```bash
cd backend
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma \
  --to-schema-datamodel prisma/schema.prisma --script > /tmp/migration.sql
```

- [ ] **Step 4: Prepend the data backfill to the migration SQL**

Prisma will emit the `ALTER TABLE ... MODIFY ... ENUM(...)` for the enum. MySQL rejects that while rows still hold `CARD` or `MOBILE_WALLET`, so the backfill must run **first**. Open the generated `migration.sql` and put these three statements at the very top of the file, above everything Prisma generated:

```sql
-- Retire the card/wallet payment methods: any historical order that used the
-- gateway is relabelled as a bank transfer before the enum values are dropped.
UPDATE `orders` SET `paymentMethod` = 'BANK_TRANSFER' WHERE `paymentMethod` IN ('CARD', 'MOBILE_WALLET');
UPDATE `project_orders` SET `paymentMethod` = 'BANK_TRANSFER' WHERE `paymentMethod` IN ('CARD', 'MOBILE_WALLET');
UPDATE `cabin_orders` SET `paymentMethod` = 'BANK_TRANSFER' WHERE `paymentMethod` IN ('CARD', 'MOBILE_WALLET');
```

Leave `payment_transactions.paymentMethod` alone — it is a free-text `String?` holding historical audit data, not the enum, and no code branches on its value.

- [ ] **Step 5: Apply the migration**

Run: `cd backend && npx prisma migrate dev`
Expected: "Your database is now in sync with your schema."
If `migrate dev` cannot connect to a shadow database, apply manually:

```bash
cd backend
npx prisma db execute --file prisma/migrations/<timestamp>_offline_payment_receipts/migration.sql --schema prisma/schema.prisma
npx prisma migrate resolve --applied <timestamp>_offline_payment_receipts
npx prisma generate
```

- [ ] **Step 6: Verify the client regenerated with the new fields**

Run: `cd backend && grep -c "paymentReceiptUrl" node_modules/.prisma/client/index.d.ts`
Expected: a number greater than 0.

- [ ] **Step 7: Commit**

```bash
git add backend/prisma
git commit -m "feat(orders): add payment receipt fields, retire CARD and MOBILE_WALLET"
```

---

### Task 4: Order creation honours bank transfer

Replaces the `isCardPayment` branch. A bank-transfer customer chooses to send the full total or just the deposit; either way the order waits in `PENDING` until an admin confirms the receipt.

**Files:**
- Modify: `backend/src/orders/dto/create-order.dto.ts:36-39`
- Modify: `backend/src/orders/orders.service.ts:267-289` and `:455-457`
- Test: `backend/src/orders/orders.service.spec.ts`

**Interfaces:**
- Consumes: `Order.paymentReceipt*` columns and the shrunken `PaymentMethod` enum from Task 3. `OrdersService.resolveDepositRequirement(userId: string, total: DecimalLike): Promise<{ depositStatus: DepositStatus; depositPercent: number; depositAmount: number }>` (existing, private, unchanged).
- Produces: `CreateOrderDto.bankTransferAmount?: "FULL" | "DEPOSIT"`. The create-order response gains `companyAccount` alongside its existing `deposit` field.

- [ ] **Step 1: Write the failing tests**

Add to `backend/src/orders/orders.service.spec.ts`, inside the existing top-level `describe("OrdersService")`:

```typescript
describe("bank transfer at checkout", () => {
  it("holds a FULL bank transfer as a 100% deposit", async () => {
    const result = await service.resolvePaymentHold(
      "user-1",
      toDecimal(10000),
      "BANK_TRANSFER",
      "FULL"
    );
    expect(result).toEqual({
      depositStatus: DepositStatus.PENDING,
      depositPercent: 1,
      depositAmount: 10000,
    });
  });

  it("falls back to the tiered deposit for a DEPOSIT bank transfer", async () => {
    // cod_cap_base 5000, order_deposit_percent 0.25 → 10000 is over the cap
    const result = await service.resolvePaymentHold(
      "user-1",
      toDecimal(10000),
      "BANK_TRANSFER",
      "DEPOSIT"
    );
    expect(result.depositPercent).toBe(0.25);
    expect(result.depositAmount).toBe(2500);
  });

  it("leaves a small COD order with no hold", async () => {
    const result = await service.resolvePaymentHold(
      "user-1",
      toDecimal(1000),
      "CASH_ON_DELIVERY",
      undefined
    );
    expect(result.depositStatus).toBe(DepositStatus.NOT_REQUIRED);
  });
});
```

The spec file already mocks `PrismaService` and the settings helpers; follow the arrangement used by the existing deposit tests in that file for `cod_cap_base` and `order_deposit_percent`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts -t "bank transfer at checkout"`
Expected: FAIL — `service.resolvePaymentHold is not a function`.

- [ ] **Step 3: Add the DTO field**

In `backend/src/orders/dto/create-order.dto.ts`, fix the stale enum message and add the new field after `paymentMethod`:

```typescript
  @ApiProperty({ example: "CASH_ON_DELIVERY", required: false, enum: PaymentMethodEnum })
  @IsOptional()
  @IsEnum(PaymentMethodEnum, {
    message: "paymentMethod must be CASH_ON_DELIVERY or BANK_TRANSFER",
  })
  paymentMethod?: string;

  // Bank transfer only: whether the customer is sending the whole total up front
  // or just the deposit, with the balance collected on delivery.
  @ApiProperty({ example: "FULL", required: false, enum: ["FULL", "DEPOSIT"] })
  @IsOptional()
  @IsIn(["FULL", "DEPOSIT"])
  bankTransferAmount?: "FULL" | "DEPOSIT";
```

Add `IsIn` to the `class-validator` import at the top of the file. Check that `PaymentMethodEnum` in this file no longer lists `CARD`; if it does, remove it and `MOBILE_WALLET`.

- [ ] **Step 4: Write the minimal implementation**

In `backend/src/orders/orders.service.ts`, add this method directly above the existing `resolveDepositRequirement`:

```typescript
  /**
   * How much money the platform must hold before releasing fulfillment.
   *
   * A bank-transfer customer who chose to prepay the whole order is held as a
   * 100% deposit, so admin confirmation of their receipt both releases the
   * order and marks it paid. Everything else falls through to the tiered COD
   * cap, which may or may not require a partial deposit.
   */
  async resolvePaymentHold(
    userId: string,
    total: DecimalLike,
    paymentMethod: PaymentMethod,
    bankTransferAmount: "FULL" | "DEPOSIT" | undefined
  ): Promise<{ depositStatus: DepositStatus; depositPercent: number; depositAmount: number }> {
    if (
      paymentMethod === PaymentMethod.BANK_TRANSFER &&
      bankTransferAmount === "FULL"
    ) {
      return {
        depositStatus: DepositStatus.PENDING,
        depositPercent: 1,
        depositAmount: toDecimal(total).toDecimalPlaces(0).toNumber(),
      };
    }
    return this.resolveDepositRequirement(userId, total);
  }
```

Then replace lines 267-289 (from the `// Honour the requested payment method.` comment through `const initialPaymentStatus = ...`) with:

```typescript
    // Honour the requested payment method. There is no online payment: an order
    // is either collected in cash on delivery or paid by bank transfer, and a
    // transfer is verified by an admin from the receipt the customer uploads.
    const requestedMethod =
      (dto.paymentMethod as PaymentMethod) || PaymentMethod.CASH_ON_DELIVERY;
    const paymentMethod: PaymentMethod = requestedMethod;

    // Calculate admin margin (round to integer)
    const adminMargin = round2(total.minus(totalInternalSupplierPrice));

    // Fake-order protection: orders above the customer's tiered cap aren't
    // rejected — they're held pending money in hand so a supplier is never
    // committed to a large unpaid order from an unproven buyer. A customer who
    // opted to prepay the whole order by transfer is held the same way.
    const deposit = await this.resolvePaymentHold(
      userId,
      total,
      paymentMethod,
      dto.bankTransferAmount
    );
    const depositRequired = deposit.depositStatus === DepositStatus.PENDING;

    // A held order waits in PENDING until an admin confirms the money arrived;
    // otherwise it is CONFIRMED and fulfillment starts immediately.
    const initialOrderStatus = depositRequired ? "PENDING" : "CONFIRMED";
    const initialPaymentStatus = "PENDING"; // stays PENDING until paid in full
```

At line ~457 replace `const releaseFulfillment = !depositRequired && !isCardPayment;` with:

```typescript
    const releaseFulfillment = !depositRequired;
```

- [ ] **Step 5: Return the bank details with the created order**

Find the object the `create` method returns (it already carries `depositRequired` and `deposit` around line 525). Add `companyAccount` so the client can show transfer instructions immediately:

```typescript
      companyAccount: depositRequired
        ? await getJsonSetting(this.prisma, POLICY_KEYS.PLATFORM_BANK_DETAILS)
        : null,
```

Add `getJsonSetting` to the existing import from `../common/platform-settings.util` at the top of the file.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts`
Expected: PASS, including every pre-existing deposit test.

- [ ] **Step 7: Type-check**

Run: `cd backend && npx tsc --noEmit`
Expected: exits 0. An error on `PaymentMethod.CARD` anywhere means a reference to the retired enum value survived Task 1.

- [ ] **Step 8: Commit**

```bash
git add backend/src/orders
git commit -m "feat(orders): hold bank-transfer orders until an admin confirms the transfer"
```

---

### Task 5: Customer submits a payment receipt

**Files:**
- Create: `backend/src/orders/dto/submit-payment-receipt.dto.ts`
- Modify: `backend/src/orders/orders.service.ts` (new method beside `settleDeposit`)
- Modify: `backend/src/orders/orders.controller.ts` (new route above `@Get(":id")`)
- Test: `backend/src/orders/orders.service.spec.ts`

**Interfaces:**
- Consumes: the receipt columns from Task 3.
- Produces: `OrdersService.submitPaymentReceipt(userId: string, orderId: string, receiptUrl: string, reference?: string): Promise<Order>` and `POST /orders/:id/payment-receipt`.

- [ ] **Step 1: Write the failing tests**

Add to `backend/src/orders/orders.service.spec.ts`:

```typescript
describe("submitPaymentReceipt", () => {
  const orderId = "order-1";
  const userId = "user-1";
  const base = { id: orderId, userId, orderNumber: "ORD-1", depositStatus: "PENDING" };

  it("404s when the order belongs to another customer", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, userId: "someone-else" });
    await expect(
      service.submitPaymentReceipt(userId, orderId, "http://x/r.png", "TRX-9")
    ).rejects.toThrow(NotFoundException);
  });

  it("rejects a receipt once the deposit is already CONFIRMED", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositStatus: "CONFIRMED" });
    await expect(
      service.submitPaymentReceipt(userId, orderId, "http://x/r.png", "TRX-9")
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects a receipt when no money was ever required", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositStatus: "NOT_REQUIRED" });
    await expect(
      service.submitPaymentReceipt(userId, orderId, "http://x/r.png", "TRX-9")
    ).rejects.toThrow(BadRequestException);
  });

  it("moves PENDING to RECEIPT_SUBMITTED and records the receipt", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "RECEIPT_SUBMITTED" });

    await service.submitPaymentReceipt(userId, orderId, "http://x/r.png", "TRX-9");

    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: orderId },
        data: expect.objectContaining({
          depositStatus: "RECEIPT_SUBMITTED",
          paymentReceiptUrl: "http://x/r.png",
          paymentReceiptRef: "TRX-9",
          paymentReceiptRejectedReason: null,
        }),
      })
    );
  });

  it("allows re-uploading over an already-submitted receipt", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositStatus: "RECEIPT_SUBMITTED" });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "RECEIPT_SUBMITTED" });
    await expect(
      service.submitPaymentReceipt(userId, orderId, "http://x/r2.png", "TRX-10")
    ).resolves.toBeDefined();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts -t "submitPaymentReceipt"`
Expected: FAIL — `service.submitPaymentReceipt is not a function`.

- [ ] **Step 3: Write the DTO**

Create `backend/src/orders/dto/submit-payment-receipt.dto.ts`:

```typescript
import { ApiProperty } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class SubmitPaymentReceiptDto {
  @ApiProperty({ example: "https://api.montralift.com/uploads/receipt-1.png" })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  receiptUrl: string;

  @ApiProperty({ example: "TRX-88231", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;
}
```

- [ ] **Step 4: Write the service method**

Add to `backend/src/orders/orders.service.ts`, directly above `settleDeposit`:

```typescript
  /**
   * The customer attaches proof that they transferred the money to the platform
   * account. This does not release anything — an admin verifies the funds
   * arrived and settles the order. Re-uploading over a submitted-but-unverified
   * receipt is allowed so a customer can correct a bad photo without waiting
   * for a rejection.
   */
  async submitPaymentReceipt(
    userId: string,
    orderId: string,
    receiptUrl: string,
    reference?: string
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        userId: true,
        orderNumber: true,
        depositStatus: true,
      },
    });
    if (!order || order.userId !== userId) {
      throw new NotFoundException("Order not found");
    }
    if (
      order.depositStatus !== DepositStatus.PENDING &&
      order.depositStatus !== DepositStatus.RECEIPT_SUBMITTED
    ) {
      throw new BadRequestException(
        `Cannot submit a payment receipt while the order payment is ${order.depositStatus}`
      );
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        depositStatus: DepositStatus.RECEIPT_SUBMITTED,
        paymentReceiptUrl: receiptUrl,
        paymentReceiptRef: reference ?? null,
        paymentReceiptAt: new Date(),
        paymentReceiptRejectedReason: null,
      },
    });

    try {
      await this.notificationsService.create({
        userId: order.userId,
        type: "ORDER" as any,
        title: "تم استلام إيصال التحويل",
        message: `استلمنا إيصال تحويل طلبك رقم ${order.orderNumber}. جاري التحقق من وصول المبلغ لحساب المنصة.`,
        metadata: { orderId },
      });
    } catch (err) {
      this.logger.error(`Receipt-submitted notification failed for order ${orderId}:`, err);
    }

    this.logger.log(`Payment receipt submitted for order ${order.orderNumber}`);
    return updated;
  }
```

- [ ] **Step 5: Add the route**

In `backend/src/orders/orders.controller.ts`, import the DTO and add this route **above** the `@Get(":id")` handler so the literal path is not swallowed by the `:id` param:

```typescript
  @Post(":id/payment-receipt")
  @ApiOperation({ summary: "Attach proof of a bank transfer for an order" })
  submitPaymentReceipt(
    @Param("id") id: string,
    @Body() dto: SubmitPaymentReceiptDto,
    @CurrentUser() user: any
  ) {
    return this.ordersService.submitPaymentReceipt(
      user.id,
      id,
      dto.receiptUrl,
      dto.reference
    );
  }
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/src/orders
git commit -m "feat(orders): let a customer attach a bank transfer receipt"
```

---

### Task 6: Admin confirms, rejects, or waives a receipt

**Files:**
- Modify: `backend/src/orders/orders.service.ts` (`settleDeposit`, around line 634-704)
- Modify: `backend/src/orders/orders.controller.ts:68-83`
- Test: `backend/src/orders/orders.service.spec.ts`

**Interfaces:**
- Consumes: `submitPaymentReceipt` from Task 5; the existing `OrdersService.releasePaidOrder(orderId: string)`; the existing `SubOrdersService.createSubOrdersForOrder(orderId: string)`.
- Produces: `OrdersService.settleDeposit(orderId: string, adminId: string, action: "CONFIRM" | "WAIVE" | "REJECT", reason?: string)`.

- [ ] **Step 1: Write the failing tests**

Add to `backend/src/orders/orders.service.spec.ts`:

```typescript
describe("settleDeposit with receipts", () => {
  const orderId = "order-1";
  const adminId = "admin-1";
  const base = {
    id: orderId,
    orderNumber: "ORD-1",
    userId: "user-1",
    status: "PENDING",
    depositStatus: "RECEIPT_SUBMITTED",
    depositAmount: 2500,
    depositPercent: 0.25,
  };

  it("CONFIRM from RECEIPT_SUBMITTED releases fulfillment", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "CONFIRMED" });

    await service.settleDeposit(orderId, adminId, "CONFIRM");

    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ depositStatus: "CONFIRMED", status: "CONFIRMED" }),
      })
    );
    expect(subOrdersService.createSubOrdersForOrder).toHaveBeenCalledWith(orderId);
  });

  it("leaves paymentStatus PENDING when only a partial deposit was taken", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositPercent: 0.25 });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "CONFIRMED" });

    await service.settleDeposit(orderId, adminId, "CONFIRM");

    expect(prisma.order.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ paymentStatus: "PAID" }) })
    );
  });

  it("marks the order PAID when the transfer covered the whole total", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositPercent: 1 });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "CONFIRMED" });

    await service.settleDeposit(orderId, adminId, "CONFIRM");

    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ paymentStatus: "PAID" }),
      })
    );
  });

  it("REJECT returns the order to PENDING with a reason and releases nothing", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    prisma.order.update.mockResolvedValue({ ...base, depositStatus: "PENDING" });

    await service.settleDeposit(orderId, adminId, "REJECT", "الإيصال غير واضح");

    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          depositStatus: "PENDING",
          paymentReceiptUrl: null,
          paymentReceiptRejectedReason: "الإيصال غير واضح",
        }),
      })
    );
    expect(subOrdersService.createSubOrdersForOrder).not.toHaveBeenCalled();
  });

  it("REJECT requires a reason", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base });
    await expect(service.settleDeposit(orderId, adminId, "REJECT")).rejects.toThrow(
      BadRequestException
    );
  });

  it("REJECT is refused when no receipt is awaiting review", async () => {
    prisma.order.findUnique.mockResolvedValue({ ...base, depositStatus: "PENDING" });
    await expect(
      service.settleDeposit(orderId, adminId, "REJECT", "سبب")
    ).rejects.toThrow(BadRequestException);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts -t "settleDeposit with receipts"`
Expected: FAIL — the current guard throws "Order deposit is not pending (current: RECEIPT_SUBMITTED)".

- [ ] **Step 3: Rewrite settleDeposit**

Replace the whole `settleDeposit` method in `backend/src/orders/orders.service.ts` with:

```typescript
  /**
   * Admin settles a held order. CONFIRM = the money arrived in the platform
   * account; WAIVE = exceptionally released without payment; REJECT = the
   * receipt didn't check out, so the order drops back to awaiting payment and
   * the customer is told why.
   *
   * CONFIRM and WAIVE both release the fulfillment that was deferred at
   * checkout. A confirmed transfer that covered the whole total also settles
   * the order's payment status.
   */
  async settleDeposit(
    orderId: string,
    adminId: string,
    action: "CONFIRM" | "WAIVE" | "REJECT",
    reason?: string
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        userId: true,
        status: true,
        depositStatus: true,
        depositAmount: true,
        depositPercent: true,
      },
    });
    if (!order) {
      throw new NotFoundException("Order not found");
    }
    if (
      order.depositStatus !== DepositStatus.PENDING &&
      order.depositStatus !== DepositStatus.RECEIPT_SUBMITTED
    ) {
      throw new BadRequestException(
        `Order payment is not awaiting settlement (current: ${order.depositStatus}). Nothing to settle.`
      );
    }

    if (action === "REJECT") {
      if (!reason?.trim()) {
        throw new BadRequestException("A reason is required when rejecting a receipt");
      }
      if (order.depositStatus !== DepositStatus.RECEIPT_SUBMITTED) {
        throw new BadRequestException(
          `No receipt awaiting verification (status ${order.depositStatus})`
        );
      }

      const rejected = await this.prisma.order.update({
        where: { id: orderId },
        data: {
          depositStatus: DepositStatus.PENDING,
          paymentReceiptUrl: null,
          paymentReceiptRef: null,
          paymentReceiptAt: null,
          paymentReceiptRejectedReason: reason.trim(),
        },
      });

      try {
        await this.notificationsService.create({
          userId: order.userId,
          type: "ORDER" as any,
          title: "لم يتم تأكيد إيصال التحويل",
          message: `لم نتمكن من تأكيد إيصال تحويل طلبك رقم ${order.orderNumber}. السبب: ${reason.trim()}. برجاء إعادة رفع الإيصال.`,
          metadata: { orderId },
        });
      } catch (err) {
        this.logger.error(`Receipt-rejected notification failed for order ${orderId}:`, err);
      }

      this.logger.log(
        `Payment receipt rejected for order ${order.orderNumber} by ${adminId}: ${reason.trim()}`
      );
      return { message: "Receipt rejected", action, reason: reason.trim() };
    }

    // A transfer that covered the whole total settles the payment outright;
    // a partial deposit leaves the balance to collect on delivery.
    const paidInFull =
      action === "CONFIRM" && Number(order.depositPercent) >= 1;

    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        depositStatus:
          action === "WAIVE" ? DepositStatus.WAIVED : DepositStatus.CONFIRMED,
        depositConfirmedAt: new Date(),
        depositConfirmedBy: adminId,
        status: "CONFIRMED",
        ...(paidInFull ? { paymentStatus: "PAID" as const } : {}),
      },
    });

    // Release the held fulfillment. For a fully-paid order releasePaidOrder
    // does this and raises the customer invoice; otherwise create the sub-orders
    // directly. Both are idempotent.
    try {
      if (paidInFull) {
        await this.releasePaidOrder(orderId);
      } else {
        await this.subOrdersService.createSubOrdersForOrder(orderId);
      }
    } catch (err) {
      this.logger.error(
        `Failed to release fulfillment for order ${orderId} after deposit ${action}:`,
        err
      );
    }

    try {
      await this.notificationsService.create({
        userId: order.userId,
        type: "SYSTEM_ALERT" as any,
        title: "تم تأكيد طلبك",
        message:
          action === "WAIVE"
            ? `تم إعفاء العربون وتأكيد طلبك رقم ${order.orderNumber}. جارٍ تجهيزه.`
            : `تم استلام المبلغ وتأكيد طلبك رقم ${order.orderNumber}. جارٍ تجهيزه.`,
        metadata: { orderId },
      });
      await this.activityLogsService.logOrderStatusChanged(
        orderId,
        adminId,
        order.orderNumber,
        order.status,
        "CONFIRMED"
      );
    } catch (err) {
      this.logger.error(`Post-settle notification failed for order ${orderId}:`, err);
    }

    return { message: "Deposit settled", action, depositAmount: order.depositAmount };
  }
```

Note: when `paidInFull`, `releasePaidOrder` also sends its own "تم تأكيد الدفع" notification. That is acceptable duplication for now — both messages are true and the customer sees a single confirmation flow in the UI.

- [ ] **Step 4: Widen the controller action**

Replace the `settleDeposit` handler in `backend/src/orders/orders.controller.ts:68-83` with:

```typescript
  @Patch(":id/deposit")
  @ApiOperation({
    summary: "Confirm, reject, or waive a held order payment (admin only)",
  })
  async settleDeposit(
    @Param("id") id: string,
    @Body() body: { action: "CONFIRM" | "WAIVE" | "REJECT"; reason?: string },
    @CurrentUser() user: any
  ) {
    if (user.role !== "ADMIN") {
      throw new ForbiddenException("Only admins can settle order deposits");
    }
    const action =
      body?.action === "WAIVE" || body?.action === "REJECT"
        ? body.action
        : "CONFIRM";
    return this.ordersService.settleDeposit(id, user.id, action, body?.reason);
  }
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts`
Expected: PASS, including the pre-existing `CONFIRM`/`WAIVE` tests.

- [ ] **Step 6: Commit**

```bash
git add backend/src/orders
git commit -m "feat(orders): admin can confirm, reject, or waive a transfer receipt"
```

---

### Task 7: The admin queue surfaces submitted receipts

**Files:**
- Modify: `backend/src/orders/orders.service.ts` (`findPendingDeposit`, around line 769)
- Modify: `backend/src/orders/orders.service.ts` (`findOne`, so the customer sees their own receipt state)
- Test: `backend/src/orders/orders.service.spec.ts`

**Interfaces:**
- Produces: `findPendingDeposit()` returns orders in both `PENDING` and `RECEIPT_SUBMITTED`, each carrying `paymentReceiptUrl`, `paymentReceiptRef`, `paymentReceiptAt`, `depositAmount`, `depositPercent`, plus the existing `user` and `orderItems` includes, and a top-level `companyAccount`.

- [ ] **Step 1: Write the failing test**

```typescript
describe("findPendingDeposit", () => {
  it("includes receipts awaiting review, newest submission first", async () => {
    prisma.order.findMany.mockResolvedValue([]);
    await service.findPendingDeposit();
    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          depositStatus: { in: ["PENDING", "RECEIPT_SUBMITTED"] },
        },
      })
    );
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts -t "findPendingDeposit"`
Expected: FAIL — the current call passes `where: { depositStatus: "PENDING" }`.

- [ ] **Step 3: Implement**

Replace `findPendingDeposit` in `backend/src/orders/orders.service.ts` with:

```typescript
  /** Orders held awaiting money — either not yet paid, or a receipt to review. */
  async findPendingDeposit() {
    const orders = await this.prisma.order.findMany({
      where: {
        depositStatus: {
          in: [DepositStatus.PENDING, DepositStatus.RECEIPT_SUBMITTED],
        },
      },
      orderBy: [{ paymentReceiptAt: "desc" }, { createdAt: "desc" }],
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        orderItems: { select: { id: true, quantity: true } },
      },
    });
    const companyAccount = await getJsonSetting(
      this.prisma,
      POLICY_KEYS.PLATFORM_BANK_DETAILS
    );
    return { orders, companyAccount };
  }
```

The receipt columns come back automatically — `findMany` with `include` (not `select`) returns every scalar field on `Order`.

Note the return shape change from `Order[]` to `{ orders, companyAccount }`; Task 11 consumes the new shape.

- [ ] **Step 4: Give the customer their receipt state**

In `findOne`, after the order is loaded and the ownership check passes, attach the bank details when money is still owed so the order page can render transfer instructions:

```typescript
    const companyAccount =
      order.depositStatus === DepositStatus.PENDING ||
      order.depositStatus === DepositStatus.RECEIPT_SUBMITTED
        ? await getJsonSetting(this.prisma, POLICY_KEYS.PLATFORM_BANK_DETAILS)
        : null;
    return { ...order, companyAccount };
```

Match the existing return statement's shape — if `findOne` already spreads and returns a mapped object, add `companyAccount` to that object rather than wrapping it again.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `cd backend && npx jest src/orders --runInBand`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/src/orders
git commit -m "feat(orders): surface submitted receipts in the admin payment queue"
```

---

### Task 8: End-to-end coverage of the receipt flow

**Files:**
- Create: `backend/test/order-payment-receipts.e2e-spec.ts`

**Interfaces:**
- Consumes: everything from Tasks 3-7.

Read an existing e2e spec in `backend/test/` first and copy its bootstrap: these run against a real MySQL on port 3307, and the suite has established helpers for seeding a customer, a trader, an admin, and an item with stock. Do not invent a new harness.

- [ ] **Step 1: Write the failing e2e spec**

```typescript
describe("Order payment receipts (e2e)", () => {
  it("full bank transfer: place → upload → admin confirm → order confirmed and paid", async () => {
    const created = await request(app.getHttpServer())
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        items: [{ itemId, quantity: 1 }],
        paymentMethod: "BANK_TRANSFER",
        bankTransferAmount: "FULL",
        shippingAddress: { street: "1 Test St", city: "Cairo" },
      })
      .expect(201);

    const orderId = (created.body.order ?? created.body).id;
    expect(created.body.companyAccount).toBeDefined();

    await request(app.getHttpServer())
      .post(`/orders/${orderId}/payment-receipt`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ receiptUrl: "https://example.test/receipt.png", reference: "TRX-1" })
      .expect(201);

    const queue = await request(app.getHttpServer())
      .get("/orders/pending-deposit")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(queue.body.orders.map((o: any) => o.id)).toContain(orderId);

    await request(app.getHttpServer())
      .patch(`/orders/${orderId}/deposit`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ action: "CONFIRM" })
      .expect(200);

    const after = await request(app.getHttpServer())
      .get(`/orders/${orderId}`)
      .set("Authorization", `Bearer ${customerToken}`)
      .expect(200);
    expect(after.body.status).toBe("CONFIRMED");
    expect(after.body.paymentStatus).toBe("PAID");
    expect(after.body.depositStatus).toBe("CONFIRMED");
  });

  it("rejected receipt returns the order to PENDING and can be resubmitted", async () => {
    // …place a FULL bank-transfer order and submit a receipt as above…
    await request(app.getHttpServer())
      .patch(`/orders/${orderId}/deposit`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ action: "REJECT", reason: "الإيصال غير واضح" })
      .expect(200);

    const rejected = await request(app.getHttpServer())
      .get(`/orders/${orderId}`)
      .set("Authorization", `Bearer ${customerToken}`)
      .expect(200);
    expect(rejected.body.depositStatus).toBe("PENDING");
    expect(rejected.body.paymentReceiptRejectedReason).toBe("الإيصال غير واضح");
    expect(rejected.body.paymentReceiptUrl).toBeNull();

    await request(app.getHttpServer())
      .post(`/orders/${orderId}/payment-receipt`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ receiptUrl: "https://example.test/receipt-2.png" })
      .expect(201);
  });

  it("a customer cannot settle their own order", async () => {
    await request(app.getHttpServer())
      .patch(`/orders/${orderId}/deposit`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ action: "CONFIRM" })
      .expect(403);
  });

  it("a trader cannot settle an order", async () => {
    await request(app.getHttpServer())
      .patch(`/orders/${orderId}/deposit`)
      .set("Authorization", `Bearer ${traderToken}`)
      .send({ action: "CONFIRM" })
      .expect(403);
  });

  it("a customer cannot attach a receipt to someone else's order", async () => {
    await request(app.getHttpServer())
      .post(`/orders/${orderId}/payment-receipt`)
      .set("Authorization", `Bearer ${otherCustomerToken}`)
      .send({ receiptUrl: "https://example.test/receipt.png" })
      .expect(404);
  });

  it("rejects CARD as a payment method", async () => {
    await request(app.getHttpServer())
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        items: [{ itemId, quantity: 1 }],
        paymentMethod: "CARD",
        shippingAddress: { street: "1 Test St", city: "Cairo" },
      })
      .expect(400);
  });
});
```

- [ ] **Step 2: Run it to verify it fails for the right reason**

Run: `cd backend && npm run test:e2e -- order-payment-receipts`
Expected: FAIL on assertions, not on setup. A connection error means the test MySQL on 3307 isn't running — start it before continuing.

- [ ] **Step 3: Fill in the shared setup**

Complete the `beforeAll` bootstrap and the elided order-placement in the second test using the helpers from the existing e2e specs, then re-run until green.

- [ ] **Step 4: Run the full backend e2e suite for regressions**

Run: `cd backend && npm run test:e2e`
Expected: PASS. Deposit and orders suites must stay green — this widened `settleDeposit` rather than replacing it. Record any pre-existing failure that also fails on `master` and do not attempt to fix it here.

- [ ] **Step 5: Commit**

```bash
git add backend/test
git commit -m "test(orders): e2e cover the transfer-receipt approval flow"
```

---

### Task 9: Checkout offers cash on delivery or bank transfer

**Files:**
- Modify: `frontend-client/app/checkout/page.tsx:44`, `:55`, `:246-271`, `:560-630`
- Modify: `frontend-client/lib/api/client.ts:216-240` (the `createOrder` signature)

**Interfaces:**
- Consumes: `POST /orders` with `paymentMethod: "BANK_TRANSFER"` and `bankTransferAmount: "FULL" | "DEPOSIT"` from Task 4.
- Produces: nothing downstream.

- [ ] **Step 1: Widen the API client signature**

In `frontend-client/lib/api/client.ts`, in the `createOrder` parameter type, delete the now-dead `startPayment` and `billingData` fields (they existed only to seed the Paymob iframe) and add:

```typescript
    bankTransferAmount?: "FULL" | "DEPOSIT";
```

Add the receipt method next to `getOrder`:

```typescript
  async submitOrderPaymentReceipt(
    orderId: string,
    receiptUrl: string,
    reference?: string
  ) {
    const response = await this.client.post(`/orders/${orderId}/payment-receipt`, {
      receiptUrl,
      reference,
    });
    return response.data;
  }
```

- [ ] **Step 2: Swap the payment-method type and state**

At line 44 replace the local type:

```typescript
type PaymentMethod = "CASH_ON_DELIVERY" | "BANK_TRANSFER";
```

At line 55 keep the default, and add the amount choice beside it:

```typescript
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH_ON_DELIVERY");
  const [bankTransferAmount, setBankTransferAmount] =
    useState<"FULL" | "DEPOSIT">("FULL");
```

- [ ] **Step 3: Replace the CARD option with bank transfer**

In the payment-method card at line 572, replace the second entry of the array:

```typescript
                    {
                      key: "BANK_TRANSFER" as PaymentMethod,
                      icon: Building2,
                      label: locale === "ar" ? "تحويل بنكي / إنستاباي" : "Bank transfer / InstaPay",
                      description:
                        locale === "ar"
                          ? "حوّل المبلغ إلى حساب المنصة وأرفق صورة الإيصال — يؤكدها فريقنا قبل بدء التجهيز."
                          : "Transfer to the platform account and attach a photo of the receipt — our team confirms it before your order is prepared.",
                    },
```

Swap the `CreditCard` import for `Building2` from `lucide-react` (check whether `CreditCard` is still used elsewhere in the file before removing it).

- [ ] **Step 4: Add the full-vs-deposit toggle**

Directly below the `.map()` that renders the method buttons, still inside the same `<div className="space-y-3">`, add:

```tsx
                  {paymentMethod === "BANK_TRANSFER" && (
                    <div className="rounded-xl border border-border bg-muted/30 p-4">
                      <p className="mb-3 text-sm font-semibold">
                        {locale === "ar" ? "المبلغ المحوَّل" : "Amount to transfer"}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {([
                          {
                            key: "FULL" as const,
                            label: locale === "ar" ? "المبلغ بالكامل" : "The full amount",
                            hint:
                              locale === "ar"
                                ? "ادفع قيمة الطلب كاملة الآن."
                                : "Pay the whole order up front.",
                          },
                          {
                            key: "DEPOSIT" as const,
                            label: locale === "ar" ? "عربون فقط" : "Deposit only",
                            hint:
                              locale === "ar"
                                ? "حوّل العربون الآن وادفع الباقي عند الاستلام."
                                : "Transfer the deposit now, pay the rest on delivery.",
                          },
                        ]).map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setBankTransferAmount(opt.key)}
                            className={`rounded-lg border-2 p-3 text-start transition-colors ${
                              bankTransferAmount === opt.key
                                ? "border-primary bg-accent/40"
                                : "border-border bg-card hover:border-primary/50"
                            }`}
                          >
                            <span className="block text-sm font-semibold">{opt.label}</span>
                            <span className="mt-1 block text-xs text-muted-foreground">
                              {opt.hint}
                            </span>
                          </button>
                        ))}
                      </div>
                      <p className="mt-3 text-xs text-muted-foreground">
                        {locale === "ar"
                          ? "ستظهر بيانات حساب المنصة وزر رفع الإيصال في صفحة الطلب بعد التأكيد."
                          : "The platform account details and the receipt upload appear on your order page after you place the order."}
                      </p>
                    </div>
                  )}
```

- [ ] **Step 5: Send the choice and drop the Paymob redirect**

In `handleSubmit`, add `bankTransferAmount` to the `createOrder` payload when the method is bank transfer, and replace the `if (paymentMethod === "CARD")` block at line 265-268 with a redirect to the order page so the customer can upload the receipt:

```typescript
      const response = await apiClient.createOrder({
        items: items.map((ci) => ({ itemId: ci.item.id, quantity: ci.quantity })),
        paymentMethod,
        ...(paymentMethod === "BANK_TRANSFER" ? { bankTransferAmount } : {}),
        shippingAddress: formData,
        billingAddress: formData,
        shippingCost: shippingEstimate?.cost || 0,
        destinationSectionId: formData.destinationSectionId || undefined,
      });

      const order = response.order || response;

      toast.success(
        locale === "ar" ? "تم إنشاء الطلب بنجاح" : "Order created successfully",
        { id: toastId }
      );

      clearCart();

      if (paymentMethod === "BANK_TRANSFER") {
        router.push(`/orders/${order.id}`);
        return;
      }

      router.push("/orders");
```

- [ ] **Step 6: Type-check**

Run: `cd frontend-client && npx tsc --noEmit`
Expected: exits 0.

- [ ] **Step 7: Commit**

```bash
git add frontend-client
git commit -m "feat(client): checkout offers cash on delivery or bank transfer"
```

---

### Task 10: The customer uploads a receipt from the order page

**Files:**
- Create: `frontend-client/components/orders/OrderPaymentReceiptCard.tsx`
- Modify: `frontend-client/app/orders/[id]/page.tsx`

**Interfaces:**
- Consumes: `apiClient.uploadReceipt(file): Promise<{ url: string }>` (existing) and `apiClient.submitOrderPaymentReceipt` from Task 9. The order object from `GET /orders/:id` carrying `depositStatus`, `depositAmount`, `paymentReceiptUrl`, `paymentReceiptRejectedReason`, and `companyAccount`.
- Produces: `<OrderPaymentReceiptCard order={order} onDone={() => void} />`.

- [ ] **Step 1: Write the component**

Create `frontend-client/components/orders/OrderPaymentReceiptCard.tsx`. Model it closely on [WalletTopUpCard.tsx](../../../frontend-client/components/wallet/WalletTopUpCard.tsx) — same `useRef` file input, same `apiClient.uploadReceipt` call, same `DetailRow` display of the company account, same `Alert` error handling, same `variant="electric"` submit button.

```tsx
"use client";

import { useRef, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Building2, CheckCircle2, Loader2, Upload } from "lucide-react";
import { useI18n } from "@/lib/i18n";

type CompanyAccount = {
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  instapay?: string;
};

export function OrderPaymentReceiptCard({
  order,
  onDone,
}: {
  order: {
    id: string;
    depositStatus: string;
    depositAmount: number;
    paymentReceiptUrl?: string | null;
    paymentReceiptRejectedReason?: string | null;
    companyAccount?: CompanyAccount | null;
  };
  onDone: () => void;
}) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [receiptUrl, setReceiptUrl] = useState("");
  const [reference, setReference] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nothing owed, or already verified — no card at all.
  if (
    order.depositStatus !== "PENDING" &&
    order.depositStatus !== "RECEIPT_SUBMITTED"
  ) {
    return null;
  }

  const awaitingReview = order.depositStatus === "RECEIPT_SUBMITTED";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const res = await apiClient.uploadReceipt(file);
      setReceiptUrl(res?.url ?? "");
    } catch {
      setError(ar ? "تعذّر رفع الصورة" : "Could not upload the image");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!receiptUrl) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.submitOrderPaymentReceipt(
        order.id,
        receiptUrl,
        reference || undefined
      );
      onDone();
    } catch {
      setError(ar ? "تعذّر إرسال الإيصال" : "Could not submit the receipt");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-5 p-5">
        <div className="flex items-start gap-2">
          <Building2 className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <h2 className="text-sm font-semibold">
              {ar ? "تحويل بنكي" : "Bank transfer"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {ar
                ? `المطلوب تحويله: ${order.depositAmount} ج`
                : `Amount to transfer: EGP ${order.depositAmount}`}
            </p>
          </div>
        </div>

        {awaitingReview && (
          <Alert>
            <AlertDescription>
              {ar
                ? "استلمنا إيصالك وجاري التحقق من وصول المبلغ. سنخطرك فور التأكيد."
                : "We have your receipt and are verifying the transfer. We'll notify you once it's confirmed."}
            </AlertDescription>
          </Alert>
        )}

        {order.paymentReceiptRejectedReason && (
          <Alert variant="destructive">
            <AlertDescription>
              {ar
                ? `لم يتم تأكيد الإيصال السابق. السبب: ${order.paymentReceiptRejectedReason}`
                : `Your previous receipt wasn't confirmed. Reason: ${order.paymentReceiptRejectedReason}`}
            </AlertDescription>
          </Alert>
        )}

        {order.companyAccount && (
          <div className="divide-y divide-border rounded-lg border border-border bg-card px-4">
            {[
              [ar ? "البنك" : "Bank", order.companyAccount.bankName],
              [ar ? "اسم الحساب" : "Account name", order.companyAccount.accountName],
              [ar ? "رقم الحساب" : "Account number", order.companyAccount.accountNumber],
              ["IBAN", order.companyAccount.iban],
              [ar ? "إنستاباي" : "InstaPay", order.companyAccount.instapay],
            ]
              .filter(([, value]) => Boolean(value))
              .map(([label, value]) => (
                <div key={label as string} className="flex justify-between gap-4 py-2.5 text-sm">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-medium" dir="ltr">{value}</span>
                </div>
              ))}
          </div>
        )}

        <div className="space-y-2">
          <Label>{ar ? "رقم عملية التحويل (اختياري)" : "Transfer reference (optional)"}</Label>
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            dir="ltr"
            disabled={uploading || submitting}
          />
        </div>

        <div className="space-y-2">
          <Label>{ar ? "صورة الإيصال" : "Receipt photo"}</Label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading || submitting}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              {ar ? "رفع الإيصال" : "Upload receipt"}
            </Button>
            {receiptUrl && !uploading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                <CheckCircle2 className="size-4" />
                {ar ? "تم الرفع" : "Uploaded"}
              </span>
            )}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Button
            type="button"
            variant="electric"
            className="w-full sm:w-auto"
            disabled={!receiptUrl || uploading || submitting}
            onClick={handleSubmit}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {awaitingReview
              ? ar ? "إعادة إرسال الإيصال" : "Resubmit receipt"
              : ar ? "إرسال الإيصال" : "Submit receipt"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
```

Confirm `variant="electric"`, `text-success`, and the `Alert`/`Input`/`Label` import paths exist in this app before relying on them — copy from `WalletTopUpCard.tsx` if any differ.

- [ ] **Step 2: Mount it on the order page**

In `frontend-client/app/orders/[id]/page.tsx`, render the card near the top of the order detail body, above the items list:

```tsx
<OrderPaymentReceiptCard order={order} onDone={() => refetchOrder()} />
```

Use whatever the page already calls to reload the order after a mutation; if it has no refetch, re-run its existing `apiClient.getOrder(id)` loader.

- [ ] **Step 3: Type-check**

Run: `cd frontend-client && npx tsc --noEmit`
Expected: exits 0.

- [ ] **Step 4: Verify in the running app**

Start the client and backend, place a bank-transfer order, and confirm the card renders the bank details and accepts an upload.
Expected: after submitting, the card shows the "we're verifying" alert.

- [ ] **Step 5: Commit**

```bash
git add frontend-client
git commit -m "feat(client): upload a transfer receipt from the order page"
```

---

### Task 11: Admin receipt approval page

**Files:**
- Create: `frontend-admin/app/dashboard/orders/receipts/page.tsx`
- Modify: `frontend-admin/lib/api/client.ts`
- Modify: the admin sidebar/nav config (find it with `grep -rn "dashboard/wallet" frontend-admin --include="*.tsx" --include="*.ts" | grep -v node_modules`)

**Interfaces:**
- Consumes: `GET /orders/pending-deposit` returning `{ orders, companyAccount }` (Task 7) and `PATCH /orders/:id/deposit` with `{ action, reason? }` (Task 6).
- Produces: `apiClient.getPendingDepositOrders()`, `apiClient.settleOrderDeposit(id, action, reason?)`.

- [ ] **Step 1: Add the API methods**

In `frontend-admin/lib/api/client.ts`, beside the wallet-topup methods around line 1465:

```typescript
  async getPendingDepositOrders() {
    const response = await this.client.get("/orders/pending-deposit");
    return response.data;
  }

  async settleOrderDeposit(
    id: string,
    action: "CONFIRM" | "WAIVE" | "REJECT",
    reason?: string
  ) {
    const response = await this.client.patch(`/orders/${id}/deposit`, {
      action,
      reason,
    });
    return response.data;
  }
```

- [ ] **Step 2: Build the page**

Create `frontend-admin/app/dashboard/orders/receipts/page.tsx`, modeled on [frontend-admin/app/dashboard/wallet/page.tsx](../../../frontend-admin/app/dashboard/wallet/page.tsx) — the same load/`actionLoading` state shape, the same `window.prompt` for the rejection reason, the same table layout and busy-button treatment.

Each row shows: order number, customer name and phone, the amount owed (`depositAmount`), whether it is the full total (`depositPercent >= 1`) or a deposit, the transfer reference, when the receipt was submitted, and a thumbnail of `paymentReceiptUrl` that opens full size in a new tab. Rows with `depositStatus === "PENDING"` have no receipt yet — show a muted "awaiting receipt" state and offer only Waive.

Actions:

```typescript
  const handleAction = async (
    id: string,
    action: "CONFIRM" | "WAIVE" | "REJECT"
  ) => {
    let reason: string | undefined;
    if (action === "REJECT") {
      const entered = window.prompt("سبب رفض الإيصال؟");
      if (!entered?.trim()) return;
      reason = entered.trim();
    }
    setActionLoading(id + "_" + action);
    try {
      await apiClient.settleOrderDeposit(id, action, reason);
      await load();
    } finally {
      setActionLoading(null);
    }
  };
```

- [ ] **Step 3: Link it in the admin nav**

Add an entry pointing at `/dashboard/orders/receipts` labelled `إيصالات التحويل` / "Transfer receipts", next to the existing wallet entry.

- [ ] **Step 4: Type-check**

Run: `cd frontend-admin && npx tsc --noEmit`
Expected: exits 0.

- [ ] **Step 5: Verify against the running backend**

Submit a receipt as a customer, open the new admin page, confirm the row appears with a visible receipt image, then Confirm it and check the order flips to `CONFIRMED`.

- [ ] **Step 6: Commit**

```bash
git add frontend-admin
git commit -m "feat(admin): approve or reject bank transfer receipts"
```

---

### Task 12: Sweep the remaining copy and verify the whole tree

**Files:**
- Modify: `frontend-client/components/how-it-works/AfterYouOrder.tsx`
- Modify: any other file surfacing card-payment copy (found by the grep below)

- [ ] **Step 1: Find every remaining mention of online/card payment**

Run:
```bash
grep -rniE "paymob|credit card|بطاقة ائتمان|visa|mastercard|meeza|ادفع الآن|pay now|online payment|الدفع الإلكتروني" \
  frontend-client frontend-admin frontend-trader backend/src docs legal \
  --include="*.ts" --include="*.tsx" --include="*.md" --include="*.html" | grep -v node_modules
```
Expected: a short list. Every hit is either updated to describe bank transfer plus receipt approval, or deleted.

- [ ] **Step 2: Rewrite the "after you order" copy**

In `frontend-client/components/how-it-works/AfterYouOrder.tsx`, replace any step describing an online payment with the real flow: place the order → transfer to the platform account → attach the receipt → the team confirms → the order is prepared and shipped. Keep the existing bilingual structure.

- [ ] **Step 3: Check the legal and policy pages**

Any payment or refund policy under `legal/` that names card payments or a payment processor must be corrected to describe cash on delivery and bank transfer only. If a page states that card data is processed, delete that claim — it is now false.

- [ ] **Step 4: Type-check everything**

Run:
```bash
cd backend && npx tsc --noEmit && cd ../frontend-client && npx tsc --noEmit && \
cd ../frontend-admin && npx tsc --noEmit && cd ../frontend-trader && npx tsc --noEmit
```
Expected: all four exit 0.

- [ ] **Step 5: Run the full test suites**

Run:
```bash
cd backend && npx jest --runInBand && npm run test:e2e
```
Expected: PASS. Note any failure that also fails on `master` as pre-existing and leave it alone.

- [ ] **Step 6: Final grep for the gateway**

Run: `grep -rni "paymob" . --include="*.ts" --include="*.tsx" --include="*.sql" --include="*.md" --include="*.env*" | grep -v node_modules | grep -v "/dist/" | grep -v "docs/superpowers"`
Expected: no output. Hits under `docs/superpowers/` are this plan and its spec describing the removal — those stay.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: remove online-payment copy across the apps"
```

---

## Follow-up (not in this plan)

`BUSINESS_OVERVIEW.html` documents the payment flow in Arabic prose and SVG diagrams and needs updating once this lands. Production `.env` on the VPS still holds the `PAYMOB_*` keys; they are inert after Task 1 and should be stripped during the next deploy.
