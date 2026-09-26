# Prepaid Orders (No Cash on Delivery) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every new marketplace order is paid by bank transfer or InstaPay to the platform. The customer pays either the FULL total or, when the admin allows it, a DEPOSIT percent with the balance in cash at delivery. The platform bank details gain a validated InstaPay payment link, shown as a button and a QR code.

**Architecture:** `order_deposit_enabled` and `order_deposit_percent` become the only payment policy. The COD cap is deleted. A new `PaymentOptionsService` in `SettingsModule` exposes that policy plus the bank details, through `GET /public/payment-options`. Checkout and Part B's bots both read it. A small pure module, `orders/order-payment.util.ts`, answers "who collects cash at the door, and how much". Dues reports, delivery → PAID and customer copy all use it. The real dues accrual (`CommissionService.accrueSubOrderInTx` → `computePlatformDues()` → `computeSupplierView().depositHeldByPlatform`) already nets a confirmed deposit share. It is reused, not rewritten.

**Tech Stack:** NestJS 10 + Prisma 5 (MySQL), Jest (unit + e2e on real MySQL :3307), Next.js 16 / React 19 (frontend-client uses vitest; frontend-admin uses `tsx --test`), `qrcode.react` 4.2.0 (new, pinned).

**Spec:** `docs/superpowers/specs/2026-09-26-prepaid-orders-and-bot-knowledge-design.md`. This plan implements **only "Part A — No cash on delivery"**, including "InstaPay payment link + QR". Part B is a separate plan.

---

## Interfaces exported for Part B

Part B (the bots) consumes exactly these. Task 1 and Task 2 create them, and nothing later renames them.

1. **`PaymentOptionsService.getPaymentOptions(): Promise<PaymentOptions>`**
   - File: `backend/src/settings/payment-options.service.ts`
   - It is `@Injectable()`, provided and **exported** by `SettingsModule` (`backend/src/settings/settings.module.ts`). To use it, Part B's module adds `SettingsModule` to `imports`.

   ```ts
   export interface PaymentOptions {
     /** True when customers may pay a deposit instead of the full total. */
     depositEnabled: boolean;
     /** Fraction of the order total, e.g. 0.25. Clamped to (0, 0.99]. 0 when depositEnabled is false. */
     depositPercent: number;
     /** Platform bank / InstaPay details, or null when no admin has filled them in. */
     bank: PlatformBankDetails | null;
   }
   ```

   `PlatformBankDetails` (in `backend/src/common/platform-settings.util.ts`) after Task 1:

   ```ts
   export interface PlatformBankDetails {
     bankName: string; accountName: string; accountNumber: string; iban: string;
     instapay: string;        // handle, e.g. "montra@instapay"
     instapayLink: string;    // "" or an https link that passed isValidInstapayLink
     notes: string;
     isConfigured: boolean;
   }
   ```

2. **`isValidInstapayLink(url: string): boolean`**, exported from `backend/src/common/platform-settings.util.ts`.
   - It accepts only `https:` URLs with host `ipn.eg` or a subdomain of `instapay.com.eg`.
   - It rejects credentials, custom ports, look-alike hosts, other schemes and anything over 500 characters.

The public HTTP mirror is `GET /api/v1/public/payment-options`. It is anonymous and returns the same `PaymentOptions` JSON.

---

## Global Constraints

- **No COD for new orders.** `paymentMethod` accepts `BANK_TRANSFER` only. COD, or anything else, gets a 400 with an Arabic message.
- **`bankTransferAmount` is required:** `FULL | DEPOSIT`.
- **FULL:** `depositPercent = 1`, amount = total, `DepositStatus.PENDING`.
- **DEPOSIT:** allowed only when `order_deposit_enabled = 1`. The percent comes from `order_deposit_percent`, clamped to (0, 0.99]. The status is PENDING. It applies to **any** order size.
- **Deposit disabled means FULL only.** A DEPOSIT request then gets a 400 whose Arabic message says the deposit is closed and asks for full payment.
- **The balance of a DEPOSIT order is cash at delivery,** collected by the courier/supplier. Dues logic treats DEPOSIT orders like "supplier collected cash". Every dues amount still goes through `computePlatformDues()`.
- **DEPOSIT orders become `PAID` on delivery** of their last live sub-order.
- **Customer trust auto-block stays unchanged.** Keep `applyCustomerTrustEvent`, and keep the BLOCKED check at the top of `create()`.
- **The COD cap settings are deleted:** `cod_cap_base_egp`, `cod_cap_increment_egp`, `cod_cap_max_egp`, together with their DTO fields, admin reads/upserts and UI.
- **`CASH_ON_DELIVERY` stays in the Prisma enum.** There is no migration and no backfill, because pre-launch data is disposable. Historical COD rows must keep working wherever code reads them.
- **Cabin orders and project orders are out of scope.** The only cabin change is the hard-coded label at `cabin-orders.service.ts:180`, which becomes `BANK_TRANSFER`.
- **Customers never see supplier identity.** Add no supplier name, companyName or traderId to any customer payload.
- **All customer-facing Arabic copy is Egyptian professional Arabic,** matching the existing tone (for example «هنأكد الطلب»).
- **InstaPay link:** `https:` only. The host must be `ipn.eg` or `*.instapay.com.eg`. An invalid link is rejected on admin save (400) and dropped (`""`) on read.
- **`qrcode.react` is pinned to the exact version `4.2.0`** (`--save-exact`) in both `frontend-client` and `frontend-admin`.
- **Git:** other sessions edit this worktree. Never `git add -A` or `git add .`; stage explicit paths only. Every commit message ends with the trailer line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Owner decisions made during plan review:**
  - **`GET /public/payment-options` is anonymous.** The bank account and InstaPay link are meant to be public, and the bot needs them for signed-out WhatsApp users.
  - **A price that changes after a FULL payment is confirmed is handled by the admin by hand.** This plan adds no automatic settlement; it stays as follow-up work.
- **Suite status:** the backend unit suite (`cd backend && npx jest`) must be green after every task. The e2e suite is **expected to be red from Task 4 until Task 8** lands, because COD orders are refused. Do not "fix" e2e specs early by weakening the API.

## Review Focus

These are the five highest-risk conditions that the spec implies but does not spell out. Each line names the task that pins it with a test.

1. **The admin switches deposits off while a customer is on checkout with DEPOSIT selected.** The server must refuse with a readable Arabic 400, and the checkout toast must show it. No order may be created at a stale percent. *(Tested in Task 4 unit and Task 8 e2e `turning deposits off refuses DEPOSIT but still takes FULL`.)*
2. **`order_deposit_percent` is misconfigured through the raw system-settings endpoint** (≥ 1, 0, negative, non-numeric). A DEPOSIT order must never reach `depositPercent >= 1`, because `settleDeposit` would mark it PAID on confirm. A value of 0 or below means "deposit disabled", never a 0-amount hold. *(Tested in Task 1 `getOrderDepositPolicy` and Task 4 `clamps…`.)*
3. **The `platform_bank_details` row is tampered with** (`javascript:`, `http:`, `https://ipn.eg.evil.com`, `https://ipn.eg@evil.com`, port). The link must be dropped on read and never rendered as a button or QR, in both the backend and the frontend guard. *(Tested in Task 1, Task 2 e2e, and Task 11/Task 12 unit.)*
4. **A DEPOSIT order reads `paymentStatus = PAID` after delivery.** The supplier must still be told to collect the balance, and a late or retried accrual must not credit the supplier with the whole order as "held by the platform". *(Tested in Task 6 `computeSupplierView` and Task 9 e2e.)*
5. **Shipping is re-priced after the customer has paid** (assignment re-pricing, or finalising the shipment size). The "what you pay at the door" copy must show `total − confirmed deposit` for a DEPOSIT order, and show nothing for a FULL order that is already PAID. *(Tested in Task 7 `shipping-finalization.spec.ts` and `assignment-repricing.spec.ts`.)*

---

## Commands reference

These are used in the steps below.

- **Backend unit, one file:** `cd backend && npx jest src/path/file.spec.ts`
- **Backend unit, all:** `cd backend && npx jest`
- **Backend typecheck:** `cd backend && npx tsc --noEmit -p tsconfig.json`
- **E2E DB up** (Docker MySQL 8 on port 3307, database `montra_test_cov`, config in `backend/.env.test`): `cd backend && npm run test:db:up`
- **E2E, one file:** `cd backend && npx jest --config ./test/jest-e2e.json test/e2e/<name>.e2e-spec.ts`
- **E2E, full serial** (the source of truth; do not run filters in parallel): `cd backend && npm run test:e2e`
- **frontend-client:**
  - unit: `cd frontend-client && npx vitest run lib/payments`
  - types: `cd frontend-client && npx tsc --noEmit`
  - lint: `cd frontend-client && npm run lint`
- **frontend-admin:**
  - unit: `cd frontend-admin && npx tsx --test lib/settings/__tests__/payment-rules.test.ts`
  - types: `cd frontend-admin && npx tsc --noEmit`

## File map

| File | Responsibility |
|---|---|
| `backend/src/common/platform-settings.util.ts` | `isValidInstapayLink`, `instapayLink` field, `getOrderDepositPolicy`; COD cap keys deleted |
| `backend/src/settings/payment-options.service.ts` (new) | `PaymentOptionsService.getPaymentOptions()`, used by Part B |
| `backend/src/settings/public-payment-options.controller.ts` (new) | `GET /public/payment-options` |
| `backend/src/orders/order-payment.util.ts` (new) | `collectsCashOnDelivery`, `COLLECTS_CASH_ORDER_WHERE`, `settlesOnDelivery`, `amountDueOnDelivery`, `ORDER_PAYMENT_SELECT` |
| `backend/src/common/payment-method-label.ts` | `orderPaymentLabelAr` (FULL / DEPOSIT labels) |
| `backend/src/orders/dto/create-order.dto.ts`, `orders.service.ts` | BANK_TRANSFER only, FULL/DEPOSIT hold, new copy |
| `backend/src/admin/admin.service.ts`, `admin/dto/update-pricing-settings.dto.ts` | COD cap removed |
| `backend/src/sub-orders/sub-orders.service.ts`, `supplier-view.util.ts`, `commissions/commission.service.ts` | delivery → PAID for balance orders, supplier view after PAID |
| `backend/src/payments/financial.service.ts` | COD filters → `COLLECTS_CASH_ORDER_WHERE` / `collectsCashOnDelivery` |
| `backend/src/orders/deposit-hold-expiry-cron.service.ts`, `notifications/notifications.service.ts`, `payments/invoice.service.ts`, `sub-orders/order-details.service.ts`, `cabin/cabin-orders.service.ts` | copy and labels |
| `backend/test/helpers/orders.helper.ts` (new) | `postOrder`, `confirmOrderPayment`, `placeConfirmedOrder` |
| `backend/test/e2e/prepaid-orders.e2e-spec.ts` (new) | full DEPOSIT and FULL cycle |
| `frontend-admin/lib/settings/payment-rules.ts` (new) + test | link check, deposit example |
| `frontend-admin/components/settings/OrderDepositRulesCard.tsx`, `tabs/SystemTab.tsx`, `app/dashboard/settings/page.tsx`, `lib/api/client.ts` | «طريقة الدفع» card, InstaPay link + QR |
| `frontend-client/lib/payments/instapay.ts`, `lib/payments/payment-options.ts` (new) + tests | link check, amounts, labels |
| `frontend-client/components/payments/InstapayPayBox.tsx` (new) | button, QR and copy |
| `frontend-client/app/checkout/page.tsx`, `app/orders/[id]/page.tsx`, `components/orders/OrderPaymentReceiptCard.tsx`, `components/cabin/CabinDepositCard.tsx`, `components/wallet/WalletTopUpCard.tsx`, `components/services/booking/PaymentDetailsCard.tsx`, `lib/api/client.ts`, `lib/types/index.ts`, `lib/cabin/types.ts` | customer UI |
| `frontend-client/lib/i18n/translations.ts`, `app/terms/*`, `components/how-it-works/AfterYouOrder.tsx`, `components/shared/ValuePillars.tsx`, `docs/MARKETING_PILLARS.md`, `BUSINESS_OVERVIEW.html` | copy |

---

### Task 1: InstaPay link validation and order-deposit policy (backend foundations)

**Files:**
- Modify: `backend/src/common/platform-settings.util.ts`
- Modify: `backend/src/common/platform-bank-details.spec.ts`
- Create: `backend/src/common/order-deposit-policy.spec.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - `isValidInstapayLink(url: string): boolean`
  - `PlatformBankDetails.instapayLink: string`
  - `PLATFORM_BANK_FIELDS` now includes `"instapayLink"`
  - `MAX_ORDER_DEPOSIT_PERCENT = 0.99`
  - `interface OrderDepositPolicy { enabled: boolean; percent: number; configuredPercent: number }`
  - `getOrderDepositPolicy(prisma: PrismaService): Promise<OrderDepositPolicy>`

- [ ] **Step 1: Write the failing tests for the InstaPay link.** Append to `backend/src/common/platform-bank-details.spec.ts` (inside the file, after the last `describe`):

```ts
import { isValidInstapayLink } from "./platform-settings.util";

describe("isValidInstapayLink", () => {
  it.each([
    "https://ipn.eg/S/montra/instapay/AbC123",
    "https://IPN.EG/S/montra/instapay/AbC123",
    "https://pay.instapay.com.eg/montra",
    "  https://ipn.eg/S/montra/instapay/AbC123  ",
  ])("accepts %s", (url) => {
    expect(isValidInstapayLink(url)).toBe(true);
  });

  it.each([
    "",
    "http://ipn.eg/S/montra/instapay/AbC123",
    "javascript:alert(1)",
    "data:text/html,hi",
    "https://ipn.eg.evil.com/S/x",
    "https://evil.com/?u=https://ipn.eg/S/x",
    "https://ipn.eg@evil.com/S/x",
    "https://user:pw@ipn.eg/S/x",
    "https://ipn.eg:8443/S/x",
    "https://instapay.com.eg.evil.com/x",
    "https://notinstapay.com.eg/x",
    "ipn.eg/S/x",
    `https://ipn.eg/${"a".repeat(600)}`,
  ])("rejects %s", (url) => {
    expect(isValidInstapayLink(url)).toBe(false);
  });

  it("rejects non-strings without throwing", () => {
    expect(isValidInstapayLink(undefined as any)).toBe(false);
    expect(isValidInstapayLink(42 as any)).toBe(false);
  });
});
```

In the same file:

- Add `instapayLink: ""` to the object the existing test `"stores a normalised record, not the admin's raw typing"` expects. Its `toEqual({...})` gains `instapayLink: "",` after `instapay: "",`.
- Add these tests inside the existing `describe("validatePlatformBankDetailsValue", …)`:

```ts
    it("stores a valid InstaPay link", () => {
      const stored = JSON.parse(
        validatePlatformBankDetailsValue(
          JSON.stringify({ ...full, instapayLink: "https://ipn.eg/S/montra/instapay/AbC123" }),
        ),
      );
      expect(stored.instapayLink).toBe("https://ipn.eg/S/montra/instapay/AbC123");
    });

    it("refuses a link that is not an https InstaPay link", () => {
      for (const bad of ["http://ipn.eg/S/x", "javascript:alert(1)", "https://ipn.eg.evil.com/x"]) {
        expect(() =>
          validatePlatformBankDetailsValue(JSON.stringify({ ...full, instapayLink: bad })),
        ).toThrow(/إنستاباي/);
      }
    });
```

Add these tests inside the existing `describe("normalizePlatformBankDetails", …)`:

```ts
    it("drops a tampered InstaPay link on read instead of serving it", () => {
      const details = normalizePlatformBankDetails({ ...full, instapayLink: "javascript:alert(1)" })!;
      expect(details.instapayLink).toBe("");
      expect(details.isConfigured).toBe(true);
    });

    it("keeps a valid InstaPay link", () => {
      const details = normalizePlatformBankDetails({
        ...full,
        instapayLink: "https://ipn.eg/S/montra/instapay/AbC123",
      })!;
      expect(details.instapayLink).toBe("https://ipn.eg/S/montra/instapay/AbC123");
    });
```

- [ ] **Step 2: Write the failing tests for the deposit policy.** Create `backend/src/common/order-deposit-policy.spec.ts`:

```ts
import { getOrderDepositPolicy, MAX_ORDER_DEPOSIT_PERCENT } from "./platform-settings.util";

/**
 * The only payment policy left once COD is gone: may a customer pay a deposit,
 * and how much. settleDeposit reads depositPercent >= 1 as "paid in full", so
 * a partial deposit must never reach 1 whatever an admin typed.
 */
