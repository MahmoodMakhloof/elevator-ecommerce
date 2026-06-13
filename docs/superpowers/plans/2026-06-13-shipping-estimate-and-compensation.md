# Shipping Estimate at Checkout + Supplier Shipping Compensation (BREAK-THE-SYSTEM case 7 remainder)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** (A) Show the client an estimated shipping cost at checkout and alert them (with a free-cancellation note) when the final post-assignment cost deviates a lot from the estimate; (B) compensate the supplier for wasted shipping cost when a SHIPPED sub-order is cancelled because of the customer, as a credit inside his monthly commission invoice.

**Architecture:** No new module. (A) stores a per-SubOrder `estimatedShippingCost` computed at sub-order creation using `ShippingCostService`'s existing no-source fallback (average distance across active sections); the assignment flow compares final vs estimate and notifies the customer above a policy threshold. (B) adds `CommissionService.creditShippingCompensation` that writes a **negative-margin ACCRUED CommissionRecord** + `SHIPPING_COMPENSATION` ledger entry — it then flows into trader balance, monthly invoice totals (`Σ margin − reversedAmount` over ACCRUED records picks it up with zero invoice-code changes), and credit-limit checks automatically. Hooked into the customer-fault cancel branch of `reportDeliveryFailure`.

**Tech Stack:** NestJS + Prisma (MySQL), Jest unit specs (mocked Prisma), e2e against real MySQL (port 3307), Next.js frontend-client.

**Verified key facts:**
- `POST /shipping/calculate` is public; `apiClient.estimateShippingCost` (frontend-client/lib/api/client.ts:471) already calls it. Checkout shipping row currently hardcodes "يُحدّد لاحقًا" (frontend-client/app/checkout/page.tsx:~605).
- `createSubOrdersForOrder` (backend/src/sub-orders/sub-orders.service.ts:46-155) builds `subOrderData` at :136; `order` is loaded with scalar `destinationSectionId`.
- Final shipping calc happens in `assignSubOrderToTrader` (:1391-1438); the loaded `subOrder` includes `order: true` → `subOrder.order.userId` is available.
- Customer-fault cancel branch: `reportDeliveryFailure` (:2501-2559) cancels when `subOrder.reScheduledAt` is set. `CommissionService` is already injected (`:33-34`, forwardRef).
- `CommissionLedgerEntry.entryType` is a plain `String` — no enum migration needed for `'SHIPPING_COMPENSATION'`.
- Invoice aggregation (commission-invoice.service.ts:39, :144) sums **all ACCRUED** records' `margin − reversedAmount` — a negative-margin record reduces the invoice automatically.
- Policy settings pattern: `POLICY_KEYS`/`POLICY_DEFAULTS` + `getNumericSetting` in backend/src/common/platform-settings.util.ts.
- Migrations are hand-named folders under backend/prisma/migrations (e.g. `20260613014107_commission_dual_revenue`).
- **Parallel-session constraint:** do NOT touch `backend/src/payments/financial.service.ts`, `backend/src/projects/*`, `backend/src/supplier-listings/*`, or existing e2e spec files modified in the main worktree — new e2e coverage goes in a NEW file.

---

### Task 1: Schema + policy keys

**Files:**
- Modify: `backend/prisma/schema.prisma` (SubOrder model, after `shippingCost`)
- Create: `backend/prisma/migrations/20260613150000_suborder_estimated_shipping/migration.sql`
- Modify: `backend/src/common/platform-settings.util.ts`

- [ ] **Step 1: Add field to SubOrder model** right under the `shippingCost` line:

```prisma
  shippingCost          Float          @default(0) // Calculated shipping cost for this suborder
  // Checkout-time estimate (no-source average-distance fallback). Compared with the
  // final shippingCost at assignment; big deviations trigger a customer notification.
  estimatedShippingCost Float          @default(0)
```

- [ ] **Step 2: Create migration file** `backend/prisma/migrations/20260613150000_suborder_estimated_shipping/migration.sql`:

```sql
ALTER TABLE `sub_orders` ADD COLUMN `estimatedShippingCost` DOUBLE NOT NULL DEFAULT 0;
```

- [ ] **Step 3: Add policy keys** in `platform-settings.util.ts` — append to `POLICY_KEYS`:

