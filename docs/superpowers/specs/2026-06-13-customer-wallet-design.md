# Customer Wallet — Design Spec

**Date:** 2026-06-13
**Branch context:** `feature/composite-offers`
**Status:** Approved scope, ready for implementation planning

---

## ملخص بالعربي (Overview)

محفظة للعملاء تشتغل كـ **دفتر قيود (ledger)**: قيود موجبة (كاش باك / تعويض / مرتجع / شحن) وقيود سالبة (غرامات: فشل توصيل، مصادرة عربون). الرصيد يقدر يبقى **سالب = مديونية** تمنع الطلبات الجديدة لحد ما تتسوّى.

**قرار جوهري:** النسخة الأولى **بدون أي بوابة دفع** (لا Paymob ولا كروت). التمويل عن طريق **تحويل بنكي / InstaPay + تأكيد يدوي من موظف مالي**. السبب: بوابات الدفع بتاخد نسبة (الكارت 2.75%+3ج، وInstaPay محدود بـ70 ألف للعملية و400 ألف شهرياً ومش بيشيل المبالغ الكبيرة)، والأولوية إننا مندفعش رسوم بوابة + نمسك الفلوس فعلاً في حساب الشركة. الأوتوماتيك مش مطلوب.

قيمة الطلب نفسها **تفضل COD** وعمرها ما تعدّي على المحفظة أو أي بوابة — المحفظة بتلمس التسويات الصغيرة بس.

---

## 1. Goals & Non-Goals

### Goals (v1)
- A per-customer wallet backed by an auditable transaction ledger.
- Credit money in: **cashback**, **compensation**, **refunds**, and **manual bank-transfer top-ups**.
- Debit money out: **penalties** (customer-fault delivery failure, deposit forfeiture).
- Allow a **negative balance (debt)** that **blocks new orders** until settled.
- Settlement via **bank transfer / InstaPay with manual confirmation** by a finance employee — **zero payment-gateway fees**.
- Full admin/finance tooling to confirm top-ups and post manual entries.

### Non-Goals (explicitly deferred — see §11)
- Any payment gateway (Paymob/cards) or automatic top-up confirmation.
- Paying for order totals from the wallet (orders stay COD). The wallet never holds order value.
- Self-service withdrawal/payout to a customer's bank.
- Auto-forfeiture of large-order deposits wired into checkout (manual debit only in v1).
- Auto-refund-to-wallet on return completion (manual credit only in v1).

---

## 2. Why this design

The platform is **COD-only** with **no online payment rail today**, so there is currently no way to (a) return money to a customer or (b) collect a penalty. The wallet closes both gaps with a single ledger:

- **Cashback/compensation** become positive ledger entries instead of bank wires.
- **Penalties** become negative ledger entries; a negative balance reuses the existing order-blocking concept (`CustomerTrustStatus`).

The funding mechanism deliberately avoids gateways. Manual bank-transfer confirmation already exists in this codebase for cabin-order deposits (`DepositStatus`: `PENDING → RECEIPT_SUBMITTED → CONFIRMED`, with `receiptUrl` + admin `performedById`). The wallet **mirrors that proven pattern** rather than inventing a new one.

---

## 3. Data Model (Prisma additions)

Money is stored as `Float` in **EGP** to match existing money fields (`TraderLedger`, `DepositTransaction`, `Order`). All arithmetic is rounded to 2 decimals via a shared helper to avoid float drift.

### Enums

```prisma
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
  CONFIRMED         // finance verified funds in the company account → credited
  REJECTED          // finance rejected (no funds / mismatch)
  CANCELLED         // customer cancelled before confirmation
}
```