describe("getOrderDepositPolicy", () => {
  const prismaWith = (rows: Array<{ key: string; value: string }>) =>
    ({ systemSetting: { findMany: jest.fn().mockResolvedValue(rows) } }) as any;

  it("defaults to deposits on at 25%", async () => {
    expect(await getOrderDepositPolicy(prismaWith([]))).toEqual({
      enabled: true,
      percent: 0.25,
      configuredPercent: 0.25,
    });
  });

  it("is disabled when the switch is off, whatever the percent", async () => {
    const policy = await getOrderDepositPolicy(
      prismaWith([
        { key: "order_deposit_enabled", value: "0" },
        { key: "order_deposit_percent", value: "0.3" },
      ]),
    );
    expect(policy).toEqual({ enabled: false, percent: 0, configuredPercent: 0.3 });
  });

  it.each(["0", "-0.2", "abc"])("treats a percent of %s as disabled, never a 0-amount hold", async (value) => {
    const policy = await getOrderDepositPolicy(prismaWith([{ key: "order_deposit_percent", value }]));
    if (value === "abc") {
      // Unparseable falls back to the 25% default.
      expect(policy.enabled).toBe(true);
      expect(policy.percent).toBe(0.25);
    } else {
      expect(policy.enabled).toBe(false);
      expect(policy.percent).toBe(0);
    }
  });

  it.each(["1", "1.5"])("clamps a misconfigured percent of %s below 1", async (value) => {
    const policy = await getOrderDepositPolicy(prismaWith([{ key: "order_deposit_percent", value }]));
    expect(policy.enabled).toBe(true);
    expect(policy.percent).toBe(MAX_ORDER_DEPOSIT_PERCENT);
    expect(policy.configuredPercent).toBe(Number(value));
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail.**

Run: `cd backend && npx jest src/common/platform-bank-details.spec.ts src/common/order-deposit-policy.spec.ts`
Expected: FAIL. `isValidInstapayLink`, `getOrderDepositPolicy` and `MAX_ORDER_DEPOSIT_PERCENT` are not exported, and `instapayLink` is missing from the normalised record.

- [ ] **Step 4: Implement the changes in `backend/src/common/platform-settings.util.ts`.**

(a) Replace the `ORDER_DEPOSIT_ENABLED` and `ORDER_DEPOSIT_PERCENT` doc comments in `POLICY_KEYS`. **Leave the three `COD_CAP_*` keys in place for now**; Task 5 deletes them.

```ts
  /** 1 = a customer may pay a deposit instead of the whole total; 0 = full transfer only. */
  ORDER_DEPOSIT_ENABLED: "order_deposit_enabled",
```
```ts
  /** Deposit fraction of the order total when the customer picks DEPOSIT, e.g. 0.25 = 25%. */
  ORDER_DEPOSIT_PERCENT: "order_deposit_percent",
```

Also update the `PLATFORM_BANK_DETAILS` comment line `{ bankName, accountName, accountNumber, iban, instapay, notes }` to `{ bankName, accountName, accountNumber, iban, instapay, instapayLink, notes }`.

(b) In `interface PlatformBankDetails`, add after `instapay: string;`:

```ts
  /**
   * InstaPay payment link (https://ipn.eg/S/<alias>/instapay/<code>). Rendered
   * as a "pay now" button and a QR code, so it is "" unless it passed
   * isValidInstapayLink.
   */
  instapayLink: string;
```

(c) Replace `PLATFORM_BANK_FIELDS` with:

```ts
export const PLATFORM_BANK_FIELDS = [
  "bankName",
  "accountName",
  "accountNumber",
  "iban",
  "instapay",
  "instapayLink",
  "notes",
] as const;
```

(d) Add this block directly above `normalizePlatformBankDetails`:

```ts
// ───────────────────────── InstaPay payment link ─────────────────────────

const INSTAPAY_LINK_HOST = "ipn.eg";
const INSTAPAY_DOMAIN_SUFFIX = ".instapay.com.eg";
const INSTAPAY_LINK_MAX_LENGTH = 500;

/**
 * True only for an https InstaPay payment link such as
 * https://ipn.eg/S/montra/instapay/AbC123. Every "pay us" screen turns this
 * setting into a button and a QR code, so a tampered row must never become a
 * phishing link: http, javascript:, credentials in the URL, custom ports and
 * look-alike hosts (ipn.eg.evil.com) are all refused.
 */
export function isValidInstapayLink(url: string): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed === "" || trimmed.length > INSTAPAY_LINK_MAX_LENGTH) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password || parsed.port) return false;
  const host = parsed.hostname.toLowerCase();
  return host === INSTAPAY_LINK_HOST || host.endsWith(INSTAPAY_DOMAIN_SUFFIX);
}
```

(e) In `normalizePlatformBankDetails`, replace the loop body:

```ts
  for (const field of PLATFORM_BANK_FIELDS) {
    let value = asTrimmedString(source[field]);
    // A stored link that is not a real InstaPay link is dropped on read, so a
    // tampered row can never reach a customer as a "pay now" button.
    if (field === "instapayLink" && value !== "" && !isValidInstapayLink(value)) value = "";
    details[field] = value;
    if (value !== "") anyFilled = true;
  }
```

(f) In `validatePlatformBankDetailsValue`, add this directly after the `for (const key of Object.keys(source)) { … }` loop and before `const normalized = …`:

```ts
  const link = asTrimmedString(source.instapayLink);
  if (link !== "" && !isValidInstapayLink(link)) {
    throw new Error("رابط إنستاباي لازم يكون رابط https من ipn.eg أو instapay.com.eg");
  }
```

(g) Add at the end of the file, before `effectiveCreditLimit`:

```ts
// ───────────────────────── Order deposit policy ─────────────────────────

/** A partial deposit never reaches 100%: settleDeposit reads depositPercent >= 1 as "paid in full". */
export const MAX_ORDER_DEPOSIT_PERCENT = 0.99;

export interface OrderDepositPolicy {
  /** True when a customer may pay a deposit instead of the whole total. */
  enabled: boolean;
  /** Fraction of the order total, clamped to (0, 0.99]. 0 when disabled. */
  percent: number;
  /** The raw stored value, so a caller can log a misconfiguration. */
  configuredPercent: number;
}

/**
 * The single payment policy for marketplace orders (no cash on delivery):
 * FULL transfer is always allowed; DEPOSIT only when the admin switched it on
 * with a positive percent. Read by checkout (OrdersService) and by
 * PaymentOptionsService, so the storefront and the bots can never disagree.
 */
export async function getOrderDepositPolicy(prisma: PrismaService): Promise<OrderDepositPolicy> {
  const settings = await getNumericSettings(prisma, [
    POLICY_KEYS.ORDER_DEPOSIT_ENABLED,
    POLICY_KEYS.ORDER_DEPOSIT_PERCENT,
  ]);
  const configuredPercent = settings[POLICY_KEYS.ORDER_DEPOSIT_PERCENT];
  const enabled = settings[POLICY_KEYS.ORDER_DEPOSIT_ENABLED] === 1 && configuredPercent > 0;
  return {
    enabled,
    percent: enabled ? Math.min(configuredPercent, MAX_ORDER_DEPOSIT_PERCENT) : 0,
    configuredPercent,
  };
}
```

- [ ] **Step 5: Run the tests to verify they pass.**

Run: `cd backend && npx jest src/common/platform-bank-details.spec.ts src/common/order-deposit-policy.spec.ts`
Expected: PASS.

- [ ] **Step 6: Run the full unit suite and the typecheck.**

Run: `cd backend && npx jest && npx tsc --noEmit -p tsconfig.json`
Expected: PASS. `details[field] = value` still compiles, because every field is a string.

- [ ] **Step 7: Commit.**

```bash
git add backend/src/common/platform-settings.util.ts backend/src/common/platform-bank-details.spec.ts backend/src/common/order-deposit-policy.spec.ts
git commit -m "feat(payments): validated InstaPay link and a single order-deposit policy

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: PaymentOptionsService and `GET /public/payment-options`

**Files:**
- Create: `backend/src/settings/payment-options.service.ts`
- Create: `backend/src/settings/public-payment-options.controller.ts`
- Create: `backend/src/settings/payment-options.service.spec.ts`
- Modify: `backend/src/settings/settings.module.ts`
- Modify: `backend/test/e2e/platform-payment-details.e2e-spec.ts`

**Interfaces:**
- Consumes: `getOrderDepositPolicy`, `getPlatformBankDetails` and `PlatformBankDetails` from Task 1.
- Produces:
  - `PaymentOptionsService.getPaymentOptions(): Promise<PaymentOptions>` and `interface PaymentOptions`, both exported from `payment-options.service.ts`
  - `SettingsModule` exports `PaymentOptionsService`
  - `GET /api/v1/public/payment-options` (anonymous)

- [ ] **Step 1: Write the failing unit test.** Create `backend/src/settings/payment-options.service.spec.ts`:

```ts
import { PaymentOptionsService } from "./payment-options.service";

describe("PaymentOptionsService", () => {
  const bank = {
    bankName: "بنك مصر",
    accountName: "Montra Lift",
    accountNumber: "1234567890",
    iban: "",
    instapay: "montra@instapay",
    instapayLink: "https://ipn.eg/S/montra/instapay/AbC123",
    notes: "",
  };

  const serviceWith = (numeric: Array<{ key: string; value: string }>, bankRow: unknown) => {
    const prisma = {
      systemSetting: {
        findMany: jest.fn().mockResolvedValue(numeric),
        findUnique: jest
          .fn()
          .mockResolvedValue(bankRow === null ? null : { key: "platform_bank_details", value: JSON.stringify(bankRow) }),
      },
    } as any;
    return new PaymentOptionsService(prisma);
  };

  it("reports deposit on with the percent and the bank incl. the InstaPay link", async () => {
    const options = await serviceWith([], bank).getPaymentOptions();
    expect(options).toEqual({
      depositEnabled: true,
      depositPercent: 0.25,
      bank: { ...bank, isConfigured: true },
    });
  });

  it("reports FULL only when deposits are switched off", async () => {
    const options = await serviceWith([{ key: "order_deposit_enabled", value: "0" }], bank).getPaymentOptions();
    expect(options.depositEnabled).toBe(false);
    expect(options.depositPercent).toBe(0);
  });

  it("returns bank null while no admin has configured the account", async () => {
    const options = await serviceWith([], null).getPaymentOptions();
    expect(options.bank).toBeNull();
  });

  it("never serves a tampered InstaPay link", async () => {
    const options = await serviceWith([], { ...bank, instapayLink: "javascript:alert(1)" }).getPaymentOptions();
    expect(options.bank?.instapayLink).toBe("");
  });
});
```

- [ ] **Step 2: Run it to verify it fails.**

Run: `cd backend && npx jest src/settings/payment-options.service.spec.ts`
Expected: FAIL with "Cannot find module './payment-options.service'".

- [ ] **Step 3: Implement the service, the controller and the module wiring.**

Create `backend/src/settings/payment-options.service.ts`:

```ts
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  PlatformBankDetails,
  getOrderDepositPolicy,
  getPlatformBankDetails,
} from "../common/platform-settings.util";

/** How a customer can pay a marketplace order. There is no cash on delivery. */
export interface PaymentOptions {
  /** True when customers may pay a deposit instead of the full total. */
  depositEnabled: boolean;
  /** Fraction of the order total, e.g. 0.25. Clamped to (0, 0.99]; 0 when disabled. */
  depositPercent: number;
  /** Platform bank / InstaPay details, or null when no admin has filled them in. */
  bank: PlatformBankDetails | null;
}

/**
 * One read of the payment rules for everyone who explains them: the checkout
 * page (via GET /public/payment-options) and the chat/WhatsApp bots. Keeping
 * it in one place means a bot can never promise a deposit checkout refuses.
 */
@Injectable()
export class PaymentOptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async getPaymentOptions(): Promise<PaymentOptions> {
    const [policy, bank] = await Promise.all([
      getOrderDepositPolicy(this.prisma),
      getPlatformBankDetails(this.prisma),
    ]);
    return { depositEnabled: policy.enabled, depositPercent: policy.percent, bank };
  }
}
```

Create `backend/src/settings/public-payment-options.controller.ts`:

```ts
import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { PaymentOptions, PaymentOptionsService } from "./payment-options.service";

/**
 * Anonymous by design: checkout shows the FULL/DEPOSIT choice before login is
 * re-checked, and the bots answer "how do I pay?" for guests. It exposes the
 * same bank account the "pay us" screens already show.
 */
@ApiTags("public")
@Controller("public/payment-options")
export class PublicPaymentOptionsController {
  constructor(private readonly paymentOptions: PaymentOptionsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: "How customers pay: full transfer, optional deposit percent, platform bank/InstaPay details" })
  getPaymentOptions(): Promise<PaymentOptions> {
    return this.paymentOptions.getPaymentOptions();
  }
}
```

Replace `backend/src/settings/settings.module.ts` with:

```ts
import { Module } from "@nestjs/common";
import { PrismaService } from "src/prisma/prisma.service";
import { SettingsService } from "./settings.service";
import { SettingsController } from "./settings.controller";
import { SettingsFacadeService } from "./settings-facade.service";
import { AdminSettingsController } from "./admin-settings.controller";
import { SiteConfigController } from "./site-config.controller";
import { PlatformPaymentDetailsController } from "./platform-payment-details.controller";
import { PaymentOptionsService } from "./payment-options.service";
import { PublicPaymentOptionsController } from "./public-payment-options.controller";

@Module({
  controllers: [
    SettingsController,
    AdminSettingsController,
    SiteConfigController,
    PlatformPaymentDetailsController,
    PublicPaymentOptionsController,
  ],
  providers: [PrismaService, SettingsService, SettingsFacadeService, PaymentOptionsService],
  exports: [SettingsService, SettingsFacadeService, PaymentOptionsService],
})
export class SettingsModule {}
```

- [ ] **Step 4: Run the unit test to verify it passes.**

Run: `cd backend && npx jest src/settings/payment-options.service.spec.ts`
Expected: PASS.

- [ ] **Step 5: Add the e2e coverage.** Append inside the `describe('Platform payment details (e2e)', …)` in `backend/test/e2e/platform-payment-details.e2e-spec.ts`:

```ts
  describe('GET /public/payment-options', () => {
    const LINK = 'https://ipn.eg/S/montra/instapay/AbC123';
    const account = {
      bankName: 'بنك مصر',
      accountName: 'Montra Lift',
      accountNumber: '1234567890',
      instapay: 'montra@instapay',
    };

    afterEach(async () => {
      await prisma.systemSetting.deleteMany({
        where: { key: { in: ['order_deposit_enabled', 'order_deposit_percent'] } },
      });
    });

    it('is anonymous and reports the defaults with no bank yet', async () => {
      const res = await http().get(`${P}/public/payment-options`).expect(200);
      expect(res.body).toEqual({ depositEnabled: true, depositPercent: 0.25, bank: null });
    });

    it('carries a valid InstaPay link through admin save → public read', async () => {
      await save({ ...account, instapayLink: LINK }).expect(200);
      const res = await http().get(`${P}/public/payment-options`).expect(200);
      expect(res.body.bank).toMatchObject({ ...account, instapayLink: LINK, isConfigured: true });
      const auth_ = await read(customer).expect(200);
      expect(auth_.body.instapayLink).toBe(LINK);
    });

    it('refuses to save a link that is not an https InstaPay link', async () => {
      for (const bad of ['http://ipn.eg/S/x', 'javascript:alert(1)', 'https://ipn.eg.evil.com/x']) {
        const res = await save({ ...account, instapayLink: bad });
        expect(res.status).toBe(400);
      }
    });

    it('drops a link tampered with directly in the database', async () => {
      await prisma.systemSetting.create({
        data: { key: KEY, value: JSON.stringify({ ...account, instapayLink: 'javascript:alert(1)' }) },
      });
      const res = await http().get(`${P}/public/payment-options`).expect(200);
      expect(res.body.bank.instapayLink).toBe('');
    });

    it('reports FULL only when an admin switched deposits off', async () => {
      await prisma.systemSetting.create({ data: { key: 'order_deposit_enabled', value: '0' } });
      const res = await http().get(`${P}/public/payment-options`).expect(200);
      expect(res.body).toMatchObject({ depositEnabled: false, depositPercent: 0 });
    });
  });
```

- [ ] **Step 6: Run the e2e file.**

Run: `cd backend && npm run test:db:up && npx jest --config ./test/jest-e2e.json test/e2e/platform-payment-details.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 7: Commit.**

```bash
git add backend/src/settings/payment-options.service.ts backend/src/settings/public-payment-options.controller.ts backend/src/settings/payment-options.service.spec.ts backend/src/settings/settings.module.ts backend/test/e2e/platform-payment-details.e2e-spec.ts
git commit -m "feat(payments): PaymentOptionsService and public payment-options endpoint

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Order payment rules helper and FULL/DEPOSIT labels

**Files:**
- Create: `backend/src/orders/order-payment.util.ts`
- Create: `backend/src/orders/order-payment.util.spec.ts`
- Modify: `backend/src/common/payment-method-label.ts`
- Create: `backend/src/common/payment-method-label.spec.ts`

**Interfaces:**
- Produces, all from `order-payment.util.ts`:
  - `interface OrderPaymentFields { paymentMethod: string | null | undefined; depositPercent?: DecimalLike | null; depositStatus?: string | null; depositAmount?: DecimalLike | null; paymentStatus?: string | null; total?: DecimalLike | null }`
  - `ORDER_PAYMENT_SELECT` (Prisma select for those six fields)
  - `collectsCashOnDelivery(order: Pick<OrderPaymentFields, "paymentMethod" | "depositPercent">): boolean`
  - `COLLECTS_CASH_ORDER_WHERE: Prisma.OrderWhereInput`
  - `settlesOnDelivery(order: OrderPaymentFields): boolean`
  - `amountDueOnDelivery(order: OrderPaymentFields): Decimal`
- Also produces `orderPaymentLabelAr(order: { paymentMethod: string | null | undefined; depositPercent?: unknown }): string` from `payment-method-label.ts`.

- [ ] **Step 1: Write the failing tests.** Create `backend/src/orders/order-payment.util.spec.ts`:

```ts
import {
  COLLECTS_CASH_ORDER_WHERE,
  amountDueOnDelivery,
  collectsCashOnDelivery,
  settlesOnDelivery,
} from "./order-payment.util";

describe("collectsCashOnDelivery", () => {
  it("is true for a historical COD order", () => {
    expect(collectsCashOnDelivery({ paymentMethod: "CASH_ON_DELIVERY" })).toBe(true);
  });
  it("is true for a bank-transfer DEPOSIT order (balance collected at the door)", () => {
    expect(collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 0.25 })).toBe(true);
    expect(collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: "0.2500" })).toBe(true);
  });
  it("is false for a FULL bank transfer", () => {
    expect(collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 1 })).toBe(false);
  });
  it("is false for a bank transfer with no recorded percent and for gateway methods", () => {
    expect(collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 0 })).toBe(false);
    expect(collectsCashOnDelivery({ paymentMethod: "CARD" })).toBe(false);
    expect(collectsCashOnDelivery({ paymentMethod: null })).toBe(false);
  });
  it("has a Prisma filter that says the same thing", () => {
    expect(COLLECTS_CASH_ORDER_WHERE).toEqual({
      OR: [
        { paymentMethod: "CASH_ON_DELIVERY" },
        { paymentMethod: "BANK_TRANSFER", depositPercent: { gt: 0, lt: 1 } },
      ],
    });
  });
});

describe("settlesOnDelivery", () => {
  it("settles a confirmed DEPOSIT order on delivery", () => {
    expect(
      settlesOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "CONFIRMED", paymentStatus: "PENDING" }),
    ).toBe(true);
  });
  it("settles a historical COD order on delivery", () => {
    expect(settlesOnDelivery({ paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "PENDING" })).toBe(true);
  });
  it("settles a waived FULL order on delivery (the courier collected it)", () => {
    expect(
      settlesOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "WAIVED", paymentStatus: "PENDING" }),
    ).toBe(true);
  });
  it("leaves an already-paid order alone", () => {
    expect(
      settlesOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED", paymentStatus: "PAID" }),
    ).toBe(false);
  });
});

describe("amountDueOnDelivery", () => {
  it("is total minus the confirmed deposit for a DEPOSIT order", () => {
    expect(
      amountDueOnDelivery({
        paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "CONFIRMED",
        depositAmount: 2500, paymentStatus: "PENDING", total: 10050,
      }).toNumber(),
    ).toBe(7550);
  });
  it("ignores a deposit that has not been confirmed", () => {
    expect(
      amountDueOnDelivery({
        paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "RECEIPT_SUBMITTED",
        depositAmount: 2500, paymentStatus: "PENDING", total: 10000,
      }).toNumber(),
    ).toBe(10000);
  });
  it("is 0 for a FULL order already marked PAID, even if shipping moved the total", () => {
    expect(
      amountDueOnDelivery({
        paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED",
        depositAmount: 10000, paymentStatus: "PAID", total: 10040,
      }).toNumber(),
    ).toBe(0);
  });
  it("is the whole total for a historical COD order", () => {
    expect(amountDueOnDelivery({ paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "PENDING", total: 900 }).toNumber()).toBe(900);
  });
});
```

Create `backend/src/common/payment-method-label.spec.ts`:

```ts
import { orderPaymentLabelAr, paymentMethodLabelAr } from "./payment-method-label";

describe("orderPaymentLabelAr", () => {
  it("names a FULL bank transfer", () => {
    expect(orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: 1 })).toBe("تحويل بنكي — كامل المبلغ");
  });
  it("names a DEPOSIT bank transfer with its percent and the balance at the door", () => {
    expect(orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: "0.2500" })).toBe(
      "تحويل بنكي — عربون 25%، والباقي عند الاستلام",
    );
  });
  it("falls back to the plain method label for historical and unknown methods", () => {
    expect(orderPaymentLabelAr({ paymentMethod: "CASH_ON_DELIVERY" })).toBe(paymentMethodLabelAr("CASH_ON_DELIVERY"));
    expect(orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: 0 })).toBe("تحويل بنكي");
    expect(orderPaymentLabelAr({ paymentMethod: null })).toBe("غير محدد");
  });
});
```

- [ ] **Step 2: Run them to verify they fail.**

Run: `cd backend && npx jest src/orders/order-payment.util.spec.ts src/common/payment-method-label.spec.ts`
Expected: FAIL. The module is not found and `orderPaymentLabelAr` is not exported.

- [ ] **Step 3: Implement.** Create `backend/src/orders/order-payment.util.ts`:

```ts
import { Prisma } from "@prisma/client";
import { Decimal, DecimalLike, round2, toDecimal } from "../common/money.util";

/**
 * Who hands over cash at the door, and how much. There is no cash on delivery
 * for new orders, but a DEPOSIT order's balance is still collected by the
 * courier/supplier, exactly like a historical COD order. Every place that used
 * to test `paymentMethod === "CASH_ON_DELIVERY"` for "the supplier collected
 * cash" asks these helpers instead.
 */
export interface OrderPaymentFields {
  paymentMethod: string | null | undefined;
  depositPercent?: DecimalLike | null;
  depositStatus?: string | null;
  depositAmount?: DecimalLike | null;
  paymentStatus?: string | null;
  total?: DecimalLike | null;
}

/** Prisma select for OrderPaymentFields. */
export const ORDER_PAYMENT_SELECT = {
  paymentMethod: true,
  depositPercent: true,
  depositStatus: true,
  depositAmount: true,
  paymentStatus: true,
  total: true,
} as const;

const isPartialDeposit = (percent: DecimalLike | null | undefined): boolean => {
  const p = toDecimal(percent ?? 0);
  return p.gt(0) && p.lt(1);
};

/** True when a courier/supplier collects cash from the customer on delivery. */
export function collectsCashOnDelivery(
  order: Pick<OrderPaymentFields, "paymentMethod" | "depositPercent">,
): boolean {
  if (order.paymentMethod === "CASH_ON_DELIVERY") return true;
  return order.paymentMethod === "BANK_TRANSFER" && isPartialDeposit(order.depositPercent);
}

/** collectsCashOnDelivery as a Prisma filter on Order. */
export const COLLECTS_CASH_ORDER_WHERE: Prisma.OrderWhereInput = {
  OR: [
    { paymentMethod: "CASH_ON_DELIVERY" },
    { paymentMethod: "BANK_TRANSFER", depositPercent: { gt: 0, lt: 1 } },
  ],
};

/**
 * True when handing over the last parcel is what completes the payment: a
 * historical COD order, a DEPOSIT order whose balance is paid at the door, or
 * a held order an admin waived (the courier collected the lot).
 */
export function settlesOnDelivery(order: OrderPaymentFields): boolean {
  if (order.paymentStatus === "PAID") return false;
  return collectsCashOnDelivery(order) || order.depositStatus === "WAIVED";
}

/**
 * What the customer still pays at the door: the total minus a CONFIRMED
 * deposit, or nothing for an order already paid by transfer. Mirrors
 * computeSupplierView's amountToCollectFromCustomer at order level.
 */
export function amountDueOnDelivery(order: OrderPaymentFields): Decimal {
  if (order.paymentStatus === "PAID" && !collectsCashOnDelivery(order)) return toDecimal(0);
  const total = toDecimal(order.total ?? 0);
  const held = order.depositStatus === "CONFIRMED" ? toDecimal(order.depositAmount ?? 0) : toDecimal(0);
  return round2(Decimal.max(total.minus(held), 0));
}
```

Append to `backend/src/common/payment-method-label.ts`:

```ts
/**
 * Label for a specific order: a bank transfer says whether it covered the
 * whole order or only a deposit (the balance being cash at the door).
 */
export function orderPaymentLabelAr(order: {
  paymentMethod: string | null | undefined;
  depositPercent?: unknown;
}): string {
  if (order.paymentMethod === 'BANK_TRANSFER') {
    const percent = Number(order.depositPercent ?? 0);
    if (percent >= 1) return 'تحويل بنكي — كامل المبلغ';
    if (percent > 0) return `تحويل بنكي — عربون ${Math.round(percent * 100)}%، والباقي عند الاستلام`;
  }
  return paymentMethodLabelAr(order.paymentMethod);
}
```

- [ ] **Step 4: Run the tests to verify they pass.**

Run: `cd backend && npx jest src/orders/order-payment.util.spec.ts src/common/payment-method-label.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add backend/src/orders/order-payment.util.ts backend/src/orders/order-payment.util.spec.ts backend/src/common/payment-method-label.ts backend/src/common/payment-method-label.spec.ts
git commit -m "feat(orders): shared cash-at-the-door rules and FULL/DEPOSIT labels

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Checkout accepts BANK_TRANSFER only, as FULL or DEPOSIT

**Files:**
- Modify: `backend/src/orders/dto/create-order.dto.ts`
- Modify: `backend/src/orders/orders.service.ts`:
  - imports (top)
  - `create()`, just after the BLOCKED check (~line 86)
  - the payment block (~322-343)
  - `notifyDepositRequired` call (~558)
  - return (~601-621)
  - `resolvePaymentHold` / `resolveDepositRequirement` (~632-722)
  - `notifyDepositRequired` (~725-765)
