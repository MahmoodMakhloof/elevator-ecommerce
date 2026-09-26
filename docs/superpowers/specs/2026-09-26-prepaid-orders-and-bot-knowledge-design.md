# Prepaid orders + chatbot knowledge upgrade — design

Date: 2026-09-26
Status: approved in conversation, awaiting written-spec review

Two sub-projects, built in this order. Part B reads the settings Part A defines,
so the bots never contradict checkout.

---

## Part A — No cash on delivery

### Decisions (from the owner)

- **No COD for new orders.** Every order is paid by bank transfer / InstaPay to the platform.
- Two dashboard settings drive payment:
  - `order_deposit_enabled` (0/1)
  - `order_deposit_percent` (e.g. 0.25)
- **Deposit enabled:** the customer chooses **FULL** (the whole total) or **DEPOSIT** (percent × total). The deposit applies to **any** order size.
- **Deposit disabled:** FULL only.
- **The balance of a DEPOSIT order is cash at delivery**, collected by the courier/supplier (option أ). So the existing "supplier collected cash, owes the margin" dues logic still applies to that balance.
- **Customer trust auto-block stays.**
- **Existing orders are left untouched.** Pre-launch data is disposable, so there is no backfill and no enum migration. `CASH_ON_DELIVERY` stays in the Prisma enum as historical-only, the same way `CARD` and `MOBILE_WALLET` did.

### Backend

**`orders/dto/create-order.dto.ts`**
- `paymentMethod` accepts `BANK_TRANSFER` only (COD is rejected with an Arabic 400).
- `bankTransferAmount` is required: `FULL | DEPOSIT`.
- The Swagger example becomes `BANK_TRANSFER`.

**`orders.service.ts`**
- `create()`: the default method becomes `BANK_TRANSFER`. There is no COD fallback.
- `resolvePaymentHold()`:
  - **FULL:** `depositPercent = 1`, amount = total, `DepositStatus.PENDING`. This is unchanged.
  - **DEPOSIT:** if `order_deposit_enabled != 1`, reject with a 400 (the Arabic message says the deposit is closed and asks for full payment). Otherwise, percent = `order_deposit_percent`, clamped to (0, 0.99], PENDING.
  - This fixes today's bug where DEPOSIT on an under-cap order produced no hold.
- `resolveDepositRequirement()` and the COD cap (`cod_cap_base_egp` / `increment` / `max`) are deleted.
- The copy that mentions "حد الدفع عند الاستلام" (in the create() response message and `notifyDepositRequired`) is rewritten for FULL and DEPOSIT.

**Delivery → PAID** (`sub-orders.service.ts` ~3026, `logPaymentForDeliveredCOD`)
- The condition "method is COD" becomes "the order still has an unpaid balance". That covers COD, which is historical, plus `BANK_TRANSFER` with `depositPercent < 1` and the deposit CONFIRMED.
- The function is renamed to `logPaymentForDeliveredBalance`.
- Result: DEPOSIT orders become `PAID` on delivery.

**Dues/commission** (`payments/financial.service.ts` :281, 341, 414, 532, 636)
- The predicate `paymentMethod: "CASH_ON_DELIVERY"` means "the supplier collected cash". It becomes a shared helper, `collectsCashOnDelivery(order)`, that returns true for COD or for a BANK_TRANSFER deposit order.
- Where the check is a Prisma `where`, it becomes an `OR` filter: `paymentMethod = COD` OR (`paymentMethod = BANK_TRANSFER` AND `depositPercent < 1`).
- The dues amount must still go through `computePlatformDues()`. The deposit share already sits with the platform (cabin deposit escrow already made dues-from-deposit atomic), so the existing deposit-offset logic is reused, not reimplemented.

**Other code**
- The hold-expiry cron message at :105 says "العربون". It becomes neutral wording ("التحويل"), because FULL orders are held as well.
- `payments/invoice.service.ts:388` and `common/payment-method-label.ts` get labels for FULL and DEPOSIT bank transfers.
- The copy in `notifications.service.ts:106` and `sub-orders.service.ts:2986` ("المطلوب عند الاستلام") shows the balance only when there is one.
- **Out of scope:**
  - Cabin orders (they keep their own `cabin_deposit_percent` flow). Only the hard-coded COD label at `cabin-orders.service.ts:180` changes to `BANK_TRANSFER`.
  - The project-orders flow.