```typescript
  /** Relative deviation (fraction, e.g. 0.25 = 25%) between final and estimated
   *  shipping cost above which the customer gets a free-cancellation alert. 0 = off. */
  SHIPPING_ESTIMATE_DEVIATION_ALERT: "shipping_estimate_deviation_alert_pct",
```

and to `POLICY_DEFAULTS`:

```typescript
  [POLICY_KEYS.SHIPPING_ESTIMATE_DEVIATION_ALERT]: 0.25,
```

- [ ] **Step 4: Validate + generate**

Run: `cd backend && npx prisma validate && npx prisma generate`
Expected: both succeed.

- [ ] **Step 5: Commit**

```bash
git add backend/prisma/schema.prisma backend/prisma/migrations/20260613150000_suborder_estimated_shipping backend/src/common/platform-settings.util.ts
git commit -m "feat(schema): SubOrder.estimatedShippingCost + shipping deviation policy key"
```

### Task 2: Store the estimate at sub-order creation (TDD)

**Files:**
- Create: `backend/src/sub-orders/__tests__/shipping-estimate.spec.ts`
- Modify: `backend/src/sub-orders/sub-orders.service.ts:46-155` (`createSubOrdersForOrder`)

- [ ] **Step 1: Write the failing test** — new spec file. Mock pattern mirrors `backend/src/sub-orders/__tests__/assignment-flow.spec.ts` (construct service directly with mocked deps):

```typescript
import { SubOrdersService } from "../sub-orders.service";

describe("createSubOrdersForOrder — estimated shipping", () => {
  const baseOrder = {
    id: "order-1",
    destinationSectionId: "sec-dest",
    orderItems: [
      { id: "oi-1", itemId: "item-1", quantity: 2, price: 100, subtotal: 200, item: {} },
    ],
  };

  function buildService(overrides: { destinationSectionId?: string | null } = {}) {
    const order = { ...baseOrder, ...overrides };
    const prisma: any = {
      order: { findUnique: jest.fn().mockResolvedValue(order) },
      subOrder: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: "so-1" }),
      },
      supplierListing: {
        findFirst: jest.fn().mockResolvedValue({ supplierPrice: 80 }),
      },
    };
    const shippingCostService: any = {
      calculateShippingCost: jest.fn().mockResolvedValue({ cost: 137.5, breakdown: {} }),
      calculateSubOrderShippingCost: jest.fn(),
    };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.prisma = prisma;
    service.shippingCostService = shippingCostService;
    service.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    // grouping helper returns a single-supplier grouping over all items
    service.createOptimalSubOrdersGrouping = jest
      .fn()
      .mockResolvedValue([{ traderId: "trader-1", orderItemIds: ["oi-1"] }]);
    // assignment is exercised elsewhere; neutralize the tail of the method
    service.assignSubOrderToTrader = jest.fn().mockResolvedValue(undefined);
    service.updateOrderStatusBasedOnSubOrders = jest.fn().mockResolvedValue(undefined);
    return { service, prisma, shippingCostService };
  }

  it("stores the no-source estimate on the created sub-order", async () => {
    const { service, prisma, shippingCostService } = buildService();
    await service.createSubOrdersForOrder("order-1");
    expect(shippingCostService.calculateShippingCost).toHaveBeenCalledWith({
      items: [{ itemId: "item-1", quantity: 2 }],
      destinationSectionId: "sec-dest",
    });
    expect(prisma.subOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estimatedShippingCost: 137.5 }),
      })
    );
  });

  it("stores 0 and continues when the order has no destination section", async () => {
    const { service, prisma, shippingCostService } = buildService({ destinationSectionId: null });
    await service.createSubOrdersForOrder("order-1");
    expect(shippingCostService.calculateShippingCost).not.toHaveBeenCalled();
    expect(prisma.subOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estimatedShippingCost: 0 }),
      })
    );
  });

  it("stores 0 and continues when estimation throws", async () => {
    const { service, prisma, shippingCostService } = buildService();
    shippingCostService.calculateShippingCost.mockRejectedValue(new Error("boom"));
    await service.createSubOrdersForOrder("order-1");
    expect(prisma.subOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estimatedShippingCost: 0 }),
      })
    );
  });
});
```