- Modify: `backend/src/orders/orders.service.spec.ts`, the describes `"OrdersService.create — fake-order protection"` and `"bank transfer at checkout"` (~358-780)
- Modify: `backend/src/orders/orders.stock.spec.ts` (~100, and every `PaymentMethod.CASH_ON_DELIVERY`)
- Modify: `backend/src/orders/orders.loyalty-allocation.spec.ts` (~109)

**Interfaces:**
- Consumes: `getOrderDepositPolicy` (Task 1).
- Produces:
  - `OrdersService.resolvePaymentHold(total: DecimalLike, bankTransferAmount: "FULL" | "DEPOSIT" | undefined): Promise<{ depositStatus: DepositStatus; depositPercent: number; depositAmount: number }>`. The `userId` and `paymentMethod` parameters are removed.
  - Exported constants in `create-order.dto.ts`: `COD_CLOSED_MESSAGE`, `BANK_TRANSFER_AMOUNT_MESSAGE`, `DEPOSIT_CLOSED_MESSAGE`.
  - `create()` response `deposit` gains `balance: number`.

- [ ] **Step 1: Rewrite the unit tests first.** In `backend/src/orders/orders.service.spec.ts`:

(a) Add to the imports:

```ts
import { COD_CLOSED_MESSAGE, DEPOSIT_CLOSED_MESSAGE } from "./dto/create-order.dto";
```

(b) In `describe("OrdersService.create — fake-order protection")`, replace the `itemDto` constant with:

```ts
  const itemDto = {
    items: [{ itemId: "item-1", quantity: 1 }],
    shippingAddress: { governorate: "Cairo" },
    paymentMethod: "BANK_TRANSFER",
    bankTransferAmount: "FULL",
  } as any;
```

(c) In the same describe, delete these four tests:
- `"lets an order at or below the cap through with no deposit"`
- `"holds an over-cap order pending a 25% deposit and does NOT notify suppliers"`
- `"grows the cap with each delivered order (no deposit once history earns it)"`
- `"disables deposits entirely when the base cap policy is 0"`
- `"keeps the عربون wording for a tiered COD-cap deposit"`

Keep `"refuses a BLOCKED customer…"`, the governorate tests and `"uses full-prepayment wording…"`. Then add:

```ts
  it("refuses cash on delivery before any pricing work", async () => {
    await expect(
      service.create("user-1", { ...itemDto, paymentMethod: "CASH_ON_DELIVERY" }),
    ).rejects.toThrow(COD_CLOSED_MESSAGE);
    expect(mockPricingEngine.getItemPrice).not.toHaveBeenCalled();
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("holds a FULL order as a 100% transfer and does NOT start fulfillment", async () => {
    setItemPrice(10000);

    await service.create("user-1", itemDto);

    const created = mockPrisma.order.create.mock.calls[0][0].data;
    expect(created.paymentMethod).toBe("BANK_TRANSFER");
    expect(created.depositStatus).toBe("PENDING");
    expect(created.depositPercent).toBe(1);
    expect(created.depositAmount).toBe(10000);
    expect(created.status).toBe("PENDING");
    expect(mockSubOrders.createSubOrdersForOrder).not.toHaveBeenCalled();
    expect(mockNotifications.notifyOrderCreated).not.toHaveBeenCalled();
  });

  it("holds a DEPOSIT order for 25% on any order size", async () => {
    setItemPrice(1000); // well under the old COD cap: the deposit still applies

    const result = await service.create("user-1", { ...itemDto, bankTransferAmount: "DEPOSIT" });

    const created = mockPrisma.order.create.mock.calls[0][0].data;
    expect(created.depositStatus).toBe("PENDING");
    expect(created.depositPercent).toBe(0.25);
    expect(created.depositAmount).toBe(250);
    expect(result.deposit.balance).toBe(750);
    expect(mockSubOrders.createSubOrdersForOrder).not.toHaveBeenCalled();
  });

  it("refuses DEPOSIT while the admin has deposits switched off", async () => {
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_enabled", value: "0" }]);
    setItemPrice(10000);

    await expect(
      service.create("user-1", { ...itemDto, bankTransferAmount: "DEPOSIT" }),
    ).rejects.toThrow(DEPOSIT_CLOSED_MESSAGE);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("uses deposit + cash-balance wording for a DEPOSIT order", async () => {
    setItemPrice(50000);

    const result = await service.create("user-1", { ...itemDto, bankTransferAmount: "DEPOSIT" });

    expect(result.deposit.percent).toBe(0.25);
    expect(result.deposit.amount).toBe(12500);
    expect(result.deposit.balance).toBe(37500);
    expect(result.deposit.message).toContain("عربون 25%");
    expect(result.deposit.message).toContain("37500");
    expect(result.deposit.message).toContain("عند الاستلام");
    expect(result.deposit.message).not.toContain("يتجاوز");
    expect(mockNotifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "بانتظار تأكيد العربون",
        message: expect.stringContaining("37500"),
      }),
    );
  });
```

(d) In the existing `"uses full-prepayment wording…"` test, the call spreads `itemDto`, which already carries FULL. Leave it as is.

(e) Replace the whole `describe("bank transfer at checkout", …)` block with the version below. Keep the doc comment above it, but update it to read: "resolvePaymentHold decides how much the platform holds before releasing fulfillment: the whole total (FULL) or the configured deposit (DEPOSIT)."

```ts
describe("bank transfer at checkout", () => {
  let service: OrdersService;

  const mockPrisma: any = {
    systemSetting: { findMany: jest.fn(), findUnique: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: ActivityLogsService, useValue: {} },
        { provide: PricingEngineService, useValue: {} },
        { provide: SupplierAssignService, useValue: {} },
        { provide: SubOrdersService, useValue: { cancelOpenSubOrdersInTx: jest.fn().mockResolvedValue([]) } },
        { provide: ShippingCostService, useValue: {} },
        { provide: SectionsService, useValue: {} },
        { provide: InvoiceService, useValue: {} },
        { provide: LoyaltyService, useValue: {} },
        {
          provide: WalletService,
          useValue: { applyEntryTx: jest.fn().mockResolvedValue({ transactionId: "wtx", balanceAfter: 0 }) },
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_percent", value: "0.25" }]);
    mockPrisma.systemSetting.findUnique.mockResolvedValue(null);
  });

  it("holds a FULL bank transfer as a 100% deposit without reading settings", async () => {
    const result = await service.resolvePaymentHold(toDecimal(10000), "FULL");
    expect(result).toEqual({ depositStatus: DepositStatus.PENDING, depositPercent: 1, depositAmount: 10000 });
    expect(mockPrisma.systemSetting.findMany).not.toHaveBeenCalled();
  });

  it("holds a DEPOSIT at the configured percent, on small orders too", async () => {
    expect(await service.resolvePaymentHold(toDecimal(10000), "DEPOSIT")).toEqual({
      depositStatus: DepositStatus.PENDING,
      depositPercent: 0.25,
      depositAmount: 2500,
    });
    expect((await service.resolvePaymentHold(toDecimal(1000), "DEPOSIT")).depositAmount).toBe(250);
  });

  it("refuses DEPOSIT when deposits are switched off", async () => {
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_enabled", value: "0" }]);
    await expect(service.resolvePaymentHold(toDecimal(10000), "DEPOSIT")).rejects.toThrow(DEPOSIT_CLOSED_MESSAGE);
  });

  it("refuses DEPOSIT when the configured percent is 0", async () => {
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_percent", value: "0" }]);
    await expect(service.resolvePaymentHold(toDecimal(10000), "DEPOSIT")).rejects.toBeInstanceOf(BadRequestException);
  });

  it("refuses a missing FULL/DEPOSIT choice", async () => {
    await expect(service.resolvePaymentHold(toDecimal(10000), undefined)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("clamps a misconfigured order_deposit_percent below 1 so a DEPOSIT can never read as paid-in-full", async () => {
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_percent", value: "1" }]);
    const result = await service.resolvePaymentHold(toDecimal(10000), "DEPOSIT");
    expect(result.depositPercent).toBe(0.99);
    expect(result.depositAmount).toBe(9900);
  });

  it("logs a warning with the configured and clamped values when the clamp traps a value", async () => {
    const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    mockPrisma.systemSetting.findMany.mockResolvedValue([{ key: "order_deposit_percent", value: "1.5" }]);

    await service.resolvePaymentHold(toDecimal(10000), "DEPOSIT");

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("1.5"));
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("0.99"));
    warnSpy.mockRestore();
  });

  it("does not warn when order_deposit_percent is within bounds", async () => {
    const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    await service.resolvePaymentHold(toDecimal(10000), "DEPOSIT");
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
```

(f) In `backend/src/orders/orders.stock.spec.ts`:
- Replace `(service as any).resolveDepositRequirement = jest.fn()` with `(service as any).resolvePaymentHold = jest.fn()`. Keep the same `mockResolvedValue`, since these tests exercise stock, not payment.
- Replace every `paymentMethod: PaymentMethod.CASH_ON_DELIVERY,` with:

```ts
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankTransferAmount: "FULL",
```

(g) In `backend/src/orders/orders.loyalty-allocation.spec.ts`, replace `(service as any).resolveDepositRequirement = jest.fn()` with `(service as any).resolvePaymentHold = jest.fn()`, keeping the same mock value.

- [ ] **Step 2: Run the tests to verify they fail.**

Run: `cd backend && npx jest src/orders/orders.service.spec.ts src/orders/orders.stock.spec.ts src/orders/orders.loyalty-allocation.spec.ts`
Expected: FAIL. The constants are not exported, COD is accepted, and `resolvePaymentHold` has the old signature and falls through to the cap.

- [ ] **Step 3: Update the DTO.** Replace `backend/src/orders/dto/create-order.dto.ts` down to the end of `bankTransferAmount` with the following. Keep `shippingCost`, `shippingAddress`, `billingAddress`, `destinationSectionId` and `notes` unchanged below it.

```ts
import {
  IsOptional,
  IsNumber,
  IsObject,
  IsString,
  IsArray,
  IsIn,
  ValidateNested,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";

/**
 * New orders are paid by bank transfer / InstaPay to the platform only.
 * CASH_ON_DELIVERY stays in the Prisma enum for historical rows.
 */
export const ORDER_PAYMENT_METHODS = ["BANK_TRANSFER"];
export const COD_CLOSED_MESSAGE =
  "الدفع عند الاستلام مش متاح. الدفع بيكون بتحويل بنكي أو إنستاباي على حساب المنصة.";
export const BANK_TRANSFER_AMOUNT_MESSAGE =
  "اختار هتحوّل كامل قيمة الطلب (FULL) ولا عربون (DEPOSIT).";
export const DEPOSIT_CLOSED_MESSAGE =
  "الدفع بعربون مقفول حاليًا. من فضلك اختار تحويل كامل قيمة الطلب.";

class OrderItemDto {
  @ApiProperty({ example: "uuid-here", description: "Item ID" })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 2 })
  @IsNumber()
  quantity: number;
}

export class CreateOrderDto {
  @ApiProperty({ example: [{ productId: "uuid", quantity: 2 }] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  @ApiProperty({ example: "BANK_TRANSFER", required: false, enum: ORDER_PAYMENT_METHODS })
  @IsOptional()
  @IsIn(ORDER_PAYMENT_METHODS, { message: COD_CLOSED_MESSAGE })
  paymentMethod?: string;

  // The whole total now, or a deposit now and the balance in cash on delivery.
  @ApiProperty({ example: "FULL", enum: ["FULL", "DEPOSIT"] })
  @IsIn(["FULL", "DEPOSIT"], { message: BANK_TRANSFER_AMOUNT_MESSAGE })
  bankTransferAmount: "FULL" | "DEPOSIT";
```

`IsEnum` and `PaymentMethodEnum` are removed. Nothing else imports `PaymentMethodEnum`; verify with `grep -rn PaymentMethodEnum backend/src`.

- [ ] **Step 4: Update `orders.service.ts`.**

(a) Imports:
- In the `platform-settings.util` import, replace `getNumericSettings,` with `getOrderDepositPolicy,`. `getNumericSettings` has no other use in the file; if `grep -n getNumericSettings backend/src/orders/orders.service.ts` shows other uses, keep both.
- Add:

```ts
import {
  CreateOrderDto,
  COD_CLOSED_MESSAGE,
  BANK_TRANSFER_AMOUNT_MESSAGE,
  DEPOSIT_CLOSED_MESSAGE,
} from "./dto/create-order.dto";
```

It replaces the existing `import { CreateOrderDto } from "./dto/create-order.dto";`.
- Remove `Decimal` from the `money.util` import only if `grep -n "Decimal\." backend/src/orders/orders.service.ts` shows no other use after this task.

(b) In `create()`, directly after the `if (customer?.trustStatus === "BLOCKED") { … }` block, add:

```ts
    // No cash on delivery for new orders. The DTO already refuses anything but
    // BANK_TRANSFER; this also guards direct service callers.
    if (dto.paymentMethod && dto.paymentMethod !== PaymentMethod.BANK_TRANSFER) {
      throw new BadRequestException(COD_CLOSED_MESSAGE);
    }
```

(c) Replace the block from `// Honour the requested payment method.` down to `const depositRequired = deposit.depositStatus === DepositStatus.PENDING;` with:

```ts
    // Every order is paid by transfer to the platform (bank or InstaPay): the
    // whole total, or — when the admin allows it — a deposit with the balance
    // collected in cash on delivery. Either way it is held until an admin
    // confirms the money arrived.
    const paymentMethod: PaymentMethod = PaymentMethod.BANK_TRANSFER;

    // Calculate admin margin (round to integer)
    const adminMargin = round2(total.minus(calculatedShippingCost).minus(totalInternalSupplierPrice));

    const deposit = await this.resolvePaymentHold(total, dto.bankTransferAmount);
    const depositRequired = deposit.depositStatus === DepositStatus.PENDING;
    // What the courier collects at the door once the deposit is in (0 for FULL).
    const balanceOnDelivery = round2(total.minus(deposit.depositAmount)).toNumber();
```

`paymentMethod` is already written into `order.create` data further down (`paymentMethod,`). Confirm this with `grep -n "paymentMethod" backend/src/orders/orders.service.ts`; if the create data lacks it, add `paymentMethod,` next to `status: initialOrderStatus,`.

(d) Replace `await this.notifyDepositRequired(order.id, order.orderNumber, userId, deposit);` with:

```ts
        await this.notifyDepositRequired(order.id, order.orderNumber, userId, {
          ...deposit,
          balance: balanceOnDelivery,
        });
```

(e) Replace the `deposit: depositRequired ? { … } : null,` entry in the return value with:

```ts
      deposit: depositRequired
        ? {
            percent: deposit.depositPercent,
            amount: deposit.depositAmount,
            balance: balanceOnDelivery,
            message: paymentHoldMessageAr(deposit, balanceOnDelivery),
          }
        : null,
```

(f) Replace the doc comment and body of `resolvePaymentHold`, and **delete `resolveDepositRequirement` entirely** (its doc comment included):

```ts
  /**
   * How much money the platform holds before releasing fulfillment.
   *
   * FULL = the whole total (a 100% hold, so confirming the receipt also marks
   * the order paid). DEPOSIT = order_deposit_percent of the total, any order
   * size, only while the admin allows deposits; the balance is cash on
   * delivery. The percent is clamped below 1 because settleDeposit reads
   * depositPercent >= 1 as "paid in full".
   */
  async resolvePaymentHold(
    total: DecimalLike,
    bankTransferAmount: "FULL" | "DEPOSIT" | undefined
  ): Promise<{ depositStatus: DepositStatus; depositPercent: number; depositAmount: number }> {
    const totalDec = toDecimal(total);
    if (bankTransferAmount === "FULL") {
      return {
        depositStatus: DepositStatus.PENDING,
        depositPercent: 1,
        depositAmount: totalDec.toDecimalPlaces(0).toNumber(),
      };
    }
    if (bankTransferAmount !== "DEPOSIT") {
      throw new BadRequestException(BANK_TRANSFER_AMOUNT_MESSAGE);
    }

    const policy = await getOrderDepositPolicy(this.prisma);
    if (!policy.enabled) {
      throw new BadRequestException(DEPOSIT_CLOSED_MESSAGE);
    }
    if (policy.configuredPercent !== policy.percent) {
      this.logger.warn(
        `order_deposit_percent is misconfigured to ${policy.configuredPercent} (>= 1); clamped to ${policy.percent} for this deposit`
      );
    }
    return {
      depositStatus: DepositStatus.PENDING,
      depositPercent: policy.percent,
      // Deposits are quoted to customers in whole pounds ("عربون X ج").
      depositAmount: totalDec.times(policy.percent).toDecimalPlaces(0).toNumber(),
    };
  }
```

(g) Replace `notifyDepositRequired` completely:

```ts
  /** Tell the buyer (and admins) the order waits for their transfer. */
  private async notifyDepositRequired(
    orderId: string,
    orderNumber: string,
    userId: string,
    deposit: { depositPercent: number; depositAmount: number; balance: number }
  ): Promise<void> {
    const isFullPrepayment = deposit.depositPercent >= 1;
    const percent = Math.round(deposit.depositPercent * 100);

    await this.notificationsService.create({
      userId,
      type: "SYSTEM_ALERT" as any,
      title: isFullPrepayment ? "بانتظار تأكيد التحويل البنكي" : "بانتظار تأكيد العربون",
      message: isFullPrepayment
        ? `طلبك رقم ${orderNumber} بانتظار تأكيد استلام تحويلك البنكي بقيمة ${deposit.depositAmount} ج. سيتم تأكيد الطلب وبدء التنفيذ فور مراجعة الإيصال.`
        : `طلبك رقم ${orderNumber} محجوز لحد ما يوصل عربون ${percent}% (${deposit.depositAmount} ج) بالتحويل البنكي. هنأكد الطلب ونبدأ التنفيذ فور مراجعة الإيصال، والباقي (${deposit.balance} ج) بيتدفع كاش عند الاستلام.`,
      metadata: { orderId, depositAmount: deposit.depositAmount },
    });

    const admins = await this.prisma.user.findMany({
      where: { role: "ADMIN", isActive: true },
      select: { id: true },
    });
    if (admins.length) {
      await this.prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: "SYSTEM_ALERT" as any,
          title: isFullPrepayment ? "طلب بانتظار تأكيد تحويل بنكي" : "طلب بانتظار تأكيد عربون",
          message: isFullPrepayment
            ? `الطلب ${orderNumber} محجوز بانتظار تأكيد تحويل بنكي بقيمة ${deposit.depositAmount} ج. لن يُسند لمورد قبل مراجعة الإيصال.`
            : `الطلب ${orderNumber} محجوز بانتظار عربون ${deposit.depositAmount} ج بالتحويل البنكي. لن يُسند لمورد قبل تأكيد العربون.`,
          metadata: { orderId, depositAmount: deposit.depositAmount },
        })),
      });
    }
  }
```

(h) Add this module-level function below the `failedFulfillment` constant near the top of the file:

```ts
/** Checkout-response wording for a held order: full transfer, or deposit + cash balance. */
export function paymentHoldMessageAr(
  deposit: { depositPercent: number; depositAmount: number },
  balance: number
): string {
  if (deposit.depositPercent >= 1) {
    return "بانتظار تأكيد استلام التحويل البنكي بكامل قيمة الطلب. سيتم تأكيد الطلب وبدء التنفيذ فور مراجعة الإدارة للإيصال.";
  }
  return `بانتظار تأكيد استلام عربون ${Math.round(deposit.depositPercent * 100)}% (${deposit.depositAmount} ج). هنأكد الطلب ونبدأ التنفيذ أول ما الإدارة تراجع الإيصال، والباقي (${balance} ج) بيتدفع كاش عند الاستلام.`;
}
```

- [ ] **Step 5: Run the tests to verify they pass.**

Run: `cd backend && npx jest src/orders`
Expected: PASS.

- [ ] **Step 6: Run the full unit suite and the typecheck.**

Run: `cd backend && npx jest && npx tsc --noEmit -p tsconfig.json`
Expected: PASS. If `tsc` reports `POLICY_KEYS.COD_CAP_*` as unused, that is fine: Task 5 removes them. `admin.service.ts` still references them.

- [ ] **Step 7: Commit.**

```bash
git add backend/src/orders/dto/create-order.dto.ts backend/src/orders/orders.service.ts backend/src/orders/orders.service.spec.ts backend/src/orders/orders.stock.spec.ts backend/src/orders/orders.loyalty-allocation.spec.ts
git commit -m "feat(orders): no cash on delivery — every order is a FULL or DEPOSIT transfer

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Delete the COD cap from settings and the admin API

**Files:**
- Modify: `backend/src/common/platform-settings.util.ts`, `POLICY_KEYS` and `POLICY_DEFAULTS`
- Modify: `backend/src/admin/admin.service.ts`:
  - `getPricingSettings` (~786-903)
  - `updatePricingSettings` (~1174-1224)
- Modify: `backend/src/admin/dto/update-pricing-settings.dto.ts` (~134-163)
- Modify: `backend/src/admin/admin.service.spec.ts`

**Interfaces:**
- Produces: the `GET /admin/settings/pricing` payment fields are just `orderDepositEnabled: boolean` and `orderDepositPercent: number`. `PATCH` rejects `codCapBase`, `codCapIncrement` and `codCapMax` with 400 (`forbidNonWhitelisted`).

- [ ] **Step 1: Write the failing tests.** Append inside `describe('AdminService')` in `backend/src/admin/admin.service.spec.ts`:

```ts
  describe('payment rules (no cash on delivery)', () => {
    it('reports only the deposit switch and percent — the COD cap is gone', async () => {
      prisma.systemSetting.findMany.mockResolvedValue([]);
      const res: any = await service.getPricingSettings();
      expect(res).toMatchObject({ orderDepositEnabled: true, orderDepositPercent: 0.25 });
      expect(res).not.toHaveProperty('codCapBase');
      expect(res).not.toHaveProperty('codCapIncrement');
      expect(res).not.toHaveProperty('codCapMax');
    });

    it('saves the deposit switch and percent without touching any cap key', async () => {
      prisma.systemSetting.upsert.mockResolvedValue({});
      prisma.systemSetting.findMany.mockResolvedValue([]);

      await service.updatePricingSettings({ orderDepositEnabled: false, orderDepositPercent: 0.3 } as any, 'admin-1');

      const keys = prisma.systemSetting.upsert.mock.calls.map((c: any[]) => c[0].where.key);
      expect(keys.sort()).toEqual(['order_deposit_enabled', 'order_deposit_percent']);
    });
  });