**Public read of payment settings.** A new public endpoint, `GET /public/payment-options`, returns:

```json
{ "depositEnabled": true, "depositPercent": 0.25, "bank": { "…": "…" } }
```

- It reuses `getPlatformBankDetails`.
- Checkout uses it, and Part B's bot reads the same service method.

### Admin dashboard

`frontend-admin/components/settings/OrderDepositRulesCard.tsx` is renamed to **"طريقة الدفع"**:
- a toggle, "السماح بدفع عربون"
- a percent input
- a live example ("طلب بـ 10,000 ج → عربون 2,500 ج")

The three COD-cap inputs, and their DTO fields and admin.service upserts, are removed. The labels are in Arabic.

### Customer site

**Checkout** (`app/checkout/page.tsx`)
- The COD option is removed. Bank transfer is the only method.
- The FULL/DEPOSIT choice appears only when `depositEnabled`, with the real EGP amounts.
- FULL is the default.

**Order pages**
- The method label says "تحويل بنكي — كامل المبلغ" or "تحويل بنكي — عربون X%، والباقي عند الاستلام".

**Copy** (Arabic and English)
- `translations.ts` faq6, faq7, point3 and trust.description.
- The terms page (the text and the meta description).
- `AfterYouOrder.tsx`: remove card, Vodafone Cash and Fawry.
- `ValuePillars.tsx`: "دفع عند الاستلام" becomes "دفع آمن عبر المنصة" (wording to be confirmed in the plan).

### InstaPay payment link + QR (owner request 2026-09-26)

**Data**
- `platform_bank_details` gains `instapayLink`: an InstaPay payment link such as `https://ipn.eg/S/<alias>/instapay/<code>`.
- Validation in `platform-settings.util.ts`, `isValidInstapayLink()`: `https:` only, and the host must be `ipn.eg` or `*.instapay.com.eg`.
  - An invalid link is rejected on admin save (400) and dropped on read, so a tampered setting can't become a phishing link.
- It is carried in `getPlatformBankDetails`, `/public/payment-options` and every `companyAccount` payload.

**Admin**
- `frontend-admin/components/settings/tabs/SystemTab.tsx` gets an "رابط الدفع بإنستاباي" input next to the InstaPay handle, with a live QR preview.

**Customer site**
- New `frontend-client/components/payments/InstapayPayBox.tsx`:
  - a primary "ادفع بإنستاباي" button (it opens the link; on mobile the InstaPay app handles it)
  - a QR code of the same link, generated client-side with `qrcode.react` (the new dependency, exact version pinned)
  - a copy-link button
- It renders `null` when there is no valid link. The existing text details remain.
- The QR is hidden below the `sm` breakpoint, since the customer would be scanning with the same phone. The button always shows.
- It is mounted in:
  - `components/orders/OrderPaymentReceiptCard.tsx`
  - `components/cabin/CabinDepositCard.tsx`
  - `components/wallet/WalletTopUpCard.tsx`
  - `components/services/booking/PaymentDetailsCard.tsx`

**Bots**
- The company card's payment line and `get_company_info("payment")` include the link as plain text. There is no QR on WhatsApp.

### Tests

- **Unit:** `isValidInstapayLink` (accepted and rejected hosts, http, javascript:). `orders.service.spec.ts` (replace the cap tests with FULL/DEPOSIT/disabled), `supplier-view.util.spec.ts`, and `shipping-finalization.spec.ts`. They cover the delivered-balance → PAID rule and the `collectsCashOnDelivery` helper.
- **E2E:**
  - `fake-order-protection` and `order-fulfillment-control` are rewritten around the new rule.
  - The ~12 specs that create COD orders switch to BANK_TRANSFER, via a shared test helper that places an order and confirms its deposit.
  - The commission/dues e2e specs must stay green for DEPOSIT orders.
- A new e2e for the full cycle: DEPOSIT order → receipt → admin confirm → deliver → PAID, with dues accrued exactly once.

---

## Part B — Bots that know everything, cheaply

Both channels share `ChatService`, so each change lands once. The model is OpenAI (`OPENAI_MODEL`, default `gpt-4o-mini`).

### B1. Company card (in the system prompt, ≤ ~300 tokens)