### Models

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
  amount        Float             // positive magnitude; sign implied by `type`
  balanceBefore Float
  balanceAfter  Float
  reference     String?           // related orderId / subOrderId / returnId / topupId
  topupId       String?           @unique // set for TOPUP entries → idempotency guard
  description   String?           @db.Text
  createdById   String            // finance/admin userId, or "SYSTEM" for auto entries
  createdAt     DateTime          @default(now())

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
  referenceCode   String            @unique // shown to customer to put in transfer note
  proofImageUrl   String?           // customer-uploaded receipt
  status          WalletTopupStatus @default(PENDING)
  reviewedById    String?           // finance userId who confirmed/rejected
  reviewedAt      DateTime?
  rejectionReason String?           @db.Text
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  @@index([status])
  @@index([walletId])
  @@map("wallet_topups")
}
```

### Existing models touched
- `User` — add back-relation `wallet CustomerWallet?`.
- `UserRole` — add `FINANCE` (see §7).

The company bank/InstaPay account details shown to the customer come from **platform settings** (`platform-settings.util.ts` already defines `PLATFORM_BANK_DETAILS`), not from per-top-up rows.

---

## 4. Money rules & invariants

1. **Single mutation path.** Every balance change goes through `WalletService.applyEntry()`. No service writes `balance` or inserts a `WalletTransaction` directly.
2. **Atomic + serialized.** `applyEntry()` runs inside `prisma.$transaction` with a pessimistic lock on the wallet row (`SELECT ... FOR UPDATE`) so concurrent entries compute `balanceBefore/After` correctly and the cached `balance` never races.
3. **Cached balance == ledger sum.** `balance` is updated in the same transaction as the entry. A reconciliation check (`sum(CREDIT) - sum(DEBIT) == balance`) is available for tests/an admin audit endpoint.
4. **Amounts are positive magnitudes;** direction is carried by `type`. Reject `amount <= 0`.
5. **Negative balance is allowed** (debt). There is no overdraft limit in v1; debt simply blocks new orders.
6. **Top-up credit is idempotent.** The unique `topupId` on `WalletTransaction` guarantees a top-up can produce at most one CREDIT, even if confirm is called twice.
7. **Order value never enters the wallet or a gateway.** Orders remain COD.

---

## 5. Flows

### 5.1 Top-up (manual bank transfer / InstaPay)
1. Customer calls **create top-up** with `amount` + `method`. System generates a unique `referenceCode`, returns it plus the **company account details** (from platform settings). Status `PENDING`.
2. Customer transfers the money from their own bank/InstaPay app, putting `referenceCode` in the note.
3. Customer **uploads the receipt** → status `RECEIPT_SUBMITTED` → appears in the finance queue.
4. Finance employee **verifies against the actual company bank statement** (the uploaded image is a convenience, not the source of truth), then **confirms** → a `TOPUP` CREDIT entry is posted and status → `CONFIRMED`. Or **rejects** with a reason → `REJECTED`.
5. If the customer was blocked by a negative balance, the credit may bring them back to ≥ 0 and unblock new orders automatically.

### 5.2 Penalty — customer-fault delivery failure
- The existing customer-fault failure mechanism (increments `failedDeliveries`, may set `trustStatus`) gains a hook that posts a `PENALTY_FAILED_DELIVERY` **DEBIT** of a **flat fee read from platform settings** (a new settings key; setting it to `0` disables the auto-penalty). `createdById = "SYSTEM"`, `reference = subOrderId`.
- An admin can reverse a wrongly-applied penalty via an `ADJUSTMENT` CREDIT (audited).

### 5.3 Penalty — deposit forfeiture (manual in v1)
- When a large-order deposit is forfeited (existing `DepositStatus.FORFEITED` decision), finance posts a `DEPOSIT_FORFEIT` **DEBIT** manually, referencing the order. Full automatic wiring into the order/checkout flow is **Phase 2**.

### 5.4 Compensation / cashback / refund (manual credits)
- Finance/admin posts a **CREDIT** with reason `COMPENSATION`, `CASHBACK`, or `REFUND`, a **required note**, and an optional `reference` (orderId/returnId). Audited via `createdById`.

### 5.5 Negative-balance order block
- Order creation (sub-orders and project orders) gains a guard: if the customer's wallet `balance < 0`, **reject** with a clear localized error ("Your wallet has an outstanding balance; please settle it to place new orders") and a pointer to top-up.
- This is a **balance check at order creation**, kept separate from `trustStatus` so the two anti-abuse mechanisms stay independent and composable.

---

## 6. Services & modules

New `WalletModule` (backend/src/wallet/):
- **`WalletService`** — core ledger: `getOrCreateWallet(userId)`, `getBalance(userId)`, `applyEntry(...)` (atomic, locked), thin `credit()` / `debit()` wrappers, `reconcile(userId)`.
- **`WalletTopupService`** — `createTopup`, `submitReceipt`, `confirmTopup` (idempotent), `rejectTopup`, `cancelTopup`, queue listing.
- **`WalletController`** — customer endpoints.
- **`WalletAdminController`** — finance/admin endpoints.

Integration points (small, additive):
- **Order-creation guard** in the sub-orders and project-orders services → call `WalletService.getBalance` (or a `assertCanOrder`).
- **Delivery-failure penalty hook** where customer-fault failures are recorded today.
- **Platform settings** keys: company account details, failed-delivery penalty amount, penalty enabled flag.

---

## 7. Roles & permissions

The user will appoint a dedicated employee to confirm transfers — separation of duties matters for money handling. Add **`UserRole.FINANCE`**:
- `FINANCE` can: view the top-up queue, confirm/reject top-ups, post manual credits/debits, view any customer's wallet/ledger.
- `ADMIN` inherits all `FINANCE` capabilities.
- `CUSTOMER` can only see and act on **their own** wallet.

Adding one enum value + guarding the new endpoints is low-risk and contained to the new module's controllers.

---

## 8. API surface

### Customer (`/wallet`, role CUSTOMER, own wallet only)
- `GET /wallet` — balance + summary.
- `GET /wallet/transactions?page=` — paginated ledger.
- `POST /wallet/topups` — body `{ amount, method }` → returns `{ topup, referenceCode, companyAccount }`.
- `POST /wallet/topups/:id/receipt` — multipart upload → status `RECEIPT_SUBMITTED`.
- `POST /wallet/topups/:id/cancel`.
- `GET /wallet/topups?status=` — own top-ups.

### Finance/Admin (`/admin/wallet`, role FINANCE|ADMIN)
- `GET /admin/wallet/topups?status=RECEIPT_SUBMITTED` — review queue.
- `POST /admin/wallet/topups/:id/confirm` — idempotent → posts TOPUP credit.
- `POST /admin/wallet/topups/:id/reject` — body `{ reason }`.
- `POST /admin/wallet/:userId/credit` — body `{ amount, reason, note, reference? }`.
- `POST /admin/wallet/:userId/debit` — body `{ amount, reason, note, reference? }`.
- `GET /admin/wallet/:userId` — wallet + ledger + reconciliation status.

All mutating endpoints record `createdById` / `reviewedById`.

---

## 9. UI

### Customer (frontend-client / "Montra Marketplace")
- **Wallet page:** current balance (clear visual state for debt vs credit), transaction history with reason labels (Arabic), and a **"Top up"** action.
- **Top-up flow:** enter amount → choose method → screen shows company account details + the unique reference code + upload-receipt step → pending state until finance confirms.
- **Order-blocked state:** when blocked by debt, checkout shows a clear message + a link to settle via top-up.

### Finance/Admin (frontend-admin)
- **Top-up review queue:** pending receipts with the proof image, amount, reference code, customer; confirm / reject (with reason).
- **Customer wallet view:** full ledger, balance, reconciliation indicator, and **manual credit/debit** form (reason dropdown + required note).

Localization follows the existing i18n (`translations.ts`); all customer-facing reason labels and errors are Arabic-first.

---

## 10. Concurrency, integrity & edge cases

- **Race safety:** all entries serialized per-wallet via row lock inside a transaction.
- **Idempotent confirm:** confirming an already `CONFIRMED`/`REJECTED` top-up is a no-op error; only `PENDING`/`RECEIPT_SUBMITTED` → `CONFIRMED` posts a credit; enforced by the unique `topupId` on the credit entry.
- **No negative amounts;** reason/`type` must be consistent (e.g., `PENALTY_*` ⇒ DEBIT).
- **Manual entries require a note** for audit.
- **User retention:** wallet + ledger are retained for audit even if a user is deactivated.
- **Reconciliation:** an audit endpoint/test asserts `balance == sum(CREDIT) - sum(DEBIT)`.
- **EGP only;** `currency` is a forward-compat field, not multi-currency logic in v1.

---

## 11. Out of scope / Phase 2 (documented decisions)

- **Payment gateway / auto-confirmation (Paymob, cards).** Deferred deliberately. Card ≈ 2.75% + 3 EGP; InstaPay-via-gateway has a capped fee (~0.1%, max ~20 EGP) but InstaPay caps the *customer* at 70k/transaction, 120k/day, 400k/month — unsuitable for large amounts. If ever added, it slots in as another funding "method" reusing the same `WalletTopup` lifecycle (with a webhook + HMAC confirmation replacing the manual step).
- **Deposit ↔ wallet checkout integration + auto-forfeit.** v1 handles deposit forfeiture as a manual DEBIT.
- **Self-service withdrawal/payout.** v1 handles cash-out as a rare manual `ADJUSTMENT` debit + offline bank payout.
- **Auto-refund-to-wallet on return completion.** v1 uses a manual `REFUND` credit.
- **Virtual IBAN auto-reconciliation.**

---

## 12. Testing strategy

Follows the existing framework (unit + e2e against real MySQL).

- **Unit (`WalletService`):** credit/debit math, `balanceBefore/After`, negative balance allowed, reject non-positive amounts, idempotent top-up confirm, reconciliation, penalty hook amount from settings, order guard (`balance < 0` blocks).
- **e2e:** full top-up lifecycle (create → receipt → confirm → balance credited); reject path; manual credit/debit by FINANCE; order **blocked** when balance negative, then **unblocked** after a confirming top-up; customer-fault delivery failure posts the configured penalty debit; authorization (a customer cannot touch another customer's wallet; CUSTOMER cannot hit admin endpoints).

---

## 13. Follow-ups (non-blocking)

- Update `BUSINESS_OVERVIEW.html` (Arabic business guide) with the wallet subsystem.
- Add wallet terms (top-up, debt, penalties, no cash-out by default) to the customer-facing legal/terms text.