```

- [ ] **Step 2: Run it to verify it fails.**

Run: `cd backend && npx jest src/admin/admin.service.spec.ts`
Expected: FAIL. `codCapBase` is still present, and the save validation reads the cap keys.

- [ ] **Step 3: Implement.**

In `backend/src/common/platform-settings.util.ts`, delete from `POLICY_KEYS` the three entries `COD_CAP_BASE`, `COD_CAP_INCREMENT` and `COD_CAP_MAX`, with their doc comments. Delete from `POLICY_DEFAULTS` the lines `[POLICY_KEYS.COD_CAP_BASE]: 15000,`, `[POLICY_KEYS.COD_CAP_INCREMENT]: 10000,` and `[POLICY_KEYS.COD_CAP_MAX]: 200000,`.

In `backend/src/admin/admin.service.ts`:
- In `getPricingSettings`, delete the three `POLICY_KEYS.COD_CAP_*` entries from `keys`.
- Delete the three lines `const codCapBase = …`, `const codCapIncrement = …` and `const codCapMax = …`.
- Replace the comment `// Deposit on large cash orders — the same defaults checkout falls back to.` with `// Payment rules: FULL transfer always; DEPOSIT when enabled. Same defaults checkout uses.`
- In the returned object, delete `codCapBase,`, `codCapIncrement,` and `codCapMax,`.
- In `updatePricingSettings`, delete the whole `if (dto.orderDepositEnabled !== undefined || dto.codCapBase !== undefined || …) { … }` validation block, and the three `if (dto.codCap… !== undefined) { updates.push(…) }` blocks.
- Replace the remaining two blocks with:

```ts
    if (dto.orderDepositEnabled !== undefined) {
      updates.push(upsertSetting(
        POLICY_KEYS.ORDER_DEPOSIT_ENABLED, dto.orderDepositEnabled ? 1 : 0, "payment",
        "Order Deposit Enabled",
        "1 = customers may pay a deposit and the balance in cash on delivery; 0 = full bank transfer only"
      ));
    }
    if (dto.orderDepositPercent !== undefined) {
      updates.push(upsertSetting(
        POLICY_KEYS.ORDER_DEPOSIT_PERCENT, dto.orderDepositPercent, "payment",
        "Order Deposit (fraction)",
        "Share of the order total paid upfront when the customer picks a deposit (e.g. 0.25 = 25%)"
      ));
    }
```

If `getNumericSettings` is now unused in `admin.service.ts` (`grep -n getNumericSettings backend/src/admin/admin.service.ts`), remove it from the import.

In `backend/src/admin/dto/update-pricing-settings.dto.ts`, delete the `codCapBase`, `codCapIncrement` and `codCapMax` properties with their decorators and comments. Replace the `orderDepositEnabled` comment with `/** Allow customers to pay a deposit (balance in cash on delivery) instead of the full total. */`. Keep `orderDepositPercent` at `@Min(0.01) @Max(0.99)`.

- [ ] **Step 4: Run the tests to verify they pass.**

Run: `cd backend && npx jest src/admin && npx jest && npx tsc --noEmit -p tsconfig.json`
Expected: PASS. `grep -rn "COD_CAP\|cod_cap\|codCap" backend/src` returns nothing.

- [ ] **Step 5: Commit.**

```bash
git add backend/src/common/platform-settings.util.ts backend/src/admin/admin.service.ts backend/src/admin/dto/update-pricing-settings.dto.ts backend/src/admin/admin.service.spec.ts
git commit -m "refactor(admin): delete the COD cap — deposit switch and percent are the only payment rules

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Delivery marks balance orders PAID; the supplier view and dues treat DEPOSIT as cash collected

**Files:**
- Modify: `backend/src/sub-orders/sub-orders.service.ts`, the delivery block (~3022-3057) and `logPaymentForDeliveredCOD` (~3234-3290)
- Modify: `backend/src/sub-orders/supplier-view.util.ts`
- Modify: `backend/src/commissions/commission.service.ts`, the select at ~81-89
- Modify: `backend/src/payments/financial.service.ts` (:281, :341, :414, :532, :636)
- Test: `backend/src/sub-orders/shipping-finalization.spec.ts`, `backend/src/sub-orders/supplier-view.util.spec.ts`, `backend/src/payments/financial.service.spec.ts`

**Interfaces:**
- Consumes: `settlesOnDelivery`, `collectsCashOnDelivery` and `COLLECTS_CASH_ORDER_WHERE` (Task 3).
- Produces:
  - `SubOrdersService.logPaymentForDeliveredBalance(subOrderId, subOrder, traderId)` (private; renamed)
  - `SupplierViewInput.order.depositPercent?: DecimalLike | null`
  - `TRADER_ORDER_SELECT.depositPercent`

- [ ] **Step 1: Write the failing tests.**

In `backend/src/sub-orders/supplier-view.util.spec.ts`, inside `describe('computeSupplierView')`, add:

```ts
  it('bank-transfer DEPOSIT order stays collectable once delivery marks it PAID', () => {
    const v = computeSupplierView({
      subOrder,
      order: {
        total: 1000,
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus: 'PAID',
        depositStatus: 'CONFIRMED',
        depositAmount: 250,
        depositPercent: 0.25,
      },
    });
    // Before this fix a PAID bank-transfer order read as fully prepaid: nothing
    // to collect, and the whole part "held by the platform" — a late accrual
    // would have credited the supplier with money the platform never had.
    expect(v).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 450, depositHeldByPlatform: 150 });
  });

  it('a FULL bank transfer marked PAID is still fully prepaid', () => {
    const v = computeSupplierView({
      subOrder,
      order: { total: 1000, paymentMethod: 'BANK_TRANSFER', paymentStatus: 'PAID', depositStatus: 'CONFIRMED', depositAmount: 1000, depositPercent: 1 },
    });
    expect(v).toEqual({ amountOwedToSupplier: 500, amountToCollectFromCustomer: 0, depositHeldByPlatform: 600 });
  });
```

In `backend/src/sub-orders/shipping-finalization.spec.ts`, rename the two `logPaymentForDeliveredCOD` calls to `logPaymentForDeliveredBalance`, and append after the `"marks the parent paid once all shipments are complete"` test:

```ts
  describe("delivery settles any order with a balance at the door", () => {
    const deliver = async (order: Record<string, unknown>) => {
      prisma.subOrder.count = jest.fn().mockResolvedValue(0);
      prisma.subOrder.findUnique.mockResolvedValue({ id: "sub", orderId: "order", status: "SHIPPED", traderId: "trader", order: { ...parent, ...order } });
      prisma.subOrder.update.mockResolvedValue({ id: "sub", order: { ...parent, ...order } });
      (service as any).commissionService = { accrueCommission: jest.fn() };
      jest.spyOn(service as any, "applyReliabilityEvent").mockResolvedValue(undefined);
      await service.updateSubOrderStatus("sub", "trader", "DELIVERED", "user");
    };

    it("marks a confirmed DEPOSIT bank-transfer order PAID on delivery", async () => {
      await deliver({ paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "CONFIRMED", paymentStatus: "PENDING" });
      expect(prisma.order.update).toHaveBeenCalledWith({ where: { id: "order" }, data: { paymentStatus: "PAID" } });
    });

    it("leaves a FULL order that is already PAID alone", async () => {
      await deliver({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED", paymentStatus: "PAID" });
      expect(prisma.order.update).not.toHaveBeenCalledWith({ where: { id: "order" }, data: { paymentStatus: "PAID" } });
    });
  });
```

Check the constructor argument order: `SubOrdersService`'s fourth constructor argument (passed as `{} as any` in this spec) is the commission service. Confirm with `grep -n "constructor" -A12 backend/src/sub-orders/sub-orders.service.ts`. If `commissionService` is a different position or name, assign that property instead. The test only needs `accrueCommission` to be a no-op. If `updateSubOrderStatus` needs other collaborators on the DELIVERED path (for example `activityLogsService.logSubOrderStatusChanged` or `notifications.notifySubOrderStatusChanged`), they are already mocked in `beforeEach`.

In `backend/src/payments/financial.service.spec.ts`, add the import `import { COLLECTS_CASH_ORDER_WHERE } from '../orders/order-payment.util';` and append inside `describe('FinancialService')`:

```ts
  describe('cash-collected orders include bank-transfer DEPOSIT orders', () => {
    const orderWith = (paymentMethod: string, depositPercent: number) => ({
      id: 'o-9', orderNumber: 'ORD-9', total: 1000, paymentMethod, depositPercent,
      subOrders: [{
        id: 'so-9', traderId: 't1', total: 1000, adminMargin: 80, status: 'DELIVERED', deliveredAt: null,
        trader: { companyName: 'Co', user: { name: 'A' } },
      }],
    });

    it('counts a DEPOSIT order whose balance the supplier collected', async () => {
      prisma.order.findUnique.mockResolvedValue(orderWith('BANK_TRANSFER', 0.25));
      prisma.subOrder.aggregate.mockResolvedValue({ _sum: { adminMargin: 80 } });
      const res = await service.getOrderFinancialDetails('o-9');
      expect(res.traders[0].receivable).toBe(80);
      expect(prisma.subOrder.aggregate).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ order: COLLECTS_CASH_ORDER_WHERE }) }),
      );
    });

    it('does not count a FULL prepaid order as cash collected', async () => {
      prisma.order.findUnique.mockResolvedValue(orderWith('BANK_TRANSFER', 1));
      prisma.subOrder.aggregate.mockResolvedValue({ _sum: { adminMargin: 0 } });
      const res = await service.getOrderFinancialDetails('o-9');
      expect(res.traders[0].receivable).toBe(0);
    });

    it('filters the commission summary with the shared predicate', async () => {
      prisma.subOrder.findMany.mockResolvedValue([]);
      await service.getPlatformCommissionSummary();
      expect(prisma.subOrder.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ order: COLLECTS_CASH_ORDER_WHERE }) }),
      );
    });
  });
```

- [ ] **Step 2: Run them to verify they fail.**

Run: `cd backend && npx jest src/sub-orders/supplier-view.util.spec.ts src/sub-orders/shipping-finalization.spec.ts src/payments/financial.service.spec.ts`
Expected: FAIL. The PAID deposit order reads as prepaid, the renamed method is missing, BANK_TRANSFER is not settled on delivery, and the filters are COD-only.

- [ ] **Step 3: Implement.**

In `backend/src/sub-orders/supplier-view.util.ts`:
- Add `import { collectsCashOnDelivery } from "../orders/order-payment.util";`.
- In `SupplierViewInput.order`, add `depositPercent?: DecimalLike | null;` after `depositAmount`.
- In `TRADER_ORDER_SELECT`, add `depositPercent: true,` after `depositAmount: true,`.
- Replace the `fullyPrepaid` expression with:

```ts
  const fullyPrepaid =
    PREPAID_METHODS.has(method) ||
    // A transfer that covered the whole order. An order whose balance is
    // collected at the door (COD, or a bank-transfer DEPOSIT) never is, even
    // after delivery marks it PAID. An order with no recorded method is never
    // treated as prepaid: the platform only holds money it can point to.
    (method !== "" &&
      order.paymentStatus === "PAID" &&
      !collectsCashOnDelivery({ paymentMethod: method, depositPercent: order.depositPercent }));
```

In `backend/src/commissions/commission.service.ts`, add `depositPercent: true,` to the `order.select` inside `accrueSubOrderInTx`, after `depositAmount: true,`.

In `backend/src/sub-orders/sub-orders.service.ts`:
- Add `import { settlesOnDelivery } from "../orders/order-payment.util";`.
- In the DELIVERED block, replace the comment `// Log payment for COD orders (automatic payment logging)` with `// Delivery settles any order with a balance at the door (COD, DEPOSIT, waived hold)`.
- Replace `if (order && order.paymentMethod === "CASH_ON_DELIVERY") {` with `if (order && settlesOnDelivery(order)) {`.
- Replace `await this.logPaymentForDeliveredCOD(subOrderId, fullSubOrder, traderId);` with `await this.logPaymentForDeliveredBalance(subOrderId, fullSubOrder, traderId);`.
- Change the error log text `Failed to log payment for COD SubOrder` to `Failed to log delivered payment for SubOrder`.
- Rename the method and replace its doc comment and log lines:

```ts
  /**
   * The last live parcel of an order whose balance is paid at the door (COD,
   * a bank-transfer DEPOSIT, or a waived hold) was delivered: the money is in,
   * so the order becomes PAID and its invoice follows. Dues were accrued just
   * before this by CommissionService (deposit share already netted there).
   */
  private async logPaymentForDeliveredBalance(
    subOrderId: string,
    subOrder: any,
    traderId: string
  ): Promise<void> {
    const netAmount = subOrder.total;

    this.logger.log(
      `SubOrder ${subOrderId} delivered - balance collected at the door: ${netAmount} EGP.`
    );
```

Keep the rest of the method body unchanged. Change its log line `(COD delivered)` to `(balance collected on delivery)`.

In `backend/src/payments/financial.service.ts`:
- Add `import { COLLECTS_CASH_ORDER_WHERE, collectsCashOnDelivery } from "../orders/order-payment.util";`.
- At :281, :414, :532 and :636, replace each `order: {\n  paymentMethod: "CASH_ON_DELIVERY",\n},` with `order: COLLECTS_CASH_ORDER_WHERE,`.
- At :338-342, delete `const orderPaymentMethod = order.paymentMethod;` and its comment line, and change the filter to `.filter((so) => so.status === "DELIVERED" && collectsCashOnDelivery(order))`.
- Update the two comments that say "for COD orders" to "for orders whose supplier collected cash (COD or DEPOSIT balance)".

- [ ] **Step 4: Run the tests to verify they pass.**

Run: `cd backend && npx jest src/sub-orders src/payments src/commissions && npx jest && npx tsc --noEmit -p tsconfig.json`
Expected: PASS. `grep -n "CASH_ON_DELIVERY" backend/src/payments/financial.service.ts backend/src/sub-orders/sub-orders.service.ts` returns nothing.

- [ ] **Step 5: Commit.**

```bash
git add backend/src/sub-orders/sub-orders.service.ts backend/src/sub-orders/supplier-view.util.ts backend/src/sub-orders/supplier-view.util.spec.ts backend/src/sub-orders/shipping-finalization.spec.ts backend/src/commissions/commission.service.ts backend/src/payments/financial.service.ts backend/src/payments/financial.service.spec.ts
git commit -m "feat(orders): DEPOSIT orders become PAID on delivery; dues treat the balance as cash collected

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Neutral hold-expiry copy, the balance-at-the-door copy, and labels

**Files:**
- Modify: `backend/src/orders/deposit-hold-expiry-cron.service.ts` (~102-106) and its spec
- Modify: `backend/src/notifications/notifications.service.ts` (`notifyOrderTotalAdjusted`, ~93-113) and its spec
- Modify: `backend/src/sub-orders/sub-orders.service.ts`, the shipping tx `parent` select (~2963) and copy (~2986-2987), plus `notifyCustomerOfTotalChange` (~3115-3135)
- Modify: `backend/src/sub-orders/assignment-repricing.spec.ts`, `backend/src/sub-orders/shipping-finalization.spec.ts`
- Modify: `backend/src/payments/invoice.service.ts` (~386-391), `backend/src/sub-orders/order-details.service.ts` (~98), `backend/src/cabin/cabin-orders.service.ts` (180)

**Interfaces:**
- Consumes: `amountDueOnDelivery`, `ORDER_PAYMENT_SELECT` and `orderPaymentLabelAr` (Task 3).
- Produces: `NotificationsService.notifyOrderTotalAdjusted(orderId, orderNumber, customerId, previousTotal, newTotal, amountDueOnDelivery?: number)`.

- [ ] **Step 1: Write the failing tests.**

In `backend/src/orders/deposit-hold-expiry-cron.service.spec.ts`, replace the body of `"tells the customer why their order went away"` with:

```ts
    await service.expireStaleDepositHolds();

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "customer-1",
        title: "تم إلغاء طلبك لعدم وصول التحويل",
        message: expect.not.stringContaining("العربون"),
      }),
    );
```

In `backend/src/notifications/notifications.service.spec.ts`, inside `describe('notifyOrderTotalAdjusted')`, add:

```ts
    it('names the balance still due at the door when there is one', async () => {
      prisma.notification.create.mockResolvedValue({});
      await service.notifyOrderTotalAdjusted('o1', 'ORD-1', 'u1', 10000, 10040, 7540);
      const data = prisma.notification.create.mock.calls[0][0].data;
      expect(data.message).toContain('7,540');
      expect(data.message).toContain('عند الاستلام');
    });

    it('does not ask for money at the door when nothing is due', async () => {
      prisma.notification.create.mockResolvedValue({});
      await service.notifyOrderTotalAdjusted('o1', 'ORD-1', 'u1', 10000, 10040, 0);
      const data = prisma.notification.create.mock.calls[0][0].data;
      expect(data.message).not.toContain('عند الاستلام');
    });
```

`toLocaleString('ar-EG')` prints Arabic-Indic digits (`٧٬٥٤٠`). The new copy formats the due amount with `toLocaleString('en-US')` so it matches `7,540`; see Step 3.

In `backend/src/sub-orders/shipping-finalization.spec.ts`, append:

```ts
  it("tells a COD customer the full new total is due at the door", async () => {
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", { shippingClass: "MEDIUM" });
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("المتبقي اللي هتدفعه عند الاستلام 2325 ج") }),
    );
  });

  it("does not ask a customer who prepaid in full for money at the door", async () => {
    prisma.order.findUniqueOrThrow.mockResolvedValue({
      ...parent, paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED",
      depositAmount: 1675, paymentStatus: "PAID",
    });
    await service.updateSubOrderStatus("sub", "trader", "SHIPPED", "user", { shippingClass: "MEDIUM" });
    const call = notifications.create.mock.calls.find((c: any[]) => c[0]?.metadata?.reason === "SHIPPING_FINALIZED");
    expect(call[0].message).not.toContain("عند الاستلام");
  });
```

In `backend/src/sub-orders/assignment-repricing.spec.ts`, add `findUnique` to the `order` mock:

```ts
      order: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(parent),
        findUnique: jest.fn().mockResolvedValue({
          paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "CONFIRMED",
          depositAmount: 3179, paymentStatus: "PENDING", total: toDecimal(12700),
        }),
        update: jest.fn(),
      },
```

Then change the expectation in `"tells the customer once when the total really moved"` to:

```ts
    expect(notifications.notifyOrderTotalAdjusted).toHaveBeenCalledWith(
      "order",
      "ORD-1",
      "customer",
      12715,
      12700,
      9521, // 12,700 − the 3,179 deposit already confirmed
    );
```

- [ ] **Step 2: Run them to verify they fail.**

Run: `cd backend && npx jest src/orders/deposit-hold-expiry-cron.service.spec.ts src/notifications/notifications.service.spec.ts src/sub-orders/shipping-finalization.spec.ts src/sub-orders/assignment-repricing.spec.ts`
Expected: FAIL. The copy still reads «العربون» and «ده المبلغ المطلوب عند الاستلام», and the sixth argument is missing.

- [ ] **Step 3: Implement.**

In `backend/src/orders/deposit-hold-expiry-cron.service.ts`, replace the title and message:

```ts
            title: "تم إلغاء طلبك لعدم وصول التحويل",
            message: `لغينا طلبك رقم ${order.orderNumber} لأن التحويل موصلش خلال ${holdHours} ساعة. تقدر تعمل الطلب تاني في أي وقت.`,
```

In `backend/src/notifications/notifications.service.ts`, replace `notifyOrderTotalAdjusted` with:

```ts
  async notifyOrderTotalAdjusted(
    orderId: string,
    orderNumber: string,
    customerId: string,
    previousTotal: number,
    newTotal: number,
    amountDueOnDelivery?: number
  ) {
    const wentUp = newTotal > previousTotal;
    // Only mention the door when money is actually collected there: a
    // prepaid order owes nothing on delivery.
    const due =
      amountDueOnDelivery && amountDueOnDelivery > 0
        ? ` المتبقي اللي هتدفعه عند الاستلام ${amountDueOnDelivery.toLocaleString('en-US')} ج.م.`
        : '';
    await this.create({
      userId: customerId,
      type: NotificationType.ORDER_STATUS_CHANGED,
      title: 'اتعدّل إجمالي طلبك',
      message: wentUp
        ? `بعد ما حدّدنا مكان الشحن الحقيقي لطلبك رقم ${orderNumber}، الإجمالي بقى ${newTotal.toLocaleString('ar-EG')} ج.م بدل ${previousTotal.toLocaleString('ar-EG')} ج.م.${due}`
        : `بعد ما حدّدنا مكان الشحن الحقيقي لطلبك رقم ${orderNumber}، الإجمالي قلّ وبقى ${newTotal.toLocaleString('ar-EG')} ج.م بدل ${previousTotal.toLocaleString('ar-EG')} ج.م.${due}`,
      link: `/orders/${orderId}`,
      metadata: { orderId, orderNumber, previousTotal, newTotal, amountDueOnDelivery: amountDueOnDelivery ?? null },
    });
  }