`chat/knowledge/company-card.service.ts`: `getCompanyCard(): Promise<string>`.
- **Built from settings:** name (Montra), phone, WhatsApp, email, working hours, site URL, one line per service (installation, repair, maintenance contract, modernization, cabin designer, projects/BOM), payment summary (from Part A's service), returns 14 days, and "invoices include 14% VAT".
- Cached in memory for 5 minutes.
- Appended after the static prompt. The order is: static instructions → KB index → company card → (per-request) conversation summary. This keeps the longest stable prefix cacheable.

### B2. Tool `get_company_info(topic)`

- **Topics:** `payment | shipping | returns_warranty | services | cabins | projects | contact`.
- Each returns about 200–400 tokens of live settings plus fixed text, with the relevant page URL.
  - Example: `services` → the inspection fee per type (per-governorate note), the 30% execution deposit, the fee deducted on installation, and `/services/book`.
  - `shipping` → size-class ranges, and "the exact cost is calculated at checkout by governorate".
- There is no delivery-time promise, because none is documented.

### B3. Part-type encyclopedia — tool `get_part_knowledge(type)`

- **Data:** `chat/knowledge/part-knowledge.ts`, a static typed array of about 45 entries across the 9 real taxonomy roots.
- **Each entry:** `key`, `nameAr`, `aliases[]` (dialect and English names), `category`, `whatItDoes`, `keySpecs[]`, `askBeforeRecommending[]`, `commonFailures[]`, `guideSlugs[]`.
- The prompt carries only an index line per entry (`key: nameAr (aliases)`).
- **Generation:** drafted from the catalog taxonomy and the 26 maintenance guides, then reviewed by the owner before merge. It contains **no prices and no model codes**.
- A spec test validates the shape, uniqueness, that guide slugs exist in `MAINTENANCE_GUIDES`, and that the entries are free of digits that look like prices.

### B4. Conversation memory

**Summarizer** (`chat/memory/conversation-summarizer.ts`)
- One call with no system KB and no tools: `(previousSummary, droppedMessages) → summary`.
- The summary is at most 500 characters and in Arabic.
- The instructions say to keep the parts discussed, the customer's specs, city and intent, and to exclude phone numbers and addresses.
- Model: `OPENAI_SUMMARY_MODEL` (default = `OPENAI_MODEL`).

**WhatsApp**
- New `WhatsAppConversation.summary String? @db.Text` and `summaryUpdatedAt DateTime?` (migration).
- `HISTORY_LIMIT` goes from 12 to 8.
- When ≥ 8 stored messages fall outside the window and are newer than `summaryUpdatedAt`, the summary is refreshed first.
- The summary is ignored (and cleared) after 7 days without inbound messages.

**Web**
- The DTO accepts an optional `summary` (≤ 1000 chars, treated as untrusted user-side context).
- The backend keeps the last 8 messages. When the client sent more, it summarizes the overflow and returns `summary` in the response. The client stores it in state and sends it next turn.
- There is no server storage for guests.

**Both channels**
- The summary is injected as a clearly labelled context block ("ملخص ما سبق من المحادثة — قد يكون ناقصاً").
- "Recently discussed products": the names and slugs of the last 5 parts returned by `search_parts`/`get_part_details`, taken from the tool log and appended to the summary block. This costs no LLM tokens.

### B5. Cleanup

- `ELEVATOR_FAULTS_KB` `CATALOG_CATEGORIES` go from 7 legacy names to the 9 taxonomy roots.
- The seed `company.name` becomes `Montra`, and `support_email` becomes `info@montralift.com` (seed plus an admin note; prod values are edited in the dashboard).
- New prompt rules:
  - Never invent a number, price, fee, policy or delivery time.
  - When unknown, point to the phone/WhatsApp or the word "موظف".
  - Payment facts come only from the card or the tool.

### Cost guardrails

- A unit test asserts that the static system prompt (instructions, KB index and encyclopedia index, without the company card) stays under a fixed character budget, so it can't silently grow.
- Summarizer calls happen at most once per 8 overflowed messages.

### Tests

- **Unit:**
  - the company card from mocked settings, including deposit on and off
  - each `get_company_info` topic
  - encyclopedia validation
  - summarizer trigger rules (window, 7-day expiry)
  - web DTO summary bounds
  - the prompt budget
- **E2E:** `/chat/message` with >8 messages returns a `summary`, and the WhatsApp reply path persists `summary`. The LLM is mocked in both.

## Out of scope

- Vector RAG.
- Enriching the product descriptions of 1,291 items (a separate SEO/catalog project).
- A WhatsApp provider change.
- Changes to the cabin and project payment flows.