> NOTE for implementer: before finalizing the mock shape, open `__tests__/assignment-flow.spec.ts` and reuse ITS exact service-construction helper if it differs (constructor injection vs Object.create). Keep the assertions as written. Also check what `createSubOrdersForOrder` does after `subOrder.create` (lines 155+) and neutralize/mock whatever else it calls (e.g. immediate assignment loop) the same way that spec file does.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/sub-orders/__tests__/shipping-estimate.spec.ts`
Expected: FAIL — `estimatedShippingCost` missing from create data / `calculateShippingCost` not called.

- [ ] **Step 3: Implement** in `createSubOrdersForOrder`, inside the `for (const grouping of groupings)` loop, right before `// Create suborder` (line ~135):

```typescript
      // Checkout-time shipping estimate (no source section yet — uses the
      // average-distance fallback). Stored so the assignment flow can detect
      // big deviations between what the client saw and the final cost.
      let estimatedShippingCost = 0;
      if (order.destinationSectionId) {
        try {
          const estimateItems = order.orderItems
            .filter((oi: any) => grouping.orderItemIds.includes(oi.id) && oi.itemId)
            .map((oi: any) => ({ itemId: oi.itemId, quantity: oi.quantity }));
          if (estimateItems.length > 0) {
            const estimate = await this.shippingCostService.calculateShippingCost({
              items: estimateItems,
              destinationSectionId: order.destinationSectionId,
            });
            estimatedShippingCost = estimate.cost;
          }
        } catch (error) {
          this.logger.warn(
            `Could not estimate shipping for order ${orderId}: ${(error as Error).message}`
          );
        }
      }
```

and add to `subOrderData`:

```typescript
        estimatedShippingCost: Math.round(estimatedShippingCost * 100) / 100,
```

- [ ] **Step 4: Run tests**

Run: `cd backend && npx jest src/sub-orders/__tests__/shipping-estimate.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/sub-orders/__tests__/shipping-estimate.spec.ts backend/src/sub-orders/sub-orders.service.ts
git commit -m "feat(sub-orders): store checkout-time shipping estimate per sub-order"
```

### Task 3: Deviation alert at assignment (TDD)

**Files:**
- Modify: `backend/src/sub-orders/__tests__/shipping-estimate.spec.ts` (add describe block)
- Modify: `backend/src/sub-orders/sub-orders.service.ts` (`assignSubOrderToTrader`, after the transaction at :1465)

- [ ] **Step 1: Write the failing test** — append to the spec file:

```typescript
import { notifyShippingDeviationIfNeeded } from "../sub-orders.service"; // NOT a real export — call via service, see below

describe("assignSubOrderToTrader — shipping deviation alert", () => {
  function buildService() {
    const prisma: any = {
      systemSetting: { findUnique: jest.fn().mockResolvedValue(null) }, // default 0.25
    };
    const notificationsService: any = { create: jest.fn().mockResolvedValue({}) };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.prisma = prisma;
    service.notificationsService = notificationsService;
    service.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    return { service, notificationsService };
  }

  it("notifies the customer when final cost deviates more than the threshold", async () => {
    const { service, notificationsService } = buildService();
    await service.notifyShippingDeviation(
      { id: "so-1", estimatedShippingCost: 100, order: { id: "order-1", userId: "user-1", orderNumber: "ORD-1" } },
      140 // +40% > 25%
    );
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        type: "SYSTEM_ALERT",
        metadata: expect.objectContaining({ estimated: 100, final: 140 }),
      })
    );
    const message = notificationsService.create.mock.calls[0][0].message;
    expect(message).toContain("140");
    expect(message).toContain("100");
  });

  it("stays silent within the threshold", async () => {
    const { service, notificationsService } = buildService();
    await service.notifyShippingDeviation(
      { id: "so-1", estimatedShippingCost: 100, order: { id: "order-1", userId: "user-1", orderNumber: "ORD-1" } },
      110 // +10% < 25%
    );
    expect(notificationsService.create).not.toHaveBeenCalled();
  });

  it("stays silent when there is no stored estimate", async () => {
    const { service, notificationsService } = buildService();
    await service.notifyShippingDeviation(
      { id: "so-1", estimatedShippingCost: 0, order: { id: "order-1", userId: "user-1", orderNumber: "ORD-1" } },
      140
    );
    expect(notificationsService.create).not.toHaveBeenCalled();
  });

  it("never throws when notification creation fails", async () => {
    const { service, notificationsService } = buildService();
    notificationsService.create.mockRejectedValue(new Error("notif down"));
    await expect(
      service.notifyShippingDeviation(
        { id: "so-1", estimatedShippingCost: 100, order: { id: "order-1", userId: "user-1", orderNumber: "ORD-1" } },
        140
      )
    ).resolves.toBeUndefined();
  });
});
```