```

In `backend/src/sub-orders/sub-orders.service.ts`:
- Extend the import to `import { amountDueOnDelivery, ORDER_PAYMENT_SELECT, settlesOnDelivery } from "../orders/order-payment.util";`.
- In the shipping transaction, replace `const parent = await tx.order.findUniqueOrThrow({ where: { id: subOrder.orderId }, select: { orderNumber: true, userId: true } });` with:

```ts
      const parent = await tx.order.findUniqueOrThrow({
        where: { id: subOrder.orderId },
        select: { orderNumber: true, userId: true, ...ORDER_PAYMENT_SELECT },
      });
```

- Replace the `totalChange = { … };` assignment with:

```ts
      totalChange = {
        previous: repriced.previousTotal,
        next: repriced.total,
        orderNumber: parent.orderNumber,
        userId: parent.userId,
        dueOnDelivery: amountDueOnDelivery({ ...parent, total: repriced.total }),
      };
```

- Extend its type declaration to `{ previous: any; next: any; orderNumber: string; userId: string; dueOnDelivery: Decimal }`. `Decimal` is already imported in this file; verify with `grep -n "import.*Decimal" backend/src/sub-orders/sub-orders.service.ts` and add it to the `money.util` import if missing.
- Replace the two message lines:

```ts
          message: (rose
            ? `بعد تحديد حجم الشحنة، اتحدثت قيمة طلبك رقم ${totalChange.orderNumber} من ${totalChange.previous.toNumber()} ج إلى ${totalChange.next.toNumber()} ج (فرق الشحن ${delta.abs().toNumber()} ج).`
            : `بعد تحديد حجم الشحنة، قلّت قيمة طلبك رقم ${totalChange.orderNumber} من ${totalChange.previous.toNumber()} ج إلى ${totalChange.next.toNumber()} ج.`) +
            (totalChange.dueOnDelivery.gt(0)
              ? ` المتبقي اللي هتدفعه عند الاستلام ${totalChange.dueOnDelivery.toNumber()} ج.`
              : ""),
```

- Replace the comment `// pays at the door. Silently was not acceptable for a COD marketplace:` with `// pays at the door. Silently was not acceptable:`.
- In `notifyCustomerOfTotalChange`, replace the `try { await this.notificationsService.notifyOrderTotalAdjusted(…) }` call with:

```ts
    let due: number | undefined;
    try {
      const order = await this.prisma.order.findUnique({
        where: { id: subOrder.orderId },
        select: ORDER_PAYMENT_SELECT,
      });
      if (order) due = amountDueOnDelivery({ ...order, total: repriced.total }).toNumber();
    } catch (error) {
      // The notice still goes out; it just won't name the door balance.
      this.logger.warn(`Could not read payment state for order ${subOrder.orderId}: ${(error as Error).message}`);
    }
    try {
      await this.notificationsService.notifyOrderTotalAdjusted(
        subOrder.orderId,
        subOrder.order.orderNumber,
        subOrder.order.userId,
        repriced.previousTotal.toNumber(),
        repriced.total.toNumber(),
        due
      );
    } catch (error) {
```

Keep the existing `catch` body. `settlesOnDelivery` is already imported from Task 6; keep a single import line.

In `backend/src/payments/invoice.service.ts`, add `import { orderPaymentLabelAr } from "../common/payment-method-label";` and replace:

```ts
          <div class="row"><span class="k">طريقة الدفع</span><span class="v">${
            order?.paymentMethod === "CASH_ON_DELIVERY"
              ? "الدفع عند الاستلام"
              : escapeHtml(order?.paymentMethod || "—")
          }</span></div>
```

with:

```ts
          <div class="row"><span class="k">طريقة الدفع</span><span class="v">${escapeHtml(
            order ? orderPaymentLabelAr(order) : "—"
          )}</span></div>
```

In `backend/src/sub-orders/order-details.service.ts`, change the import to `import { orderPaymentLabelAr } from "../common/payment-method-label";` and change line ~98 to `const paymentMethodAr = orderPaymentLabelAr(order);`. The courier's delivery note then says whether a balance is collected.

In `backend/src/cabin/cabin-orders.service.ts:180`, change `paymentMethod: 'CASH_ON_DELIVERY',` to `paymentMethod: 'BANK_TRANSFER', // cabin deposit is a transfer to escrow; there is no COD`.

- [ ] **Step 4: Run the tests to verify they pass.**

Run: `cd backend && npx jest src/orders src/notifications src/sub-orders src/payments src/cabin && npx jest && npx tsc --noEmit -p tsconfig.json`
Expected: PASS. If a cabin unit spec asserts `paymentMethod: 'CASH_ON_DELIVERY'` (`grep -rn "CASH_ON_DELIVERY" backend/src/cabin`), change it to `'BANK_TRANSFER'`.

- [ ] **Step 5: Commit.**

```bash
git add backend/src/orders/deposit-hold-expiry-cron.service.ts backend/src/orders/deposit-hold-expiry-cron.service.spec.ts backend/src/notifications/notifications.service.ts backend/src/notifications/notifications.service.spec.ts backend/src/sub-orders/sub-orders.service.ts backend/src/sub-orders/shipping-finalization.spec.ts backend/src/sub-orders/assignment-repricing.spec.ts backend/src/payments/invoice.service.ts backend/src/sub-orders/order-details.service.ts backend/src/cabin/cabin-orders.service.ts
git commit -m "feat(orders): neutral transfer wording; only mention the door when a balance is due

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Shared e2e order helper and migration of the COD-placing e2e specs

**Files:**
- Create: `backend/test/helpers/orders.helper.ts`
- Rewrite parts of `backend/test/e2e/fake-order-protection.e2e-spec.ts`, `backend/test/e2e/order-fulfillment-control.e2e-spec.ts`
- Modify:
  - `backend/test/e2e/orders.e2e-spec.ts`
  - `backend/test/e2e/sub-orders.e2e-spec.ts` (194, 260)
  - `backend/test/e2e/order-total-consistency.e2e-spec.ts` (248)
  - `backend/test/e2e/stock-money-invariants.e2e-spec.ts` (65-92 plus the call sites)
  - `backend/test/e2e/supplier-anonymity.e2e-spec.ts` (401)
  - `backend/test/e2e/order-payment-receipts.e2e-spec.ts`
  - `e2e/tests/client-flows.spec.ts` (199)

**Scope rule:** only orders placed **through `POST /orders`** change, because the API now refuses COD. Rows seeded directly with Prisma as `paymentMethod: 'CASH_ON_DELIVERY'` stay as they are. These are in admin, commission, invoice, supplier-money, supplier-orders, trader-commission, trader-order-access, project-orders, sub-orders:85, order-total-consistency:90, stock-money-invariants:307+ and fake-order-protection's `seedShippedSubOrder`. COD is still a valid historical method the code must handle, so those rows now double as regression tests for historical orders. DEPOSIT coverage for dues is added in Task 9.

**Interfaces:**
- Produces, from `backend/test/helpers/orders.helper.ts`:
  - `TEST_SHIPPING_ADDRESS`
  - `postOrder(app, customer, items, opts?)` returning a supertest `Test`
  - `confirmOrderPayment(app, admin, orderId)` returning `Promise<any>` (the settle response body)
  - `placeConfirmedOrder(app, customer, admin, items, opts?)` returning `Promise<{ order: any; checkout: any; settle: any }>`

- [ ] **Step 1: Create the helper.** Create `backend/test/helpers/orders.helper.ts`:

```ts
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { auth, TestActor } from './auth.helper';

const P = '/api/v1';

/** Name-matches a section called 'Cairo' — create it with createSection(prisma, { name: 'Cairo' }). */
export const TEST_SHIPPING_ADDRESS = {
  name: 'Buyer',
  street: '1 Test St',
  city: 'Cairo',
  governorate: 'Cairo',
  phone: '01000000000',
};

export interface OrderLine {
  itemId: string;
  quantity: number;
}

export interface PlaceOrderOptions {
  bankTransferAmount?: 'FULL' | 'DEPOSIT';
  shippingAddress?: Record<string, unknown>;
  /** Extra body fields (destinationSectionId, notes, …). */
  extra?: Record<string, unknown>;
}

/**
 * POST /orders the only way the API accepts now: a bank transfer, FULL by
 * default. The order comes back held (PENDING) until an admin confirms it.
 */
export function postOrder(
  app: INestApplication,
  customer: TestActor,
  items: OrderLine[] | any[],
  opts: PlaceOrderOptions = {},
) {
  return request(app.getHttpServer())
    .post(`${P}/orders`)
    .set(auth(customer))
    .send({
      items,
      paymentMethod: 'BANK_TRANSFER',
      bankTransferAmount: opts.bankTransferAmount ?? 'FULL',
      shippingAddress: opts.shippingAddress ?? TEST_SHIPPING_ADDRESS,
      ...(opts.extra ?? {}),
    });
}

/** The admin confirms the transfer arrived, releasing fulfillment. Throws on anything but 200. */
export async function confirmOrderPayment(app: INestApplication, admin: TestActor, orderId: string) {
  const res = await request(app.getHttpServer())
    .patch(`${P}/orders/${orderId}/deposit`)
    .set(auth(admin))
    .send({ action: 'CONFIRM' });
  if (res.status !== 200) {
    throw new Error(`confirmOrderPayment(${orderId}) → ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body;
}

/**
 * Place an order and confirm its payment: the replacement for the old "small
 * COD order that ships immediately". Sub-orders exist and are assigned when
 * this resolves.
 */
export async function placeConfirmedOrder(
  app: INestApplication,
  customer: TestActor,
  admin: TestActor,
  items: OrderLine[],
  opts: PlaceOrderOptions = {},
) {
  const res = await postOrder(app, customer, items, opts);
  if (res.status !== 201) {
    throw new Error(`placeConfirmedOrder → ${res.status} ${JSON.stringify(res.body)}`);
  }
  const settle = await confirmOrderPayment(app, admin, res.body.order.id);
  return { order: res.body.order, checkout: res.body, settle };
}
```

- [ ] **Step 2: Rewrite the deposit part of `fake-order-protection.e2e-spec.ts`.**
- Add the import `import { postOrder, confirmOrderPayment } from '../helpers/orders.helper';`.
- Replace the doc comment's first bullet with: `*  - Every order is paid by transfer: held until an admin confirms it; COD is refused; DEPOSIT only while the admin allows it.`
- Replace `placeOrder` with:

```ts
  const placeOrder = (
    customer: TestActor,
    itemId: string,
    quantity = 1,
    bankTransferAmount: 'FULL' | 'DEPOSIT' = 'FULL',
  ) =>
    postOrder(app, customer, [{ itemId, quantity }], {
      bankTransferAmount,
      shippingAddress: { street: 'X', city: 'Cairo', governorate: 'Cairo' },
    });
```

Replace the two tests under `// ── Deposit on large orders ──` with:

```ts
  // ── Every order is prepaid by transfer ──────────────────────────────────

  it('refuses cash on delivery', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const { item } = await seedSellableItem(1000);
    const res = await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({
        items: [{ itemId: item.id, quantity: 1 }],
        paymentMethod: 'CASH_ON_DELIVERY',
        bankTransferAmount: 'FULL',
        shippingAddress: { street: 'X', city: 'Cairo', governorate: 'Cairo' },
      });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.message)).toContain('الدفع عند الاستلام مش متاح');
  });

  it('holds a DEPOSIT order of any size until an admin confirms; confirm releases fulfillment', async () => {
    await setPolicy('order_deposit_enabled', 1);
    await setPolicy('order_deposit_percent', 0.25);
    const customer = await createActor(app, 'CUSTOMER');
    const { item } = await seedSellableItem(500); // small: no cap exempts it any more

    const res = await placeOrder(customer, item.id, 1, 'DEPOSIT');
    expect(res.status).toBe(201);
    expect(res.body.depositRequired).toBe(true);
    expect(res.body.order.depositStatus).toBe('PENDING');
    expect(res.body.order.status).toBe('PENDING');
    expect(res.body.deposit.amount).toBe(Math.round(res.body.order.total * 0.25));

    const orderId = res.body.order.id;
    expect(await prisma.subOrder.count({ where: { orderId } })).toBe(0);

    const queue = await http().get(`${P}/orders/pending-deposit`).set(auth(admin));
    expect(queue.status).toBe(200);
    expect(queue.body.map((o: any) => o.id)).toContain(orderId);

    await confirmOrderPayment(app, admin, orderId);

    const after = await prisma.order.findUnique({ where: { id: orderId } });
    expect(after?.depositStatus).toBe('CONFIRMED');
    expect(after?.status).not.toBe('PENDING');
    expect(after?.paymentStatus).toBe('PENDING'); // balance is paid at the door
    expect(after?.depositConfirmedBy).toBe(admin.id);
    expect(await prisma.subOrder.count({ where: { orderId } })).toBeGreaterThan(0);
  });

  it('refuses DEPOSIT while deposits are switched off, but still takes FULL', async () => {
    await setPolicy('order_deposit_enabled', 0);
    const customer = await createActor(app, 'CUSTOMER');
    const { item } = await seedSellableItem(1000);

    const deposit = await placeOrder(customer, item.id, 1, 'DEPOSIT');
    expect(deposit.status).toBe(400);
    expect(JSON.stringify(deposit.body.message)).toContain('مقفول');

    const full = await placeOrder(customer, item.id, 1, 'FULL');
    expect(full.status).toBe(201);
    expect(Number(full.body.order.depositPercent)).toBe(1);
    await setPolicy('order_deposit_enabled', 1);
  });
```

- Delete the line `await setPolicy('cod_cap_base_egp', 100_000_000); // isolate from deposit logic` from the trust test.

- [ ] **Step 3: Update `order-fulfillment-control.e2e-spec.ts`.**
- Add `import { postOrder, placeConfirmedOrder } from '../helpers/orders.helper';`.
- Replace `placeHeldOrder`:

```ts
  /** Every order is held until its transfer is confirmed; DEPOSIT keeps a balance at the door. */
  const placeHeldOrder = async (customer: TestActor, itemId: string) => {
    const res = await postOrder(app, customer, [{ itemId, quantity: 1 }], {
      shippingAddress,
      bankTransferAmount: 'DEPOSIT',
    });
    expect(res.status).toBe(201);
    expect(res.body.order.depositStatus).toBe('PENDING');
    return res.body.order as { id: string; orderNumber: string; total: number };
  };
```

- Replace the body of `placeAssignedOrder` (keep the doc comment, reworded to `/** An order whose deposit was confirmed, so a trader holds it. */`):

```ts
    const placeAssignedOrder = async (supplierPrice = 1000) => {
      const trader = await createActor(app, 'TRADER');
      const customer = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice, stock: 10 });
      const { order } = await placeConfirmedOrder(app, customer, admin, [{ itemId: item.id, quantity: 1 }], {
        shippingAddress,
        bankTransferAmount: 'DEPOSIT',
      });
      const subOrder = await prisma.subOrder.findFirstOrThrow({ where: { orderId: order.id } });
      expect(subOrder.status).toBe('ASSIGNED');
      return { trader, customer, item, order, subOrder };
    };
```

- In `'is admin-only'`, replace the `http().post(...).send({ … paymentMethod: 'CASH_ON_DELIVERY', shippingAddress }).expect(201)` with `(await postOrder(app, c, [{ itemId: item.id, quantity: 1 }], { shippingAddress }).expect(201))` and keep `order: r.body.order`. Concretely:

```ts
        const r = await postOrder(app, c, [{ itemId: item.id, quantity: 1 }], { shippingAddress }).expect(201);
        return { customer: c, order: r.body.order };
```

- Replace the whole `describe('deposit rules are set by the admin', …)` with:

```ts
  describe('payment rules are set by the admin', () => {
    const orderFor = async (supplierPrice: number, bankTransferAmount: 'FULL' | 'DEPOSIT' = 'DEPOSIT') => {
      const trader = await createActor(app, 'TRADER');
      const customer = await createActor(app, 'CUSTOMER');
      const item = await createItem(prisma);
      await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice, stock: 5 });
      return postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { shippingAddress, bankTransferAmount });
    };
    const setRules = (body: Record<string, unknown>) =>
      http().patch(`${P}/admin/settings/pricing`).set(auth(admin)).send(body);

    afterEach(async () => {
      await prisma.systemSetting.deleteMany({
        where: { key: { in: ['order_deposit_enabled', 'order_deposit_percent'] } },
      });
    });

    it('shows the rules that are actually in force — and no COD cap', async () => {
      const res = await http().get(`${P}/admin/settings/pricing`).set(auth(admin)).expect(200);
      expect(res.body).toMatchObject({ orderDepositEnabled: true, orderDepositPercent: 0.25 });
      expect(res.body).not.toHaveProperty('codCapBase');
    });

    it('the deposit percent decides how much the customer pays upfront, on any order size', async () => {
      const res = await setRules({ orderDepositPercent: 0.5 }).expect(200);
      expect(res.body.orderDepositPercent).toBe(0.5);
      const placed = await orderFor(1000);
      expect(placed.status).toBe(201);
      expect(placed.body.order.depositStatus).toBe('PENDING');
      expect(Number(placed.body.order.depositAmount)).toBe(Math.round(Number(placed.body.order.total) * 0.5));
    });

    it('turning deposits off refuses DEPOSIT but still takes FULL', async () => {
      const res = await setRules({ orderDepositEnabled: false }).expect(200);
      expect(res.body.orderDepositEnabled).toBe(false);
      expect((await orderFor(100000, 'DEPOSIT')).status).toBe(400);
      const full = await orderFor(100000, 'FULL');
      expect(full.status).toBe(201);
      expect(Number(full.body.order.depositPercent)).toBe(1);
    });

    it('refuses rules that make no sense, and the retired COD cap fields', async () => {
      await setRules({ orderDepositPercent: 1 }).expect(400);
      await setRules({ orderDepositPercent: 0 }).expect(400);
      await setRules({ codCapBase: 50000 }).expect(400);
    });
  });
```

- Update the file's doc comment: "…a confirmed deposit reporting success…" stays as is. Update the `placeHeldOrder` comment as shown above.

- [ ] **Step 4: Update `orders.e2e-spec.ts`.**
- Add `import { confirmOrderPayment } from '../helpers/orders.helper';`.
- Replace `postOrder`:

```ts
  const postOrder = (actor: TestActor, items: any[], extra: any = {}) =>
    http()
      .post(`${P}/orders`)
      .set(auth(actor))
      .send({ items, shippingAddress, paymentMethod: 'BANK_TRANSFER', bankTransferAmount: 'FULL', ...extra });
```

- In `'creates order + sub-order and decrements listing stock by the exact quantity'`:
  - Change `expect(res.body.paymentMethod).toBe('CASH_ON_DELIVERY');` to `expect(res.body.paymentMethod).toBe('BANK_TRANSFER');`.
  - Directly before the `// STOCK: decremented…` comment, insert:

```ts
      // Held until the transfer is confirmed; confirming releases assignment.
      expect(await prisma.subOrder.count({ where: { orderId } })).toBe(0);
      await confirmOrderPayment(app, admin, orderId);
```

- In `'stock never goes negative and only one sub-order is ever assigned'`, directly after the `expect(statuses).toContain(201);` line, insert:

```ts
      // Orders are held until the transfer is confirmed; release every winner.
      for (const r of [r1, r2]) {
        if (r.status === 201) await confirmOrderPayment(app, admin, r.body.order.id);
      }
```

- Add one test in `describe('POST /orders validation')`:

```ts
    it('400: cash on delivery is no longer accepted', async () => {
      const { item } = await listedItem(traderA.traderProfileId!);
      const res = await postOrder(customerA, [{ itemId: item.id, quantity: 1 }], { paymentMethod: 'CASH_ON_DELIVERY' }).expect(400);
      expect(JSON.stringify(res.body.message)).toContain('الدفع عند الاستلام مش متاح');
    });

    it('400: the FULL/DEPOSIT choice is required', async () => {
      const { item } = await listedItem(traderA.traderProfileId!);
      await postOrder(customerA, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: undefined }).expect(400);
    });
```

`{ bankTransferAmount: undefined }` is dropped by JSON serialisation, so the field is missing, which is the intent.

- [ ] **Step 5: Update the remaining HTTP call sites.**

`sub-orders.e2e-spec.ts`:
- Add `import { placeConfirmedOrder } from '../helpers/orders.helper';`.
- At ~194, replace `const res = await http().post(`${P}/orders`)…​.expect(201);` and the following `const orderId = res.body.order.id;` with:

```ts
      const { order } = await placeConfirmedOrder(
        app,
        customerA,
        admin,
        [
          { itemId: itemX.id, quantity: 2 },
          { itemId: itemY.id, quantity: 1 },
        ],
        { shippingAddress: { street: '1 St', city: 'Cairo', governorate: 'Cairo' } },
      );
      const orderId = order.id;
```

- At ~260, replace `const res = await http().post(...)….expect(201);` with:

```ts
      const { order } = await placeConfirmedOrder(
        app,
        customerA,
        admin,
        [
          { itemId: itemX.id, quantity: 1 },
          { itemId: itemY.id, quantity: 1 },
        ],
        { shippingAddress: { street: '1 St', city: 'Cairo', governorate: 'Cairo' } },
      );
```

Then change `where: { orderId: res.body.order.id }` to `where: { orderId: order.id }`.

`order-total-consistency.e2e-spec.ts`:
- Add `import { placeConfirmedOrder } from '../helpers/orders.helper';`.
- Rewrite `'never sends a supplier an order-created notification at checkout'`. Replace the `await http().post(…).send({…, paymentMethod: 'CASH_ON_DELIVERY' }).expect(201);` with:

```ts
    const { order } = await placeConfirmedOrder(app, customer, admin, [{ itemId: item.id, quantity: 1 }], {
      shippingAddress: { name: 'Buyer', street: '1 St', city: 'Cairo', governorate: destination.name, phone: '01000000000' },
    });
```

- Replace the `// Admins still hear about the order.` block with:

```ts
    // Admins still hear about the order: every order is held for its transfer.
    const adminNotices = await prisma.notification.findMany({
      where: { userId: admin.id, title: 'طلب بانتظار تأكيد تحويل بنكي' },
    });
    expect(adminNotices.some((n) => n.message.includes(order.orderNumber))).toBe(true);
```

`stock-money-invariants.e2e-spec.ts`:
- Add `import { postOrder, confirmOrderPayment } from '../helpers/orders.helper';`.
- Delete `noDepositHolds` and `holdEveryOrder` (lines ~69-75).
- Replace `placeOrder` with:

```ts
  /** Every order is held for its transfer (reservation kept, no sub-order). */
  const placeOrder = (customer: TestActor, items: Array<{ itemId: string; quantity: number }>) =>
    postOrder(app, customer, items, { shippingAddress });

  /** Placed and payment-confirmed: the old "ships immediately" order. */
  const placeReleasedOrder = async (customer: TestActor, items: Array<{ itemId: string; quantity: number }>) => {
    const res = await placeOrder(customer, items);
    if (res.status === 201) await confirmOrderPayment(app, admin, res.body.order.id);
    return res;
  };
```

- Then make these mechanical edits, which are exact:
  - (a) Delete every line `await holdEveryOrder();`.
  - (b) For every line `await noDepositHolds();`, delete it, and change the **next** `placeOrder(` call in the same test to `placeReleasedOrder(`. There are four sites, at ~123, ~172, ~203 and ~238.
  - (c) In `'refuses DELIVERED on a held order…'`, delete the two comment lines about «earlier tests deliver orders for customerA, and each delivery raises the COD cap».
  - (d) Replace the comment `// Order B is held for a deposit:` with `// Order B is held for its transfer:`.
- Verify: `grep -n "cod_cap\|noDepositHolds\|holdEveryOrder" backend/test/e2e/stock-money-invariants.e2e-spec.ts` returns nothing.

`supplier-anonymity.e2e-spec.ts`:
- Add `import { postOrder } from '../helpers/orders.helper';`.
- Replace `const checkoutRes = await http().post(`${P}/orders`).set(auth(customer)).send({…});` with:

```ts
      const checkoutRes = await postOrder(app, customer, [{ itemId: itemA.id, quantity: 1 }], {
        shippingAddress: {
          name: 'Sweep Customer',
          street: '1 Sweep St',
          city: 'Cairo',
          governorate: 'Cairo',
          phone: '01000000000',
        },
      });
```

`order-payment-receipts.e2e-spec.ts`: next to the existing `paymentMethod: 'CARD'` → 400 test, add:

```ts
  it('rejects cash on delivery at checkout', async () => {
    const customer = await createActor(app, 'CUSTOMER');
    const item = await seedSellableItem();
    const res = await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({ items: [{ itemId: item.id, quantity: 1 }], paymentMethod: 'CASH_ON_DELIVERY', bankTransferAmount: 'FULL', shippingAddress });
    expect(res.status).toBe(400);
  });
```

`seedSellableItem` returns the item in this file; if it returns `{ item }`, destructure the same way the neighbouring tests do.

`e2e/tests/client-flows.spec.ts` (Playwright, local-only): at line ~199, replace `paymentMethod: "CASH_ON_DELIVERY",` with:

```ts
          paymentMethod: "BANK_TRANSFER",
          bankTransferAmount: "FULL",
```

- [ ] **Step 6: Run the migrated e2e files one at a time, then the full suite.**

Run:
```bash
cd backend && npm run test:db:up
npx jest --config ./test/jest-e2e.json test/e2e/fake-order-protection.e2e-spec.ts
npx jest --config ./test/jest-e2e.json test/e2e/order-fulfillment-control.e2e-spec.ts
npx jest --config ./test/jest-e2e.json test/e2e/orders.e2e-spec.ts
npx jest --config ./test/jest-e2e.json test/e2e/stock-money-invariants.e2e-spec.ts
npm run test:e2e
```
Expected: all PASS. If a test outside the files listed here fails because it POSTs an order, apply the same rule. A test that needs sub-orders or assignment right after checkout uses `placeConfirmedOrder`; a test that only needs the order row uses `postOrder`. Find such tests with `grep -rn "P}/orders\`)" backend/test/e2e`.

- [ ] **Step 7: Commit.**

```bash
git add backend/test/helpers/orders.helper.ts backend/test/e2e/fake-order-protection.e2e-spec.ts backend/test/e2e/order-fulfillment-control.e2e-spec.ts backend/test/e2e/orders.e2e-spec.ts backend/test/e2e/sub-orders.e2e-spec.ts backend/test/e2e/order-total-consistency.e2e-spec.ts backend/test/e2e/stock-money-invariants.e2e-spec.ts backend/test/e2e/supplier-anonymity.e2e-spec.ts backend/test/e2e/order-payment-receipts.e2e-spec.ts e2e/tests/client-flows.spec.ts
git commit -m "test(e2e): place orders as bank transfers via a shared helper; COD is refused

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Full-cycle e2e — DEPOSIT and FULL orders from checkout to PAID, with dues accrued exactly once

**Files:**
- Create: `backend/test/e2e/prepaid-orders.e2e-spec.ts`

**Interfaces:**
- Consumes: `postOrder`, `confirmOrderPayment` and `TEST_SHIPPING_ADDRESS` (Task 8), and every backend task above.

- [ ] **Step 1: Write the spec.** Create `backend/test/e2e/prepaid-orders.e2e-spec.ts`:

```ts
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createSection } from '../helpers/fixtures';
import { TEST_SHIPPING_ADDRESS, confirmOrderPayment, postOrder } from '../helpers/orders.helper';

const P = '/api/v1';
const BANK = {
  bankName: 'بنك مصر',
  accountName: 'Montra Lift',
  accountNumber: '1234567890',
  iban: 'EG380003000123456789012345',
  instapay: 'montra@instapay',
  instapayLink: 'https://ipn.eg/S/montra/instapay/AbC123',
};

/**
 * No cash on delivery (2026-09-26). Every order is a transfer to the platform:
 * the whole total, or a deposit with the balance paid in cash at the door.
 * Walks both through to PAID and proves the supplier's dues are booked once,
 * net of the deposit share the platform already holds.
 */
describe('Prepaid orders (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customer: TestActor;
  let trader: TestActor;

  const http = () => request(app.getHttpServer());
  const setPolicy = (key: string, value: number) =>
    prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: String(value) },
      update: { value: String(value) },
    });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    await createSection(prisma, { name: 'Cairo' });
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
    await http()
      .patch(`${P}/admin/settings`)
      .set(auth(admin))
      .send([{ key: 'platform_bank_details', value: JSON.stringify(BANK) }])
      .expect(200);
    await setPolicy('order_deposit_enabled', 1);
    await setPolicy('order_deposit_percent', 0.25);
  });

  afterAll(async () => {
    await app.close();
  });

  const listed = async (supplierPrice = 20000) => {
    const item = await createItem(prisma);
    await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice, stock: 10 });
    return item;
  };

  const adminStatus = (subOrderId: string, status: string) =>
    http().post(`${P}/sub-orders/${subOrderId}/admin-status`).set(auth(admin)).send({ status });

  it('anonymous visitors read the same payment options checkout and the bots use', async () => {
    const res = await http().get(`${P}/public/payment-options`).expect(200);
    expect(res.body).toMatchObject({
      depositEnabled: true,
      depositPercent: 0.25,
      bank: { accountNumber: BANK.accountNumber, instapayLink: BANK.instapayLink, isConfigured: true },
    });
  });

  it('refuses cash on delivery', async () => {
    const item = await listed();
    const res = await http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({
        items: [{ itemId: item.id, quantity: 1 }],
        paymentMethod: 'CASH_ON_DELIVERY',
        bankTransferAmount: 'FULL',
        shippingAddress: TEST_SHIPPING_ADDRESS,
      });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.message)).toContain('الدفع عند الاستلام مش متاح');
  });

  it('DEPOSIT: receipt → admin confirm → deliver → PAID, dues accrued exactly once', async () => {
    const item = await listed(20000);
    const placed = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'DEPOSIT' });
    expect(placed.status).toBe(201);
    const order = placed.body.order;
    expect(order.status).toBe('PENDING');
    expect(order.depositStatus).toBe('PENDING');
    expect(Number(order.depositPercent)).toBe(0.25);
    expect(Number(order.depositAmount)).toBe(Math.round(Number(order.total) * 0.25));
    expect(placed.body.deposit.balance).toBeCloseTo(Number(order.total) - Number(order.depositAmount), 2);
    expect(placed.body.companyAccount.instapayLink).toBe(BANK.instapayLink);
    expect(await prisma.subOrder.count({ where: { orderId: order.id } })).toBe(0);

    await http()
      .post(`${P}/orders/${order.id}/payment-receipt`)
      .set(auth(customer))
      .send({ receiptUrl: 'https://example.com/receipt.png', reference: 'TRX-1' })
      .expect(201);
    await confirmOrderPayment(app, admin, order.id);

    const confirmed = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(confirmed.depositStatus).toBe('CONFIRMED');
    expect(confirmed.paymentStatus).toBe('PENDING'); // the balance is still due at the door

    const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: order.id } });
    expect(sub.traderId).toBe(trader.traderProfileId);

    await adminStatus(sub.id, 'SHIPPED').expect(201);
    await adminStatus(sub.id, 'DELIVERED').expect(201);
    await adminStatus(sub.id, 'DELIVERED').expect(400); // no second delivery, no second accrual

    const delivered = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(delivered.paymentStatus).toBe('PAID');

    const records = await prisma.commissionRecord.findMany({ where: { subOrderId: sub.id } });
    expect(records).toHaveLength(1);
    const deliveredSub = await prisma.subOrder.findUniqueOrThrow({ where: { id: sub.id } });
    expect(Number(records[0].margin)).toBe(Number(deliveredSub.adminMargin));

    const entries = await prisma.commissionLedgerEntry.findMany({ where: { commissionRecordId: records[0].id } });
    expect(entries.filter((e) => e.entryType === 'ACCRUED')).toHaveLength(1);
    const heldEntries = entries.filter((e) => e.entryType === 'DEPOSIT_PAYABLE');
    expect(heldEntries).toHaveLength(1);
    const held = Math.abs(Number(heldEntries[0].amount));
    expect(held).toBeGreaterThan(0);
    expect(held).toBeLessThanOrEqual(Number(delivered.depositAmount));
    // The platform already holds its cut when the deposit share covers the dues.
    expect(records[0].status).toBe(held >= Number(records[0].margin) ? 'PAID' : 'ACCRUED');

    // PAID or not, the supplier is still told to collect the balance at the door.
    const view = await http().get(`${P}/sub-orders/${sub.id}`).set(auth(trader)).expect(200);
    expect(view.body.supplierView.amountToCollectFromCustomer).toBeGreaterThan(0);
    expect(view.body.supplierView.depositHeldByPlatform).toBeCloseTo(held, 2);
  });

  it('FULL: confirm marks it PAID up front and there is nothing to collect at the door', async () => {
    const item = await listed(20000);
    const placed = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'FULL' });
    expect(placed.status).toBe(201);
    expect(Number(placed.body.order.depositPercent)).toBe(1);
    expect(placed.body.deposit.balance).toBeLessThan(1);

    await confirmOrderPayment(app, admin, placed.body.order.id);
    const paid = await prisma.order.findUniqueOrThrow({ where: { id: placed.body.order.id } });
    expect(paid.paymentStatus).toBe('PAID');

    const sub = await prisma.subOrder.findFirstOrThrow({ where: { orderId: paid.id } });
    const view = await http().get(`${P}/sub-orders/${sub.id}`).set(auth(trader)).expect(200);
    expect(view.body.supplierView.amountToCollectFromCustomer).toBe(0);
  });

  it('DEPOSIT is refused while deposits are off; FULL still works', async () => {
    await setPolicy('order_deposit_enabled', 0);
    try {
      const item = await listed(5000);
      const deposit = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'DEPOSIT' });
      expect(deposit.status).toBe(400);
      const full = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { bankTransferAmount: 'FULL' });
      expect(full.status).toBe(201);
    } finally {
      await setPolicy('order_deposit_enabled', 1);
    }
  });
});
```

- [ ] **Step 2: Run it.**

Run: `cd backend && npm run test:db:up && npx jest --config ./test/jest-e2e.json test/e2e/prepaid-orders.e2e-spec.ts`
Expected: PASS. If `supplierView` is nested differently in the `GET /sub-orders/:id` response, read the shape from `toTraderSubOrderView` and adjust the path (`res.body.supplierView` per `supplier-view.util.ts`). If `commissionLedgerEntry` is keyed differently, check `grep -n "model CommissionLedgerEntry" -A15 backend/prisma/schema.prisma`.

- [ ] **Step 3: Run the full e2e suite.**

Run: `cd backend && npm run test:e2e`
Expected: PASS. The commission, supplier-money and trader-commission specs stay green with their seeded COD rows.

- [ ] **Step 4: Commit.**

```bash
git add backend/test/e2e/prepaid-orders.e2e-spec.ts
git commit -m "test(e2e): DEPOSIT and FULL orders end to end, dues booked once

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Admin «طريقة الدفع» card (no COD cap)

**Files:**
- Create: `frontend-admin/lib/settings/payment-rules.ts`
- Create: `frontend-admin/lib/settings/__tests__/payment-rules.test.ts`
- Modify: `frontend-admin/components/settings/OrderDepositRulesCard.tsx` (full rewrite, same export name)
- Modify: `frontend-admin/lib/api/client.ts` (~369-373, ~409-413)
- Modify: `frontend-admin/app/dashboard/settings/page.tsx` (tab label, line 32)

**Interfaces:**
- Produces:
  - `depositExample(percentInput: string | number): { orderTotal: number; deposit: number; balance: number } | null`
  - `isValidInstapayLink(url: string): boolean` (the admin copy, used in Task 11)

- [ ] **Step 1: Write the failing test.** Create `frontend-admin/lib/settings/__tests__/payment-rules.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { depositExample, isValidInstapayLink } from "../payment-rules";

test("the live example uses a 10,000 EGP order", () => {
  assert.deepEqual(depositExample(25), { orderTotal: 10000, deposit: 2500, balance: 7500 });
  assert.deepEqual(depositExample("30"), { orderTotal: 10000, deposit: 3000, balance: 7000 });
});

test("no example for a percent the API would refuse", () => {
  for (const bad of [0, 100, -5, "", "abc", 150]) assert.equal(depositExample(bad as any), null);
});

test("InstaPay link check mirrors the backend", () => {
  assert.equal(isValidInstapayLink("https://ipn.eg/S/montra/instapay/AbC123"), true);
  assert.equal(isValidInstapayLink("https://pay.instapay.com.eg/x"), true);
  for (const bad of ["", "http://ipn.eg/S/x", "javascript:alert(1)", "https://ipn.eg.evil.com/x", "https://ipn.eg@evil.com/x", "https://ipn.eg:8443/x"]) {
    assert.equal(isValidInstapayLink(bad), false, bad);
  }
});
```

- [ ] **Step 2: Run it to verify it fails.**

Run: `cd frontend-admin && npx tsx --test lib/settings/__tests__/payment-rules.test.ts`
Expected: FAIL with "Cannot find module '../payment-rules'".

- [ ] **Step 3: Implement.** Create `frontend-admin/lib/settings/payment-rules.ts`:

```ts
/** Admin-side helpers for the payment settings (mirror backend rules). */

const EXAMPLE_ORDER_TOTAL = 10000;

/** "طلب بـ 10,000 ج → عربون 2,500 ج" — null while the percent is not 1..99. */
export function depositExample(
  percentInput: string | number,
): { orderTotal: number; deposit: number; balance: number } | null {
  const percent = typeof percentInput === "number" ? percentInput : Number(percentInput);
  if (percentInput === "" || !Number.isFinite(percent) || percent < 1 || percent > 99) return null;
  const deposit = Math.round((EXAMPLE_ORDER_TOTAL * percent) / 100);
  return { orderTotal: EXAMPLE_ORDER_TOTAL, deposit, balance: EXAMPLE_ORDER_TOTAL - deposit };
}

/** Same rule as backend isValidInstapayLink: https, host ipn.eg or *.instapay.com.eg. */
export function isValidInstapayLink(url: string): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed === "" || trimmed.length > 500) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return false;
  const host = parsed.hostname.toLowerCase();
  return host === "ipn.eg" || host.endsWith(".instapay.com.eg");
}
```

Replace `frontend-admin/components/settings/OrderDepositRulesCard.tsx` with:

```tsx
"use client";

import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { Loader2, Save, Wallet } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils";
import { depositExample } from "@/lib/settings/payment-rules";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/**
 * How customers pay. There is no cash on delivery: every order is a transfer
 * to the platform — the whole total, or (when enabled here) a deposit with the
 * balance paid in cash at the door. Checkout and the bots read the same two
 * settings through GET /public/payment-options.
 */
export function OrderDepositRulesCard() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [percent, setPercent] = useState("");

  const load = async () => {
    try {
      const s = await apiClient.getAdminPricingSettings();
      setEnabled(s.orderDepositEnabled ?? true);
      setPercent(String(Math.round((s.orderDepositPercent ?? 0.25) * 100)));
    } catch {
      toast.error("تعذر تحميل إعدادات الدفع");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const example = depositExample(percent);
  const percentValid = example !== null;

  const save = async () => {
    if (enabled && !percentValid) {
      toast.error("نسبة العربون لازم تكون بين 1% و99%");
      return;
    }
    setSaving(true);
    try {
      await apiClient.updateAdminPricingSettings(
        enabled
          ? { orderDepositEnabled: true, orderDepositPercent: Number(percent) / 100 }
          : { orderDepositEnabled: false }
      );
      toast.success("تم حفظ طريقة الدفع");
      await load();
    } catch (error) {
      const message = isAxiosError(error) ? error.response?.data?.message : undefined;
      toast.error(Array.isArray(message) ? message.join("، ") : message || "تعذر حفظ طريقة الدفع");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="h-5 w-5" />
          طريقة الدفع
        </CardTitle>
        <CardDescription>
          مفيش دفع عند الاستلام. العميل بيحوّل على حساب المنصة (بنكي أو إنستاباي) كامل قيمة الطلب، أو عربون والباقي كاش عند الاستلام لو فعّلته هنا.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : (
          <>
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div>
                <p className="font-medium">السماح بدفع عربون</p>
                <p className="text-xs text-muted-foreground">
                  {enabled
                    ? "مفعّل: العميل يختار بين تحويل كامل المبلغ أو عربون والباقي عند الاستلام."
                    : "متوقف: العميل لازم يحوّل كامل قيمة الطلب."}
                </p>
              </div>
              <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="السماح بدفع عربون" />
            </div>

            <div className={`space-y-2 max-w-xs ${enabled ? "" : "opacity-50 pointer-events-none"}`}>
              <Label htmlFor="orderDepositPercent">نسبة العربون (%)</Label>
              <Input
                id="orderDepositPercent"
                type="number"
                min="1"
                max="99"
                step="1"
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
                className={enabled && !percentValid ? "border-red-500 focus-visible:ring-red-500" : ""}
              />
              <p className="text-xs text-muted-foreground">من إجمالي الطلب، بين 1% و99%، على أي حجم طلب.</p>
            </div>

            {enabled && example && (
              <div className="rounded-lg bg-muted/50 p-4 text-sm">
                <p className="font-medium mb-1">مثال:</p>
                <p className="text-muted-foreground">
                  طلب بـ {formatCurrency(example.orderTotal)} ← عربون {formatCurrency(example.deposit)}، والباقي {formatCurrency(example.balance)} كاش عند الاستلام.
                </p>
              </div>
            )}

            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <Save className="h-4 w-4 me-2" />}
              حفظ طريقة الدفع
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
```

In `frontend-admin/lib/api/client.ts`, delete the three `codCapBase?`, `codCapIncrement?` and `codCapMax?` lines from both the `getAdminPricingSettings` return type and the `updateAdminPricingSettings` parameter type.

In `frontend-admin/app/dashboard/settings/page.tsx:32`, change `label: "العربون"` to `label: "طريقة الدفع"`.

- [ ] **Step 4: Run the test and the typecheck.**

Run: `cd frontend-admin && npx tsx --test lib/settings/__tests__/payment-rules.test.ts && npx tsc --noEmit`
Expected: PASS. `grep -rn "codCap" frontend-admin --include=*.ts --include=*.tsx | grep -v node_modules` returns nothing.

- [ ] **Step 5: Commit.**

```bash
git add frontend-admin/lib/settings/payment-rules.ts frontend-admin/lib/settings/__tests__/payment-rules.test.ts frontend-admin/components/settings/OrderDepositRulesCard.tsx frontend-admin/lib/api/client.ts frontend-admin/app/dashboard/settings/page.tsx
git commit -m "feat(admin): «طريقة الدفع» card — deposit toggle, percent and live example

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Admin InstaPay link input with a live QR preview

**Files:**
- Modify: `frontend-admin/package.json` and `package-lock.json` (add `qrcode.react@4.2.0`)
- Modify: `frontend-admin/components/settings/tabs/SystemTab.tsx` (~43-66, ~120-130, ~223-240)

**Interfaces:**
- Consumes: `isValidInstapayLink` from `@/lib/settings/payment-rules` (Task 10).

- [ ] **Step 1: Install the pinned dependency.**

Run: `cd frontend-admin && npm install --save-exact qrcode.react@4.2.0`
Expected: `package.json` shows `"qrcode.react": "4.2.0"` (no caret). If npm reports a React 19 peer conflict, rerun with `--legacy-peer-deps`.

- [ ] **Step 2: Implement.** In `SystemTab.tsx`:

(a) Add imports:

```ts
import { QRCodeSVG } from "qrcode.react";
import { isValidInstapayLink } from "@/lib/settings/payment-rules";
```

(b) Add `instapayLink: string;` to `interface BankDetails` after `instapay`, and add `instapayLink: "",` to `EMPTY_BANK`.

(c) Add to `BANK_FIELDS`, after the InstaPay row:

```ts
  { key: "instapayLink", label: "رابط الدفع بإنستاباي", placeholder: "https://ipn.eg/S/…/instapay/…" },