(Drop the fake import line — it's illustrative; the method is called through the service instance.)

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/sub-orders/__tests__/shipping-estimate.spec.ts -t deviation`
Expected: FAIL — `service.notifyShippingDeviation is not a function`.

- [ ] **Step 3: Implement.** Add a method to `SubOrdersService` (near `reportDeliveryFailure` or after `assignSubOrderToTrader`):

```typescript
  /**
   * Case-7 transparency: the client saw an estimate at checkout; if the final
   * cost (known only after supplier assignment) deviates beyond the policy
   * threshold, tell them — and remind them cancellation is still free now.
   * Never throws: assignment must not fail over a notification.
   */
  async notifyShippingDeviation(
    subOrder: {
      id: string;
      estimatedShippingCost: number | null;
      order: { id: string; userId: string; orderNumber: string | null };
    },
    finalShippingCost: number
  ): Promise<void> {
    try {
      const estimated = subOrder.estimatedShippingCost || 0;
      if (estimated <= 0) return;

      const threshold = await getNumericSetting(
        this.prisma,
        POLICY_KEYS.SHIPPING_ESTIMATE_DEVIATION_ALERT
      );
      if (threshold <= 0) return;

      const deviation = Math.abs(finalShippingCost - estimated) / estimated;
      if (deviation <= threshold) return;

      await this.notificationsService.create({
        userId: subOrder.order.userId,
        type: "SYSTEM_ALERT" as any,
        title: "تحديث تكلفة الشحن لطلبك",
        message:
          `تكلفة الشحن النهائية لجزء من طلبك ${subOrder.order.orderNumber || ""} أصبحت ` +
          `${Math.round(finalShippingCost)} ج بدلاً من التقدير المبدئي ${Math.round(estimated)} ج ` +
          `بعد إسناد المورد. إذا لم يناسبك الفرق يمكنك إلغاء الطلب الآن مجاناً قبل الشحن.`,
        link: `/orders/${subOrder.order.id}`,
        metadata: {
          subOrderId: subOrder.id,
          estimated,
          final: finalShippingCost,
          deviation: Math.round(deviation * 100) / 100,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to send shipping-deviation notification for SubOrder ${subOrder.id}: ${(error as Error).message}`
      );
    }
  }
```

Imports: `getNumericSetting, POLICY_KEYS` are likely already imported in sub-orders.service.ts (used for credit limits) — verify, add if missing.

Wire it in `assignSubOrderToTrader` right after the `$transaction` block (after line ~1465, before the trader notification):

```typescript
    // Alert the customer if the final cost drifted far from the checkout estimate
    await this.notifyShippingDeviation(
      {
        id: subOrderId,
        estimatedShippingCost: (subOrder as any).estimatedShippingCost,
        order: {
          id: subOrder.order.id,
          userId: subOrder.order.userId,
          orderNumber: (subOrder.order as any).orderNumber ?? null,
        },
      },
      Math.round(shippingCost * 100) / 100
    );
```

- [ ] **Step 4: Run the whole spec file**

Run: `cd backend && npx jest src/sub-orders/__tests__/shipping-estimate.spec.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/sub-orders/__tests__/shipping-estimate.spec.ts backend/src/sub-orders/sub-orders.service.ts
git commit -m "feat(sub-orders): notify customer on large shipping-cost deviation, free-cancel note"
```

### Task 4: Supplier shipping compensation in CommissionService (TDD)

**Files:**
- Modify: `backend/src/commissions/commission.service.spec.ts` (check it exists; if not, create `backend/src/commissions/__tests__/shipping-compensation.spec.ts`)
- Modify: `backend/src/commissions/commission.service.ts`

- [ ] **Step 1: Write the failing test** (shown standalone; merge into existing spec layout if one exists):

```typescript
import { CommissionService } from "../commission.service";

describe("creditShippingCompensation", () => {
  function buildService() {
    const tx: any = {
      commissionLedgerEntry: {
        findFirst: jest.fn().mockResolvedValue({ balanceAfter: 500 }),
        create: jest.fn().mockResolvedValue({}),
      },
      commissionRecord: { create: jest.fn().mockResolvedValue({ id: "cr-1", margin: -120 }) },
      traderProfile: { update: jest.fn().mockResolvedValue({}) },
    };
    const prisma: any = {
      $transaction: jest.fn((fn: any) => fn(tx)),
      commissionRecord: { findFirst: jest.fn().mockResolvedValue(null) },
      notification: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = Object.create(CommissionService.prototype) as any;
    service.prisma = prisma;
    service.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    service.checkCreditLimit = jest.fn().mockResolvedValue(undefined);
    return { service, prisma, tx };
  }

  const params = {
    subOrderId: "so-1",
    traderId: "trader-1",
    orderId: "order-1",
    shippingCost: 120,
    reason: "CLIENT_REFUSED",
  };

  it("writes a negative ACCRUED record, ledger credit and balance decrement", async () => {
    const { service, tx } = buildService();
    const result = await service.creditShippingCompensation(params);
    expect(result).toEqual(expect.objectContaining({ credited: 120 }));
    expect(tx.commissionRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        subOrderId: "so-1",
        traderId: "trader-1",
        margin: -120,
        priceMargin: -120,
        supplierCommission: 0,
        status: "ACCRUED",
      }),
    });
    expect(tx.traderProfile.update).toHaveBeenCalledWith({
      where: { id: "trader-1" },
      data: { commissionBalance: { decrement: 120 } },
    });
    expect(tx.commissionLedgerEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        entryType: "SHIPPING_COMPENSATION",
        amount: -120,
        balanceBefore: 500,
        balanceAfter: 380,
      }),
    });
    expect(service.checkCreditLimit).toHaveBeenCalledWith("trader-1");
  });

  it("is idempotent — skips when a compensation record already exists for the sub-order", async () => {
    const { service, prisma, tx } = buildService();
    prisma.commissionRecord.findFirst.mockResolvedValue({ id: "existing" });
    const result = await service.creditShippingCompensation(params);
    expect(result).toBeNull();
    expect(tx.commissionRecord.create).not.toHaveBeenCalled();
  });

  it("skips zero/negative shipping cost", async () => {
    const { service, tx } = buildService();
    expect(await service.creditShippingCompensation({ ...params, shippingCost: 0 })).toBeNull();
    expect(tx.commissionRecord.create).not.toHaveBeenCalled();
  });

  it("notifies the trader about the credit", async () => {
    const { service, prisma } = buildService();
    await service.creditShippingCompensation(params);
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ traderId: "trader-1", type: "SYSTEM_ALERT" }),
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest shipping-compensation`
Expected: FAIL — `creditShippingCompensation is not a function`.

- [ ] **Step 3: Implement** in `commission.service.ts` (after `reverseCommissionForReturn`):

```typescript
  /**
   * Case 7: a SHIPPED sub-order cancelled through customer fault wasted real
   * shipping money the supplier already paid (COD: he collected nothing).
   * Compensate him with a negative ACCRUED commission record: it reduces his
   * commissionBalance now and shows up as a credit line in the next monthly
   * invoice (invoice totals already sum margin over ACCRUED records).
   */
  async creditShippingCompensation(params: {
    subOrderId: string;
    traderId: string;
    orderId?: string | null;
    shippingCost: number;
    reason: string;
  }): Promise<{ credited: number } | null> {
    const { subOrderId, traderId, orderId, shippingCost, reason } = params;

    const amount = Math.round((shippingCost || 0) * 100) / 100;
    if (amount <= 0) return null;

    // Idempotent: one compensation per sub-order
    const existing = await this.prisma.commissionRecord.findFirst({
      where: { subOrderId, margin: { lt: 0 } },
    });
    if (existing) {
      this.logger.warn(`Shipping compensation already credited for SubOrder ${subOrderId}`);
      return null;
    }

    await this.prisma.$transaction(async (tx) => {
      const previousEntry = await tx.commissionLedgerEntry.findFirst({
        where: { traderId },
        orderBy: { createdAt: 'desc' },
      });
      const balanceBefore = previousEntry?.balanceAfter || 0;
      const balanceAfter = balanceBefore - amount;

      const record = await tx.commissionRecord.create({
        data: {
          subOrderId,
          traderId,
          orderId: orderId || null,
          supplierPrice: 0,
          sellingPrice: 0,
          margin: -amount,
          priceMargin: -amount,
          supplierCommission: 0,
          status: CommissionStatus.ACCRUED,
          accruedAt: new Date(),
          notes: `تعويض تكلفة شحن: إلغاء بعد الشحن بسبب العميل (${reason}) — SubOrder ${subOrderId.slice(0, 8)}`,
        },
      });

      await tx.traderProfile.update({
        where: { id: traderId },
        data: { commissionBalance: { decrement: amount } },
      });

      await tx.commissionLedgerEntry.create({
        data: {
          traderId,
          entryType: 'SHIPPING_COMPENSATION',
          amount: -amount,
          balanceBefore,
          balanceAfter,
          commissionRecordId: record.id,
          description: `Shipping compensation for customer-fault cancellation of SubOrder ${subOrderId.slice(0, 8)}...`,
        },
      });
    });

    try {
      await this.prisma.notification.create({
        data: {
          traderId,
          type: 'SYSTEM_ALERT',
          title: 'تم تعويضك عن تكلفة شحن',
          message: `تم خصم ${Math.round(amount)} ج من مستحقات المنصة عليك تعويضاً عن تكلفة شحن طلب أُلغي بعد الشحن بسبب العميل. ستظهر كبند خصم في فاتورة العمولة القادمة.`,
          link: '/dashboard/balance',
          metadata: { subOrderId, amount, reason },
        },
      });
    } catch (error) {
      this.logger.error(`Failed to notify trader about shipping compensation: ${(error as Error).message}`);
    }

    this.logger.log(
      `Credited ${amount} EGP shipping compensation to trader ${traderId} for SubOrder ${subOrderId}`
    );

    // Balance dropped — the trader may exit a credit block.
    await this.checkCreditLimit(traderId);

    return { credited: amount };
  }
```

- [ ] **Step 4: Run tests**

Run: `cd backend && npx jest shipping-compensation`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/commissions
git commit -m "feat(commissions): shipping-compensation credit for customer-fault cancellations"
```

### Task 5: Hook compensation into the customer-fault cancel branch (TDD)

**Files:**
- Modify: `backend/src/sub-orders/__tests__/shipping-estimate.spec.ts` (or a new `shipping-compensation-hook.spec.ts` if mocking diverges)
- Modify: `backend/src/sub-orders/sub-orders.service.ts:2501-2559` (`reportDeliveryFailure` cancel branch)

- [ ] **Step 1: Write the failing test:**

```typescript
describe("reportDeliveryFailure — shipping compensation on customer-fault cancel", () => {
  function buildService(reason: string) {
    const subOrder = {
      id: "so-1",
      traderId: "trader-1",
      orderId: "order-1",
      status: "SHIPPED",
      reScheduledAt: new Date(), // second failure → cancel branch
      shippingCost: 120,
      order: { id: "order-1", userId: "user-1", orderNumber: "ORD-1", user: {} },
      trader: { user: {} },
    };
    const prisma: any = {
      subOrder: {
        findUnique: jest.fn().mockResolvedValue(subOrder),
        update: jest.fn().mockResolvedValue({ ...subOrder, status: "CANCELLED" }),
      },
    };
    const service = Object.create(SubOrdersService.prototype) as any;
    service.prisma = prisma;
    service.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    service.activityLogsService = { logSubOrderStatusChanged: jest.fn() };
    service.notificationsService = { notifySubOrderStatusChanged: jest.fn() };
    service.updateOrderStatusBasedOnSubOrders = jest.fn();
    service.commissionService = { creditShippingCompensation: jest.fn().mockResolvedValue({ credited: 120 }) };
    return { service };
  }

  it("credits compensation for CLIENT_REFUSED", async () => {
    const { service } = buildService("CLIENT_REFUSED");
    await service.reportDeliveryFailure("so-1", "trader-1", "CLIENT_REFUSED");
    expect(service.commissionService.creditShippingCompensation).toHaveBeenCalledWith({
      subOrderId: "so-1",
      traderId: "trader-1",
      orderId: "order-1",
      shippingCost: 120,
      reason: "CLIENT_REFUSED",
    });
  });

  it.each(["CLIENT_NOT_AVAILABLE", "PAYMENT_NOT_READY"])("credits for %s", async (reason) => {
    const { service } = buildService(reason);
    await service.reportDeliveryFailure("so-1", "trader-1", reason);
    expect(service.commissionService.creditShippingCompensation).toHaveBeenCalled();
  });

  it("does NOT credit for OTHER (not customer fault)", async () => {
    const { service } = buildService("OTHER");
    await service.reportDeliveryFailure("so-1", "trader-1", "OTHER");
    expect(service.commissionService.creditShippingCompensation).not.toHaveBeenCalled();
  });

  it("cancellation still succeeds when compensation throws", async () => {
    const { service } = buildService("CLIENT_REFUSED");
    service.commissionService.creditShippingCompensation.mockRejectedValue(new Error("db down"));
    const result = await service.reportDeliveryFailure("so-1", "trader-1", "CLIENT_REFUSED");
    expect(result.status).toBe("CANCELLED");
  });
});
```

> NOTE: `reportDeliveryFailure` loads the sub-order with `SAFE_USER_SELECT` includes — the mock above returns the full object from `findUnique` regardless. If the real method destructures fields not in the mock, extend the mock, don't weaken assertions.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx jest src/sub-orders/__tests__ -t compensation`
Expected: FAIL — `creditShippingCompensation` never called.

- [ ] **Step 3: Implement.** In `reportDeliveryFailure`, add a class-level constant near the top of the class:

```typescript
  /** Delivery-failure reasons attributable to the customer (case 7 + fake-order plan). */
  private static readonly CUSTOMER_FAULT_REASONS = new Set([
    "CLIENT_NOT_AVAILABLE",
    "CLIENT_REFUSED",
    "PAYMENT_NOT_READY",
  ]);
```

In the cancel branch (after the `subOrder.update` to CANCELLED at :2503-2521, before/alongside the existing activity-log block), add:

```typescript
      // Case 7: the truck moved and the sale died because of the customer —
      // give the supplier his wasted shipping cost back as a commission credit.
      if (
        SubOrdersService.CUSTOMER_FAULT_REASONS.has(reason) &&
        (subOrder.shippingCost || 0) > 0
      ) {
        try {
          await this.commissionService.creditShippingCompensation({
            subOrderId,
            traderId,
            orderId: subOrder.orderId,
            shippingCost: subOrder.shippingCost,
            reason,
          });
        } catch (error) {
          this.logger.error(
            `Failed to credit shipping compensation for SubOrder ${subOrderId}: ${(error as Error).message}`
          );
        }
      }
```

- [ ] **Step 4: Run tests**

Run: `cd backend && npx jest src/sub-orders/__tests__/shipping-estimate.spec.ts` (or both spec files)
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/sub-orders
git commit -m "feat(sub-orders): credit supplier shipping cost on customer-fault post-shipment cancel"
```

### Task 6: E2E coverage (new file only — do not edit existing e2e specs)

**Files:**
- Create: `backend/test/e2e/shipping-estimate-compensation.e2e-spec.ts`

- [ ] **Step 1: Study the harness.** Open `backend/test/e2e/sub-orders.e2e-spec.ts` (READ ONLY) + `backend/test/helpers/{app.factory,db.helper,fixtures,auth.helper}.ts` and mirror the bootstrap (createTestApp, truncateAll, createActor/auth, fixtures for trader/item/listing/section).

- [ ] **Step 2: Write the e2e spec.** Scenarios (shape follows the helpers' actual signatures — adjust mechanically, keep the assertions):

```typescript
// 1. estimate stored at creation:
//    create sections with lat/lon, item with weight/dims, ACTIVE listing w/ stock,
//    customer POST /orders with destinationSectionId
//    → fetch sub-orders from DB: every subOrder.estimatedShippingCost > 0.
// 2. compensation end-to-end:
//    drive a sub-order to SHIPPED (assign → ship via trader endpoints),
//    set reScheduledAt directly in DB (prisma.subOrder.update) to simulate a
//    prior reschedule, then trader POST report-delivery-failure with
//    reason CLIENT_REFUSED
//    → sub-order CANCELLED
//    → commissionRecord exists with subOrderId + margin === -subOrder.shippingCost
//    → commissionLedgerEntry entryType SHIPPING_COMPENSATION exists
//    → traderProfile.commissionBalance decreased by shippingCost
//    → second report attempt (or re-call of service) does NOT double-credit.
// 3. OTHER reason → no commission record created.
```

If `shippingCost` ends up 0 in the flow (sections without coordinates), set `shippingCost` on the sub-order via prisma before reporting failure — the hook reads it from the DB row.

- [ ] **Step 3: Run it**

Run: `cd backend && npx jest --config test/jest-e2e.json shipping-estimate-compensation` (verify the e2e config filename in package.json scripts first)
Expected: PASS. Requires the test MySQL (port 3307) up — check memory notes / test README if connection fails.

- [ ] **Step 4: Commit**

```bash
git add backend/test/e2e/shipping-estimate-compensation.e2e-spec.ts
git commit -m "test(e2e): shipping estimate at creation + compensation on customer-fault cancel"
```

### Task 7: Checkout UI — show the estimate

**Files:**
- Modify: `frontend-client/lib/i18n/translations.ts` (cart blocks: ar ~line 431, en ~line 1275)
- Modify: `frontend-client/app/checkout/page.tsx`

- [ ] **Step 1: Add translation keys.** In the `ar` cart block (next to `shipping: 'الشحن'`):

```typescript
      estimatedShipping: 'الشحن (تقديري)',
      estimatedShippingNote: 'تقدير مبدئي — يتأكد بعد إسناد المورد، وسنخطرك لو اختلف بشكل ملحوظ',
      shippingSetLater: 'يُحدّد لاحقًا',
```

In the `en` cart block (next to `shipping: 'Shipping'`):

```typescript
      estimatedShipping: 'Shipping (estimated)',
      estimatedShippingNote: 'Initial estimate — finalized after supplier assignment; we will notify you of any big change',
      shippingSetLater: 'Set later',
```

- [ ] **Step 2: Fetch the estimate in checkout.** In `frontend-client/app/checkout/page.tsx` add state + effect after the existing section-loading effect (~line 119):

```typescript
  const [shippingEstimate, setShippingEstimate] = useState<number | null>(null);

  // Estimated shipping for the selected destination (case 7 transparency)
  useEffect(() => {
    if (!formData.destinationSectionId || items.length === 0) {
      setShippingEstimate(null);
      return;
    }
    let cancelled = false;
    apiClient
      .estimateOrderShippingCost({
        items: items.map((ci) => ({ itemId: ci.item.id, quantity: ci.quantity })),
        destinationSectionId: formData.destinationSectionId,
      })
      .then((res) => {
        if (!cancelled) setShippingEstimate(typeof res?.cost === "number" ? res.cost : null);
      })
      .catch(() => {
        if (!cancelled) setShippingEstimate(null);
      });
    return () => {
      cancelled = true;
    };
  }, [formData.destinationSectionId, items]);
```

- [ ] **Step 3: Render it.** Replace the hardcoded shipping row (~line 603-607):

```tsx
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">
                      {shippingEstimate !== null ? t.cart.estimatedShipping : t.cart.shipping}
                    </dt>
                    <dd className={shippingEstimate !== null ? "font-semibold tabular-nums" : "text-muted-foreground"}>
                      {shippingEstimate !== null
                        ? `≈ ${formatCurrency(shippingEstimate)}`
                        : t.cart.shippingSetLater}
                    </dd>
                  </div>
                  {shippingEstimate !== null && (
                    <p className="text-xs text-muted-foreground">{t.cart.estimatedShippingNote}</p>
                  )}
```

Keep the displayed grand total unchanged (shipping is still not part of the order total at creation — the estimate is informational). Check how `formatCurrency` is imported/used in this file and reuse it.

- [ ] **Step 4: Type-check**

Run: `cd frontend-client && npx tsc --noEmit`
Expected: clean (no NEW errors vs. baseline — run baseline first if unsure).

- [ ] **Step 5: Commit**

```bash
git add frontend-client/lib/i18n/translations.ts frontend-client/app/checkout/page.tsx
git commit -m "feat(checkout): show estimated shipping per destination with finalization note"
```

### Task 8: Full verification + docs

- [ ] **Step 1: Backend unit suite**

Run: `cd backend && npx jest --silent 2>&1 | tail -5`
Expected: all suites pass (no regressions).

- [ ] **Step 2: Backend tsc**

Run: `cd backend && npx tsc --noEmit`
Expected: clean.

- [ ] **Step 3: Update `docs/BREAK-THE-SYSTEM-CASES.md`** — NOTE: this file exists only as an untracked file in the MAIN worktree, not in this branch. Do NOT create it here; instead report in the final summary that case-7 status line should flip to «✓ شحن تقديري + تعويض المورد منفذ، تحميل الكنسلة على العميل في فرع fake-order-protection». The user/main session updates the doc.

- [ ] **Step 4: Final commit if anything pending; report branch ready for merge.**