```

(d) At the top of `handleSaveBank`, before `try {`, add:

```ts
    if (bank.instapayLink.trim() !== "" && !isValidInstapayLink(bank.instapayLink)) {
      toast.error("رابط إنستاباي لازم يكون رابط https من ipn.eg أو instapay.com.eg");
      return;
    }
```

(e) Directly after the closing `</div>` of the `grid gap-4 md:grid-cols-2` fields grid, and before the save-button row, add:

```tsx
          {bank.instapayLink.trim() !== "" &&
            (isValidInstapayLink(bank.instapayLink) ? (
              <div className="flex items-center gap-4 rounded-lg border p-4">
                <div className="rounded-md bg-white p-2">
                  <QRCodeSVG value={bank.instapayLink.trim()} size={112} />
                </div>
                <p className="text-sm text-muted-foreground">
                  ده الـ QR اللي العميل هيشوفه جنب زرار «ادفع بإنستاباي». امسحه بموبايلك واتأكد إنه بيفتح صفحة الدفع الصح قبل الحفظ.
                </p>
              </div>
            ) : (
              <p className="text-sm text-red-600">
                الرابط ده مش رابط إنستاباي صالح — لازم يبدأ بـ https://ipn.eg أو يكون على instapay.com.eg.
              </p>
            ))}
```

(f) Replace the `CardDescription` text `بيانات الحساب التي يحوّل إليها العملاء عربون الكبائن (تُعرض في صفحة الدفع).` with `بيانات الحساب اللي العملاء بيحوّلوا عليها ثمن الطلبات والعربون وشحن المحفظة، وبيسدّد عليها الموردين فواتير العمولة.`

- [ ] **Step 3: Typecheck, then check by hand.**

Run: `cd frontend-admin && npx tsc --noEmit && npm run lint`
Expected: PASS.

Then check in the browser: run `npm run dev` (port 3003) with the backend on 4422, and open Settings → System.
- A valid `https://ipn.eg/S/test/instapay/abc` shows the QR, and saving succeeds.
- `https://ipn.eg.evil.com/x` shows the red hint and blocks the save.

- [ ] **Step 4: Commit.**

```bash
git add frontend-admin/package.json frontend-admin/package-lock.json frontend-admin/components/settings/tabs/SystemTab.tsx
git commit -m "feat(admin): InstaPay payment link with live QR preview

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Client payment library, API method and types

**Files:**
- Create: `frontend-client/lib/payments/instapay.ts` and `frontend-client/lib/payments/instapay.test.ts`
- Create: `frontend-client/lib/payments/payment-options.ts` and `frontend-client/lib/payments/payment-options.test.ts`
- Modify: `frontend-client/lib/types/index.ts` (`OrderCompanyAccount` ~214, and add `PaymentOptions`)
- Modify: `frontend-client/lib/cabin/types.ts` (`CabinPaymentDetails` ~135)
- Modify: `frontend-client/lib/api/client.ts` (next to `createOrder`, ~229)

**Interfaces:**
- Produces:
  - `isValidInstapayLink(url: string): boolean`
  - `transferAmounts(total: number, depositPercent: number): { full: number; deposit: number; balance: number }`
  - `orderPaymentLabel(order: { paymentMethod?: string | null; depositPercent?: number | string | null }, locale: string): string | null`
  - `interface PaymentOptions { depositEnabled: boolean; depositPercent: number; bank: OrderCompanyAccount | null }`
  - `apiClient.getPaymentOptions(): Promise<PaymentOptions>`
  - `OrderCompanyAccount.instapayLink?: string` and `CabinPaymentDetails.instapayLink?: string`

- [ ] **Step 1: Write the failing tests.** Create `frontend-client/lib/payments/instapay.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { isValidInstapayLink } from "./instapay";

describe("isValidInstapayLink", () => {
  it("accepts real InstaPay links", () => {
    expect(isValidInstapayLink("https://ipn.eg/S/montra/instapay/AbC123")).toBe(true);
    expect(isValidInstapayLink("https://pay.instapay.com.eg/montra")).toBe(true);
  });

  it.each([
    "",
    "http://ipn.eg/S/x",
    "javascript:alert(1)",
    "https://ipn.eg.evil.com/x",
    "https://ipn.eg@evil.com/x",
    "https://ipn.eg:8443/x",
    "https://notinstapay.com.eg/x",
  ])("never renders %s as a pay button", (url) => {
    expect(isValidInstapayLink(url)).toBe(false);
  });
});
```

Create `frontend-client/lib/payments/payment-options.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { orderPaymentLabel, transferAmounts } from "./payment-options";

describe("transferAmounts", () => {
  it("quotes the deposit in whole pounds, like the server", () => {
    expect(transferAmounts(10050, 0.25)).toEqual({ full: 10050, deposit: 2513, balance: 7537 });
  });
  it("has no deposit when deposits are off", () => {
    expect(transferAmounts(10000, 0)).toEqual({ full: 10000, deposit: 0, balance: 10000 });
  });
  it("never quotes a deposit of 100%", () => {
    expect(transferAmounts(10000, 1).deposit).toBe(9900);
  });
});

describe("orderPaymentLabel", () => {
  it("labels FULL and DEPOSIT transfers in Arabic and English", () => {
    expect(orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: 1 }, "ar")).toBe("تحويل بنكي — كامل المبلغ");
    expect(orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: "0.2500" }, "ar")).toBe(
      "تحويل بنكي — عربون 25%، والباقي عند الاستلام",
    );
    expect(orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: 0.25 }, "en")).toBe(
      "Bank transfer — 25% deposit, balance on delivery",
    );
  });
  it("returns null for anything else so the caller falls back to the generic label", () => {
    expect(orderPaymentLabel({ paymentMethod: "CASH_ON_DELIVERY" }, "ar")).toBeNull();
    expect(orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: 0 }, "ar")).toBeNull();
  });
});
```

- [ ] **Step 2: Run them to verify they fail.**

Run: `cd frontend-client && npx vitest run lib/payments`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement.** Create `frontend-client/lib/payments/instapay.ts`:

```ts
/**
 * Same rule as the backend's isValidInstapayLink. The server already drops a
 * bad link; this second check means a tampered or stale value can never
 * render as a "pay now" button or QR code.
 */
export function isValidInstapayLink(url: string): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed === "" || trimmed.length > 500) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return false;
  const host = parsed.hostname.toLowerCase();
  return host === "ipn.eg" || host.endsWith(".instapay.com.eg");
}
```

Create `frontend-client/lib/payments/payment-options.ts`:

```ts
/** Mirrors OrdersService.resolvePaymentHold: amounts in whole pounds, deposit < 100%. */
export function transferAmounts(
  total: number,
  depositPercent: number,
): { full: number; deposit: number; balance: number } {
  const full = Math.max(0, Math.round(total));
  const percent = Number.isFinite(depositPercent) && depositPercent > 0 ? Math.min(depositPercent, 0.99) : 0;
  const deposit = Math.round(total * percent);
  return { full, deposit, balance: Math.max(0, full - deposit) };
}

/** "تحويل بنكي — كامل المبلغ" / "… عربون 25%، والباقي عند الاستلام"; null → use the generic label. */
export function orderPaymentLabel(
  order: { paymentMethod?: string | null; depositPercent?: number | string | null },
  locale: string,
): string | null {
  if (order.paymentMethod !== "BANK_TRANSFER") return null;
  const percent = Number(order.depositPercent ?? 0);
  const ar = locale === "ar";
  if (percent >= 1) return ar ? "تحويل بنكي — كامل المبلغ" : "Bank transfer — paid in full";
  if (percent > 0) {
    const p = Math.round(percent * 100);
    return ar ? `تحويل بنكي — عربون ${p}%، والباقي عند الاستلام` : `Bank transfer — ${p}% deposit, balance on delivery`;
  }
  return null;
}
```

In `frontend-client/lib/types/index.ts`, replace `OrderCompanyAccount` and add `PaymentOptions` below it:

```ts
/** Platform bank / InstaPay details the customer transfers payment to. */
export interface OrderCompanyAccount {
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  instapay?: string;
  /** Validated InstaPay payment link ("" when not set). */
  instapayLink?: string;
  notes?: string;
}

/** GET /public/payment-options — the same rules checkout enforces. */
export interface PaymentOptions {
  depositEnabled: boolean;
  /** Fraction, e.g. 0.25. 0 when deposits are off. */
  depositPercent: number;
  bank: OrderCompanyAccount | null;
}
```

In `frontend-client/lib/cabin/types.ts`, add `instapayLink?: string;` to `CabinPaymentDetails` after `instapay: string;`.

In `frontend-client/lib/api/client.ts`:
- Add `PaymentOptions` to the existing `@/lib/types` import. Find the import with `grep -n "from \"@/lib/types\"" frontend-client/lib/api/client.ts`; if there is none, add `import type { PaymentOptions } from "@/lib/types";`.
- Add after `createOrder`:

```ts
  /** How customers pay (full transfer / optional deposit) plus the platform bank & InstaPay details. Anonymous. */
  async getPaymentOptions(): Promise<PaymentOptions> {
    const response = await this.client.get("/public/payment-options");
    return response.data;
  }
```

- In `createOrder`'s parameter type, change `paymentMethod: string;` to `paymentMethod: "BANK_TRANSFER";` and `bankTransferAmount?: "FULL" | "DEPOSIT";` to `bankTransferAmount: "FULL" | "DEPOSIT";`.

- [ ] **Step 4: Run the tests.**

Run: `cd frontend-client && npx vitest run lib/payments`
Expected: PASS. Do **not** run `tsc` yet: `checkout/page.tsx` still passes the old types, and Task 14 fixes it.

- [ ] **Step 5: Commit.**

```bash
git add frontend-client/lib/payments/instapay.ts frontend-client/lib/payments/instapay.test.ts frontend-client/lib/payments/payment-options.ts frontend-client/lib/payments/payment-options.test.ts frontend-client/lib/types/index.ts frontend-client/lib/cabin/types.ts frontend-client/lib/api/client.ts
git commit -m "feat(client): payment options API, InstaPay link guard, transfer amounts and labels

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: InstapayPayBox, mounted on every "pay us" screen

**Files:**
- Modify: `frontend-client/package.json` and `package-lock.json` (add `qrcode.react@4.2.0`)
- Create: `frontend-client/components/payments/InstapayPayBox.tsx`
- Modify:
  - `frontend-client/components/orders/OrderPaymentReceiptCard.tsx`
  - `frontend-client/components/cabin/CabinDepositCard.tsx` (~225-234)
  - `frontend-client/components/wallet/WalletTopUpCard.tsx` (~31-37, ~128-142)
  - `frontend-client/components/services/booking/PaymentDetailsCard.tsx` (~91-100)

**Interfaces:**
- Consumes: `isValidInstapayLink` (Task 12).
- Produces: `<InstapayPayBox link={string | null | undefined} className?={string} />`. It renders `null` for a missing or invalid link.

- [ ] **Step 1: Install the pinned dependency.**

Run: `cd frontend-client && npm install --save-exact qrcode.react@4.2.0`
Expected: `"qrcode.react": "4.2.0"`. If there is a peer conflict, use `npm run install:fix -- --save-exact qrcode.react@4.2.0` (this project installs with `--legacy-peer-deps`).

- [ ] **Step 2: Create the component** `frontend-client/components/payments/InstapayPayBox.tsx`:

```tsx
"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { isValidInstapayLink } from "@/lib/payments/instapay";

interface InstapayPayBoxProps {
  /** The platform's InstaPay payment link, from companyAccount / payment details. */
  link?: string | null;
  className?: string;
}

/**
 * One-tap InstaPay payment: a button that opens the link (the InstaPay app
 * picks it up on mobile), a QR code of the same link for paying from another
 * phone, and a copy button. The QR is hidden on phones — the customer would be
 * scanning with the device they are holding. Renders nothing without a valid
 * link; the bank details above it remain the fallback.
 */
export function InstapayPayBox({ link, className }: InstapayPayBoxProps) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const [copied, setCopied] = useState(false);

  if (!link || !isValidInstapayLink(link)) return null;
  const href = link.trim();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (insecure context / permissions): the link is still on the button.
    }
  };

  return (
    <div className={cn("rounded-lg border border-border bg-card p-4", className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold text-foreground">
              {ar ? "ادفع بإنستاباي" : "Pay with InstaPay"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {ar
                ? "اضغط الزرار يفتحلك إنستاباي على حساب المنصة مباشرة، وبعد التحويل ارفع صورة الإيصال."
                : "Tap the button to open InstaPay on the platform account, then upload the receipt after you transfer."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="electric" size="sm">
              <a href={href} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" />
                {ar ? "ادفع بإنستاباي" : "Pay with InstaPay"}
              </a>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={copy}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? (ar ? "اتنسخ" : "Copied") : ar ? "انسخ الرابط" : "Copy link"}
            </Button>
          </div>
        </div>
        <div className="hidden shrink-0 rounded-md bg-white p-2 sm:block">
          <QRCodeSVG value={href} size={120} aria-label={ar ? "كود QR للدفع بإنستاباي" : "InstaPay payment QR code"} />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Mount it.**

`OrderPaymentReceiptCard.tsx`: add `import { InstapayPayBox } from "@/components/payments/InstapayPayBox";`. Replace the `order.companyAccount ? ( <div className="divide-y …">…</div> ) : (` branch with:

```tsx
          {order.companyAccount ? (
            <>
              <div className="divide-y divide-border rounded-lg border border-border bg-card px-4">
                <DetailRow label={ar ? "اسم البنك" : "Bank name"} value={order.companyAccount.bankName} />
                <DetailRow label={ar ? "اسم الحساب" : "Account name"} value={order.companyAccount.accountName} />
                <DetailRow label={ar ? "رقم الحساب" : "Account number"} value={order.companyAccount.accountNumber} />
                <DetailRow label={ar ? "الآيبان (IBAN)" : "IBAN"} value={order.companyAccount.iban} />
                <DetailRow label={ar ? "إنستاباي" : "InstaPay"} value={order.companyAccount.instapay} />
              </div>
              <InstapayPayBox link={order.companyAccount.instapayLink} className="mt-3" />
            </>
          ) : (
```

`CabinDepositCard.tsx`: add the same import, and replace `) : paymentDetails ? ( <BankDetailsRows rows={[…]} /> ) : (` with:

```tsx
          ) : paymentDetails ? (
            <>
              <BankDetailsRows
                rows={[
                  { label: t.cabinDeposit.bankName, value: paymentDetails.bankName },
                  { label: t.cabinDeposit.accountName, value: paymentDetails.accountName },
                  { label: t.cabinDeposit.accountNumber, value: paymentDetails.accountNumber },
                  { label: t.cabinDeposit.iban, value: paymentDetails.iban },
                  { label: t.cabinDeposit.instapay, value: paymentDetails.instapay },
                ]}
              />
              <InstapayPayBox link={paymentDetails.instapayLink} className="mt-3" />
            </>
          ) : (
```

`WalletTopUpCard.tsx`:
- Add the import, and add `instapayLink?: string;` to `interface CompanyAccount` after `instapay?: string;`.
- Inside the `{companyAccount && ( <div> … </div> )}` block, directly after the closing `</div>` of the `divide-y` rows container, add `<InstapayPayBox link={companyAccount.instapayLink} className="mt-3" />`.

`PaymentDetailsCard.tsx`:
- Add the import.
- Replace `{details ? ( <BankDetailsRows rows={[…]} /> ) : (` with the same `<>…<InstapayPayBox link={details.instapayLink} className="mt-3" /></>` wrapper around the existing `BankDetailsRows`, keeping its rows unchanged.

- [ ] **Step 4: Lint the changed components.**

Run: `cd frontend-client && npx vitest run lib/payments && npx eslint components/payments components/orders/OrderPaymentReceiptCard.tsx components/cabin/CabinDepositCard.tsx components/wallet/WalletTopUpCard.tsx components/services/booking/PaymentDetailsCard.tsx`
Expected: PASS. The full `tsc` runs after Task 14.

- [ ] **Step 5: Commit.**

```bash
git add frontend-client/package.json frontend-client/package-lock.json frontend-client/components/payments/InstapayPayBox.tsx frontend-client/components/orders/OrderPaymentReceiptCard.tsx frontend-client/components/cabin/CabinDepositCard.tsx frontend-client/components/wallet/WalletTopUpCard.tsx frontend-client/components/services/booking/PaymentDetailsCard.tsx
git commit -m "feat(client): InstaPay pay button + QR on every pay-us screen

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: Checkout — bank transfer only, FULL or DEPOSIT with real amounts

**Files:**
- Modify: `frontend-client/app/checkout/page.tsx`:
  - the `PaymentMethod` type (line 46)
  - state (~57-66)
  - a new effect
  - totals (~224-238)
  - submit (~287-325)
  - the payment card (~623-770)
  - the summary (~866-879)

**Interfaces:**
- Consumes: `apiClient.getPaymentOptions()`, `PaymentOptions` and `transferAmounts` (Task 12).

- [ ] **Step 1: Implement.**

(a) Delete `type PaymentMethod = "CASH_ON_DELIVERY" | "BANK_TRANSFER";`. Add these imports:

```ts
import type { PaymentOptions } from "@/lib/types";
import { transferAmounts } from "@/lib/payments/payment-options";
```

(b) Replace the comment and state from `// Selectable again. This was pinned to COD,` through the `bankTransferAmount` `useState` with:

```ts
  // No cash on delivery: every order is a transfer to the platform — the whole
  // total, or (when the admin allows it) a deposit with the balance in cash at
  // the door. The rules come from the same endpoint the bots read.
  const [bankTransferAmount, setBankTransferAmount] = useState<"FULL" | "DEPOSIT">("FULL");
  const [paymentOptions, setPaymentOptions] = useState<PaymentOptions | null>(null);
  useEffect(() => {
    apiClient
      .getPaymentOptions()
      .then(setPaymentOptions)
      .catch(() => setPaymentOptions(null)); // FULL only when the rules can't be read
  }, []);
  const depositEnabled = Boolean(paymentOptions?.depositEnabled);
  useEffect(() => {
    if (!depositEnabled) setBankTransferAmount("FULL");
  }, [depositEnabled]);
```

(c) Directly after the `estimatedLoyaltyDiscount` constant (before the skeleton `if (!mounted …) return`), add:

```ts
  const ar = locale === "ar";
  const checkoutTotal = Math.max(0, subtotal - estimatedLoyaltyDiscount + (shippingEstimate?.cost || 0));
  const amounts = transferAmounts(checkoutTotal, paymentOptions?.depositPercent ?? 0);
  const depositPercentLabel = Math.round((paymentOptions?.depositPercent ?? 0) * 100);
  const chosenAmount: "FULL" | "DEPOSIT" = depositEnabled ? bankTransferAmount : "FULL";
```

If a variable named `ar` already exists in the component (`grep -n "const ar " frontend-client/app/checkout/page.tsx`), reuse it and skip that line.

(d) In `apiClient.createOrder({…})`, replace the two lines `paymentMethod,` and `...(paymentMethod === "BANK_TRANSFER" ? { bankTransferAmount } : {}),` with:

```ts
        paymentMethod: "BANK_TRANSFER",
        bankTransferAmount: chosenAmount,
```

In `trackEvent(...)`, replace `payment_type: paymentMethod,` with `payment_type: chosenAmount === "DEPOSIT" ? "bank_transfer_deposit" : "bank_transfer_full",`. Replace:

```ts
      if (order.depositRequired || order.depositStatus === "PENDING") {
        router.push(`/orders/${order.id}`);
        return;
      }

      router.push("/orders");
```

with:

```ts
      // Every order waits for its transfer: the order page has the account,
      // the InstaPay button and the receipt upload.
      router.push(`/orders/${order.id}`);
```

(e) Replace the whole `{/* Payment method */} <Card> … </Card>` block (from that comment to the `</Card>` before `{/* Montra Guarantee — buyer protection */}`) with:

```tsx
            {/* Payment — transfer to the platform, full or deposit */}
            <Card>
              <CardContent className="p-6 pt-6">
                {sectionTitle(
                  <Wallet className="h-4 w-4" />,
                  3,
                  ar ? "طريقة الدفع" : "Payment method",
                  ar
                    ? "الدفع بتحويل بنكي أو إنستاباي على حساب المنصة. الطلب بيتأكد بعد ما الإدارة تراجع إيصال التحويل."
                    : "Pay by bank transfer or InstaPay to the platform account. Your order is confirmed once an admin verifies the receipt."
                )}
                <div className="space-y-2">
                  {(
                    [
                      {
                        key: "FULL" as const,
                        label: ar ? "تحويل كامل قيمة الطلب" : "Transfer the full order value",
                        amount: amounts.full,
                        hint: ar
                          ? "الطلب بيتسجّل مدفوع بالكامل أول ما الإدارة تأكد الإيصال، ومش هتدفع حاجة عند الاستلام."
                          : "The order is marked paid in full once an admin verifies the receipt; nothing to pay on delivery.",
                      },
                      ...(depositEnabled
                        ? [
                            {
                              key: "DEPOSIT" as const,
                              label: ar
                                ? `عربون ${depositPercentLabel}% والباقي عند الاستلام`
                                : `${depositPercentLabel}% deposit, balance on delivery`,
                              amount: amounts.deposit,
                              hint: ar
                                ? `هتحوّل ${formatCurrency(amounts.deposit)} دلوقتي، والباقي ${formatCurrency(amounts.balance)} بتدفعه كاش للمندوب عند الاستلام.`
                                : `Transfer ${formatCurrency(amounts.deposit)} now and pay the remaining ${formatCurrency(amounts.balance)} in cash on delivery.`,
                            },
                          ]
                        : []),
                    ]
                  ).map((option) => {
                    const selected = chosenAmount === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => setBankTransferAmount(option.key)}
                        aria-pressed={selected}
                        className={`flex w-full items-start gap-3 rounded-xl border-2 p-4 text-start shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                          selected ? "border-primary bg-accent/40" : "border-border bg-card hover:border-primary/50"
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            selected ? "border-primary" : "border-muted-foreground/40"
                          }`}
                        >
                          {selected && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{option.label}</span>
                            <span className="font-semibold tabular-nums">{formatCurrency(option.amount)}</span>
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{option.hint}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
                  <Landmark className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {ar
                    ? "بعد تأكيد الطلب هتلاقي بيانات حساب المنصة وزرار الدفع بإنستاباي ورفع الإيصال في صفحة الطلب."
                    : "After you place the order, the platform account, the InstaPay button and the receipt upload are on the order page."}
                </p>
              </CardContent>
            </Card>
```

(f) In the summary, replace the total expression `formatCurrency(Math.max(0, subtotal - estimatedLoyaltyDiscount + (shippingEstimate?.cost || 0)))` with `formatCurrency(checkoutTotal)`. Directly after that total's closing `</div>`, add:

```tsx
                <div className="mt-2 flex items-baseline justify-between text-sm">
                  <span className="text-muted-foreground">{ar ? "هتحوّل دلوقتي" : "Transfer now"}</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatCurrency(chosenAmount === "DEPOSIT" ? amounts.deposit : amounts.full)}
                  </span>
                </div>
```

(g) Run `grep -n "paymentMethod\|CASH_ON_DELIVERY" frontend-client/app/checkout/page.tsx`. Only the literal `paymentMethod: "BANK_TRANSFER"` should remain. If `Landmark` or `Wallet` became unused, eslint will say so; both are used above.

- [ ] **Step 2: Typecheck and lint.**

Run: `cd frontend-client && npx tsc --noEmit && npm run lint && npx vitest run`
Expected: PASS.

- [ ] **Step 3: Check by hand.** Run the stack (backend 4422, client 3004) with `order_deposit_enabled=1` and `order_deposit_percent=0.25`, and check checkout:
- It shows two options with EGP amounts. The deposit equals round(total × 0.25), and the "Transfer now" line follows the choice.
- Placing a DEPOSIT order redirects to `/orders/<id>`, which shows the deposit amount and the InstaPay box.
- Set `order_deposit_enabled=0` and reload: only FULL is shown.
- Keep a checkout tab open with DEPOSIT selected, switch deposits off in admin, then submit: the toast shows «الدفع بعربون مقفول حاليًا…».

- [ ] **Step 4: Commit.**

```bash
git add frontend-client/app/checkout/page.tsx
git commit -m "feat(client): checkout is bank transfer only — full or deposit with real amounts

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 15: Order page payment label and the balance line on the receipt card

**Files:**
- Modify: `frontend-client/app/orders/[id]/page.tsx` (~866-868)
- Modify: `frontend-client/components/orders/OrderPaymentReceiptCard.tsx` (the amount block)

**Interfaces:**
- Consumes: `orderPaymentLabel` (Task 12).

- [ ] **Step 1: Implement.**

In `app/orders/[id]/page.tsx`, add `import { orderPaymentLabel } from "@/lib/payments/payment-options";` and replace:

```tsx
                    {t.orders.paymentMethods[
                      order.paymentMethod as keyof typeof t.orders.paymentMethods
                    ] ?? humanizeEnum(order.paymentMethod)}
```

with:

```tsx
                    {orderPaymentLabel(order, locale) ??
                      t.orders.paymentMethods[order.paymentMethod as keyof typeof t.orders.paymentMethods] ??
                      humanizeEnum(order.paymentMethod)}
```

If `locale` is not destructured from `useI18n()` in that component, add it (`const { t, locale } = useI18n();`).

In `OrderPaymentReceiptCard.tsx`, replace the `{!isFullPrepayment && order.depositPercent ? ( <span …>…</span> ) : null}` block with:

```tsx
          {!isFullPrepayment && order.depositPercent ? (
            <div className="text-end text-xs text-muted-foreground">
              <p>
                {ar
                  ? `${Math.round(Number(order.depositPercent) * 100)}% من إجمالي الطلب`
                  : `${Math.round(Number(order.depositPercent) * 100)}% of the order total`}
              </p>
              <p className="mt-0.5">
                {ar
                  ? `والباقي ${formatCurrency(Math.max(0, Number(order.total) - Number(order.depositAmount ?? 0)))} كاش عند الاستلام`
                  : `Balance ${formatCurrency(Math.max(0, Number(order.total) - Number(order.depositAmount ?? 0)))} in cash on delivery`}
              </p>
            </div>
          ) : null}
```

Also change `const isFullPrepayment = (order.depositPercent ?? 0) >= 1;` to `const isFullPrepayment = Number(order.depositPercent ?? 0) >= 1;`, because Prisma Decimals arrive as strings. In the header copy, replace the non-full description `"طلبك محجوز حتى يصل التحويل. حوّل المبلغ إلى حساب المنصة أدناه ثم ارفع صورة الإيصال."` with `"طلبك محجوز لحد ما يوصل العربون. حوّله على حساب المنصة أو بإنستاباي، وبعدها ارفع صورة الإيصال. الباقي بتدفعه كاش عند الاستلام."`. Also update the comment `// Nothing owed (COD / not yet held)` to `// Nothing owed (historical COD, or already confirmed)`.

- [ ] **Step 2: Typecheck and lint.**

Run: `cd frontend-client && npx tsc --noEmit && npm run lint`
Expected: PASS.

- [ ] **Step 3: Commit.**

```bash
git add "frontend-client/app/orders/[id]/page.tsx" frontend-client/components/orders/OrderPaymentReceiptCard.tsx
git commit -m "feat(client): order page names FULL/DEPOSIT and the cash balance at the door

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 16: Marketing and legal copy — no more "cash on delivery"

**Files:**
- Modify: `frontend-client/lib/i18n/translations.ts`:
  - AR: faq6 ~890, faq7 ~895, point3 ~970, trust ~981
  - EN: ~1825, ~1830, ~1907, ~1918
- Modify: `frontend-client/app/terms/TermsContent.tsx` (~70-80), `frontend-client/app/terms/page.tsx` (7)
- Modify: `frontend-client/components/how-it-works/AfterYouOrder.tsx` (imports, `payments`, the grid, the deposit note)
- Modify: `frontend-client/components/shared/ValuePillars.tsx` (17-19, 39)
- Modify: `docs/MARKETING_PILLARS.md` (61, 63)

- [ ] **Step 1: Write the guard test first.** Create `frontend-client/lib/i18n/no-cod-copy.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * There is no cash on delivery (2026-09-26). The only honest "at the door"
 * copy left is the DEPOSIT balance ("والباقي عند الاستلام" / "balance on
 * delivery"); nothing may promise paying the whole order on arrival.
 */
const FILES = [
  "lib/i18n/translations.ts",
  "app/terms/TermsContent.tsx",
  "app/terms/page.tsx",
  "components/how-it-works/AfterYouOrder.tsx",
  "components/shared/ValuePillars.tsx",
];

describe("no cash-on-delivery promises in customer copy", () => {
  it.each(FILES)("%s", (file) => {
    const text = readFileSync(path.resolve(__dirname, "../..", file), "utf8");
    expect(text).not.toMatch(/ودفع عند الاستلام|الدفع عند الاستلام \/|الدفع نقداً عند الاستلام|cash on delivery —|and cash on delivery|Cash on delivery \/|Vodafone Cash|فودافون كاش|Fawry|فوري"/);
  });
});
```

`translations.ts` keeps `paymentMethods.CASH_ON_DELIVERY: 'الدفع عند الاستلام'` / `'Cash on delivery'` for historical orders. The patterns above do not match those two lines; confirm this after the edit.

- [ ] **Step 2: Run it to verify it fails.**

Run: `cd frontend-client && npx vitest run lib/i18n/no-cod-copy.test.ts`
Expected: FAIL on translations, terms, AfterYouOrder and ValuePillars.

- [ ] **Step 3: Replace the copy.**

`translations.ts` (AR):

```ts
      faq6: {
        question: 'ما هي طرق الدفع المتاحة؟',
        answer: 'الدفع بيكون بتحويل بنكي أو إنستاباي على حساب مونترا. تقدر تحوّل كامل قيمة الطلب، أو — لو العربون متاح — تحوّل عربون والباقي تدفعه كاش عند الاستلام. الطلب بيتأكد بعد ما نراجع إيصال التحويل.',
      },

      faq7: {
        question: 'هل لازم أدفع مقدّم؟',
        answer: 'أيوه، كل طلب بيتأكد بتحويل على حساب المنصة: إمّا كامل قيمة الطلب، أو عربون (لو متاح) والباقي كاش عند الاستلام. المشاريع الكبيرة وطلبات الكبائن ليها نظام دفعة مقدّمة خاص بيها.',
      },
```

- `point3: 'قطع أصلية موثّقة، وضمان، ودفع آمن على حساب المنصة — سمعتك في أمان',`
- `trust: { title: 'سعر شفّاف وأمان', description: 'سعر واحد عادل للجميع، ضمان استرجاع، ودفع آمن على حساب المنصة' },`

`translations.ts` (EN):

```ts
      faq6: {
        question: 'What payment methods are available?',
        answer: "Payment is by bank transfer or InstaPay to Montra's account. You can transfer the full order value or — when deposits are available — a deposit, paying the balance in cash on delivery. Your order is confirmed once we verify the transfer receipt.",
      },

      faq7: {
        question: 'Do I need to pay upfront?',
        answer: 'Yes. Every order is confirmed by a transfer to the platform account: either the full order value or, when available, a deposit with the balance paid in cash on delivery. Large projects and custom cabins have their own deposit terms.',
      },
```

- `point3: 'Genuine verified parts, guarantees, and secure payment through the platform — your reputation stays safe',`
- `trust: { title: 'Transparent pricing & safety', description: 'One fair price for everyone, return guarantees, and secure payment through the platform' },`

`app/terms/TermsContent.tsx`: replace section 3 with:

```tsx
    {
      icon: ShoppingCart,
      title: L("٣. الطلبات والدفع", "3. Ordering & payment"),
      paragraphs: [
        L(
          "الدفع على المنصّة بيكون بتحويل بنكي أو إنستاباي على حساب مونترا. تقدر تحوّل كامل قيمة الطلب، أو — لو المنصّة مفعّلة الدفع بعربون — تحوّل عربون بالنسبة المعروضة وقت الطلب وتدفع الباقي كاش عند الاستلام.",
          "Payment is by bank transfer or InstaPay to Montra's account. You can transfer the full order value or — when the platform offers deposits — a deposit at the percentage shown at checkout, paying the balance in cash on delivery."
        ),
        L(
          "الطلب بيفضل محجوز لحد ما نراجع إيصال التحويل ونتأكد إن المبلغ وصل، وبعدها بيتأكد ويبدأ التنفيذ. لو التحويل موصلش خلال المدة المحددة، الطلب بيتلغى تلقائياً.",
          "An order stays on hold until we verify the transfer receipt and confirm the money arrived; it is then confirmed and fulfilment starts. If the transfer doesn't arrive within the stated window, the order is cancelled automatically."
        ),
        L(
          "بمجرد تأكيد الطلب، تلتزم باستلامه ودفع أي مبلغ متبقي عند الوصول، ما لم تقم بإلغائه وفقاً لسياسة الإلغاء قبل الشحن.",
          "Once an order is confirmed, you commit to receiving it and paying any remaining balance on arrival, unless you cancel it in accordance with the cancellation policy before shipping."
        ),
      ],
    },
```

`app/terms/page.tsx`: change the description to:

`"شروط استخدام منصّة مونترا ماركت بليس: الحسابات، الطلبات والدفع بالتحويل البنكي أو إنستاباي، التزامات الموردين، سياسة الإرجاع، وحدود المسؤولية."`

`AfterYouOrder.tsx`:
- In the lucide import, replace `CreditCard,` and `Wallet,` with `Landmark,`, and keep `Banknote`.
- Replace `payments` with:

```ts
  const payments = [
    {
      icon: Landmark,
      title: L("تحويل بنكي أو إنستاباي", "Bank transfer or InstaPay"),
      desc: L("على حساب مونترا، وبنأكد الطلب بعد مراجعة الإيصال", "To Montra's account; we confirm your order once the receipt checks out"),
    },
    {
      icon: Banknote,
      title: L("عربون والباقي عند الاستلام", "Deposit, balance on delivery"),
      desc: L("لو العربون متاح: حوّل جزء دلوقتي والباقي كاش للمندوب", "When deposits are on: transfer part now, pay the rest in cash to the courier"),
    },
  ];
```

- Change `<div className="grid gap-4 sm:grid-cols-3">` to `<div className="grid gap-4 sm:grid-cols-2">`.
- In the deposit note, replace the `L(…)` text with:

```ts
            {L(
              "قد نطلب دفعة مقدّمة لحجز التوريد وبدء التنفيذ، والباقي عند التوصيل.",
              "we may ask for a deposit to reserve stock and start the work, with the balance due on delivery."
            )}
```

`ValuePillars.tsx`:
- Change the doc line `order with confidence + COD).` to `order with confidence + secure platform payment).`.
- Change the label to `label: locale === "ar" ? "ضمان ودفع آمن عبر المنصة" : "Guarantee + secure payment",`.

`docs/MARKETING_PILLARS.md`:
- Line 61 becomes `- **الكوبي:** «ضمان استبدال واسترجاع، دفع آمن عبر المنصة (تحويل بنكي أو إنستاباي)، وفلوسك محفوظة لحد ما الطلب يوصلك.»`
- Line 63 becomes `- **الإثبات:** ضمان استبدال واسترجاع · Escrow حتى التسليم · دفع بتحويل أو إنستاباي (كامل أو عربون) · شفافية كاملة.`

- [ ] **Step 4: Run the tests.**

Run: `cd frontend-client && npx vitest run && npx tsc --noEmit && npm run lint`
Expected: PASS. `lib/seo/product-meta.test.ts` already asserts that product meta never claims COD, and stays green.

- [ ] **Step 5: Commit.**

```bash
git add frontend-client/lib/i18n/translations.ts frontend-client/lib/i18n/no-cod-copy.test.ts frontend-client/app/terms/TermsContent.tsx frontend-client/app/terms/page.tsx frontend-client/components/how-it-works/AfterYouOrder.tsx frontend-client/components/shared/ValuePillars.tsx docs/MARKETING_PILLARS.md
git commit -m "copy: bank transfer / InstaPay only — remove cash-on-delivery, card, Vodafone Cash and Fawry claims

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 17: Update the business guide (BUSINESS_OVERVIEW.html)

This is a standing rule: after a business-logic change, update the Arabic guide in the same session.

**Files:**
- Modify: `BUSINESS_OVERVIEW.html`, at lines 325, 558, 1643, 1645, 1648-1656, 2995 and 3315 (found with `grep -n "عند الاستلام\|COD" BUSINESS_OVERVIEW.html`)

- [ ] **Step 1: Apply the edits.**
- **325** (SVG text): `💵 تحصيل قيمة الطلب كاش عند الاستلام` → `💳 تحويل مقدّم للمنصة (كامل أو عربون)`
- **558** (SVG): `١٠٬٥٠٠ ج عند الاستلام 💵` → `١٠٬٥٠٠ ج تحويل للمنصة 💳`. On line 557 in the same diagram, `العميل يدفع للمورّد كاش` → `العميل يحوّل للمنصة`.
- **3315** (SVG): `كاش عند الاستلام` → `الباقي كاش (لو عربون)`
- **1643** (summary): replace `تحصيل قيمة الطلب من العميل (الدفع عند الاستلام)، طلب عربون مقدّم للطلبات الكبيرة،` with `تحصيل قيمة الطلب من العميل بتحويل بنكي أو إنستاباي (كامل المبلغ أو عربون والباقي كاش عند الاستلام)،`
- **1645** (rules):
  - Replace the first `<li>` with `<li>مفيش دفع عند الاستلام: كل طلب بيتدفع بتحويل بنكي أو إنستاباي على حساب المنصة. أي طريقة تانية مرفوضة وقت إنشاء الطلب.</li>`
  - Replace the second `<li>` with `<li>العميل يختار: <b>تحويل كامل المبلغ</b> (الطلب بيبقى «مدفوع» أول ما الإدارة تأكد الإيصال) أو <b>عربون</b> بالنسبة اللي الإدارة محدداها (افتراضياً ٢٥٪، على أي حجم طلب) والباقي كاش للمندوب، والطلب بيبقى «مدفوع» لما يتسلّم. الإدارة تقدر تقفل العربون فيبقى كامل المبلغ بس.</li>`
  - Delete the two `<li>`s that start with `<b>سقف دفع-عند-الاستلام متدرّج لكل عميل:</b>` and `<b>عربون على الطلبات فوق السقف (مش رفض):</b>`, and insert `<li><b>كل طلب محجوز لحد تأكيد التحويل:</b> مايتسندش لأي مورّد قبل ما الإدارة تأكد وصول الفلوس أو تعفيه، ولو التحويل موصلش خلال المهلة الطلب بيتلغى تلقائياً ويرجع المخزون.</li>`
  - In the `<li>` `الفاتورة مابتتعملش إلا بعد تأكيد الدفع (عربون أو نقدية).`, leave the text unchanged.
- **1648-1656** (case card): replace `data-kw` with `"طلب بتحويل كامل المبلغ العميل بيحوّل كامل قيمة الطلب الإدارة بتأكد الإيصال والطلب بيتسجّل مدفوع ويتسند للمورّد."`, the title with `طلب بتحويل كامل المبلغ`, the trigger with `عميل بيختار تحويل كامل قيمة الطلب`, the steps with `<li>العميل بيعمل الطلب ويختار «تحويل كامل قيمة الطلب».</li><li>بيحوّل بنكي أو بإنستاباي ويرفع صورة الإيصال.</li><li>الإدارة بتأكد وصول المبلغ، الطلب بيتسجّل «مدفوع» ويتسند للمورّد.</li>`, and the outcome with `الطلب اتدفع مقدّم بالكامل ومفيش تحصيل عند الاستلام.`
- **2995**: `الطلبات تظل عند الاستلام (COD) ولا تُخصم من المحفظة تلقائيًا في النسخة الأولى؛` → `الطلبات بتتدفع بتحويل بنكي أو إنستاباي (كامل أو عربون) ولا تُخصم من المحفظة تلقائيًا في النسخة الأولى؛`

Keep the RTL layout and the theme classes (`.sn-*`, `.ed-*`, `.t-*`) untouched. Only text nodes change.

- [ ] **Step 2: Check it.** Open `BUSINESS_OVERVIEW.html` in a browser in both light and dark themes. The changed SVG labels must fit their boxes. If a label overflows, shorten it (for example `تحويل للمنصة 💳`).

- [ ] **Step 3: Commit.**

```bash
git add BUSINESS_OVERVIEW.html
git commit -m "docs(business): payment is prepaid transfer (full or deposit), no COD

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 18: Final verification

- [ ] **Step 1: Backend.**

Run: `cd backend && npx tsc --noEmit -p tsconfig.json && npx jest && npm run test:db:up && npm run test:e2e`
Expected: all green.

- [ ] **Step 2: Frontends.**

Run: `cd frontend-client && npx tsc --noEmit && npm run lint && npx vitest run && npm run build`
Then: `cd frontend-admin && npx tsc --noEmit && npx tsx --test lib/*/__tests__/*.test.ts && npm run build`
Expected: all green.

- [ ] **Step 3: Leftover sweep.**

Run: `grep -rn "cod_cap\|codCap\|COD_CAP\|logPaymentForDeliveredCOD\|resolveDepositRequirement" backend/src backend/test frontend-admin/lib frontend-admin/components frontend-client/lib frontend-client/app frontend-client/components`
Expected: no output.

Run: `grep -rn "CASH_ON_DELIVERY" backend/src --include=*.ts | grep -v "\.spec\.ts"`
Expected: only these historical-handling lines remain:
- `payment-method-label.ts`
- `order-payment.util.ts`
- `supplier-view.util.ts` (comment)
- `project-orders.service.ts` (out of scope)

- [ ] **Step 4: Manual smoke test.** With the local stack running, go through checkout end to end:
1. Place a DEPOSIT order.
2. On the order page, check the amount, the InstaPay button and the QR (desktop only).
3. Upload a receipt, then confirm it in admin.
4. As the admin, mark the sub-order SHIPPED and then DELIVERED.
5. The order reads PAID, and the trader portal still shows the amount to collect on that sub-order.

---

## Self-review notes (resolved inline)

- **Spec coverage.** Each spec item maps to a task:
  - DTO → T4
  - create/resolvePaymentHold/cap delete/copy → T4 and T5
  - delivery → PAID → T6
  - dues filters and helper → T3 and T6
  - cron copy, invoice/label, notification copy, cabin label → T7
  - public endpoint → T2
  - admin card → T10
  - InstaPay data and validation → T1
  - admin link and QR → T11
  - InstapayPayBox and mounts → T13
  - checkout → T14
  - order pages → T15
  - copy → T16
  - tests (unit, rewritten e2e, shared helper, new full-cycle e2e) → T4, T6, T7, T8 and T9
  - Part B consumption → T2 (exported)
- **Spec-listed unit specs.** The spec names `orders.service.spec.ts`, `supplier-view.util.spec.ts` and `shipping-finalization.spec.ts`; all three are covered in T4, T6 and T7.
- **Type consistency.** These names are used identically everywhere: `resolvePaymentHold(total, bankTransferAmount)`, `getOrderDepositPolicy → { enabled, percent, configuredPercent }`, `PaymentOptions { depositEnabled, depositPercent, bank }`, `collectsCashOnDelivery`, `settlesOnDelivery`, `amountDueOnDelivery`, `ORDER_PAYMENT_SELECT`, `COLLECTS_CASH_ORDER_WHERE`, `logPaymentForDeliveredBalance`, `postOrder`, `confirmOrderPayment`, `placeConfirmedOrder`.
