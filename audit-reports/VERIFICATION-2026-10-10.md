# Verification audit — 2026-10-10

Baseline: `master` @ `0fdbe4b`. Work branch: `ccr-3fd625c6-kcd4i9`. Nothing was merged into master and nothing was deployed. No production or staging data was touched.

The older reports in this folder (`00`–`12`, `PRE-PRODUCTION-AUDIT-2026-09-19.md`, `REMEDIATION_STATUS.md`) are historical leads. Every item below was re-verified against the current code, and its status here reflects that check, not the older reports.

**Statuses used:**
- **Fixed:** reproduced, then fixed.
- **Already fixed:** fixed in the current code before this audit.
- **Decision:** a confirmed gap that needs a business decision.
- **Not reproduced:** includes the evidence.

**Reproduction method.** The bugs were reproduced against the original code by running test files on a checkout of `0fdbe4b`. In each such test, the assertion expects the defective behaviour, so a pass means the bug reproduced.
- The files are `zz-audit-repro.e2e-spec.ts`, kept with the session notes, plus the follow-up file `test/e2e/audit-followups.e2e-spec.ts`.
- They ran on a disposable MySQL database, `montra_test_base`.
- Race conditions were forced into a fixed interleaving: the competing operation runs to completion between the service's read and its write. This uses real MySQL; nothing is mocked.

## Findings matrix

### A. Money and privacy

| ID | Sev | Status | Evidence / reproduction on 0fdbe4b | Fix | Main files | Tests |
|---|---|---|---|---|---|---|
| A1 | P1 | **Fixed** | `submitReceipt` read the top-up, then ran `update` by id. In the forced interleaving (confirm commits between the read and the write), a CONFIRMED top-up that had already been credited went back to `RECEIPT_SUBMITTED`. | The write is now conditional on `PENDING/RECEIPT_SUBMITTED` and happens in the same transaction as the receipt claim. A lost race returns 409. Finance review fields are never touched. | `wallet/wallet-topup.service.ts` | `receipt-integrity.e2e`: submit vs confirm, vs cancel, vs reject; ledger has one entry and reconciles. Unit tests in `wallet-topup.service.spec`. |
| A2 | P1 | **Fixed** | The receipt-reuse rule was a `findFirst` followed by a separate write, and there was no unique constraint. The race in the finding is real. Note: `topupId` on the ledger was already unique, so the same top-up could never be credited twice. | New `wallet_topups.proofAssetId` column with a UNIQUE index. The asset is claimed exclusively (`exclusiveTo`) inside the same transaction. A P2002 unique violation returns 409. All existing rows have NULL in the new column, so they cannot conflict. | `schema.prisma`, migration `20261010130000…`, `upload/uploaded-asset.service.ts` | Two top-ups racing for the same receipt: one 201 and one 409. A receipt cannot be moved to a second top-up later. |
| A3 | P1 | **Fixed** | Reproduced: a URL on `https://evil.example/api/v1/files/receipts/…` was accepted (201). The uploader was never recorded. Read access came from whichever record referenced the file name. | New `uploaded_assets` table (uploader, kind, size, sha256, attachment state). Attaching requires the caller's own upload, it must exist on disk, and an absolute URL must be on a trusted origin (`BACKEND_URL` plus `RECEIPT_TRUSTED_ORIGINS`). The stored URL is rebuilt by the server. A tracked file can be read only by its uploader and by finance/admin. Legacy files (no asset row) keep the old record-based check and can no longer be attached to anything new. Same fix for top-ups, cabin deposits, order payments, service fee and deposit receipts, and maintenance invoices. | `upload/*`, every receipt submit path | `receipt-integrity.e2e`: another user's receipt, external host, nonexistent file, attacker referencing a victim's file, legacy owner-only access. `files.controller.spec`. |
| A4 | P1 | **Fixed** | `mayViewReceipt` did not check maintenance invoices. | Maintenance invoices are now checked through their subscription's customer. Assets work as in A3. | `upload/files.controller.ts` | `maintenance.e2e`: the customer gets 200, another customer 404, admin 200. Unit tests cover legacy and owner cases. |
| A5 | P1 | **Fixed** | Reproduced: a reject that ran after a confirm had committed set the deposit back to `PENDING` and wiped the receipt, while the RECEIVED movement stayed. A waive after a confirm set the deposit to `WAIVED`. | `rejectReceipt` and `waiveDeposit` now re-check under the same `FOR UPDATE` lock that confirm and cancel take, and a lost race is a 409. Confirm on a WAIVED deposit is refused (400). A second confirm is a no-op with no second notification or chain start. The assignment chain starts only after commit. The manufacturer `updateStatus` also locks and re-checks, so it can no longer overwrite an admin cancel or a FORFEIT outcome. | `cabin/deposit-escrow.service.ts`, `cabin/cabin-orders.service.ts` | `deposit-escrow.e2e`: 7 concurrency cases — confirm vs reject and vs waive, cancel vs waive and vs confirm, concurrent confirm+reject, and manufacturer cancel vs admin cancel. |
| A6 | P1 | **Fixed** | Reproduced: the supplier's return view and sub-order view returned `shippingAddress.email`; the return view also returned the phone. | A shared allow-list builds the supplier address: never the email, and the phone only on fulfilment views (sub-orders, delivery notes, assigned cabin order), as the existing policy already did for `user.phone`. Applied to returns, sub-orders, trader order lists, delivery notes and the cabin manufacturer view. Invoices are covered under the follow-ups below. | `common/supplier-address.util.ts` and its callers | `supplier-contact-privacy.e2e` (deep string scan), `audit-followups.e2e` (invoices); the existing `supplier-anonymity.e2e` still passes. |
| A7 | P1/P2 | **Fixed** | Reproduced: the same key used for another user and amount (999) returned the first entry with no error. | Each reuse is compared with the stored entry: wallet, type, reason, amount, reference, note, top-up and actor. The same operation replays; anything else returns 409. A concurrent duplicate insert (P2002) resolves to the first entry. A replay sends no second notification or activity log. `idempotencyKey` is capped at 191 characters, the column size, which used to fail as a 500. | `wallet/wallet.service.ts`, `returns.service.ts` | Unit tests: replay, and 409 on a changed wallet, amount, reason, note or actor; one ledger entry; one notification. |
| A8 | — | **Fixed, workflow** (the refund policy itself is a decision) | Admin and customer cancel changed the status and sent a notification but recorded nothing about the money. Maintenance cancel voided invoices whose receipt was submitted but not yet reviewed. | No refund rule exists in the terms (they only say the inspection fee is credited against the quote), so nothing is refunded automatically. A cancellation that leaves money held, or a receipt unreviewed, opens a `financial_dispositions` case in the same transaction, recording the held amount, pending receipts, reason, actor and time. Finance then decides `REFUND_DUE` (amount, capped at the held amount when no receipt is pending, plus a note), `RETAINED` or `NO_FUNDS_RECEIVED`, and records the refund transfer reference. Maintenance cancel keeps `RECEIPT_SUBMITTED` invoices reviewable. A new admin page, "مراجعة مبالغ الإلغاء", handles the queue. | `financial-dispositions/*`, service-request and maintenance cancel, `frontend-admin/app/dashboard/financial-reviews` | `service-requests.e2e` (3 cases), `maintenance.e2e` (decide, complete, permissions). |

### B. Orders and customer approval

| ID | Sev | Status | Evidence | Fix | Tests |
|---|---|---|---|---|---|
| B1 | P1 | **Fixed** | Reproduced: two identical POSTs created two orders and reserved the stock twice. | Each checkout attempt carries a key (body `idempotencyKey` or the `Idempotency-Key` header) and a SHA-256 of the canonical request, stored under `UNIQUE(userId, checkoutKey)`. A replay returns the existing order (customer view, `replayed: true`). Concurrent duplicates roll back their own reservations, so one order remains. The same key with a different request returns 409 `IDEMPOTENCY_KEY_REUSED`. The client keeps the key across retries and makes a new one when the cart, address or payment choice changes. | `checkout-integrity.e2e`: 3 concurrent identical requests produce 1 order, 1 reservation and 1 invoice; lost response; header; changed cart; per-customer scope; bad key. Client unit tests. |
| B2 | P1/P2 | **Fixed**; the 500 was **not reproduced** | Not reproduced: an object or number governorate gave 400 on baseline, because the governorate lookup is inside a try/catch. Reproduced: with `destinationSectionId` set, an address with no contact details, an object governorate, a 50 KB street and extra keys was stored as-is (201). | Nested DTOs follow the checkout form. Recipient (`fullName`, or the legacy `name`) and phone are required, every field is bounded, blank optional fields are allowed, unknown keys are rejected, and every failure is a 400. Billing remains optional. Historical rows are unchanged. | `checkout-integrity.e2e`: 9 invalid shapes plus the section bypass return 400 and reserve nothing; a valid Arabic form passes. |
| B3 | P1 | **Fixed** | Reproduced: a service quote revised from 5000 to 9000 while revision 1 was on screen was accepted. For projects, accept took whatever was published at that moment. For orders, a price could change between the availability check and creation. | Orders: the client sends `expectedPrice` per line; a mismatch returns 409 `PRICE_CHANGED` with old and new prices and places nothing, and the UI refreshes and asks for confirmation. Service quotes: a `revision` field is incremented on every publish, and accept requires the revision on screen (409 `QUOTE_CHANGED`). Projects: accept requires the `quoteId` on screen (409 `QUOTE_CHANGED`). Amounts are always computed on the server. WhatsApp only reads orders and creates none, so it needs no change. | `checkout-integrity.e2e`, `service-requests.e2e`, `project-quotes.e2e`, unit tests. |

### C. Deployment and rollback (worktree agent; merged at `8327f35`)

| ID | Sev | Status | Evidence | Fix |
|---|---|---|---|---|
| C1 | P1 | **Fixed** | Commits 1fcd0eb and 72da372 had a failed CI and a successful deploy. Pushes to `test` deployed without running CI at all. | `deploy.yml` now runs from the CI `workflow_run` event, plus a manual trigger that verifies CI for the commit through the API. The gate (`scripts/deploy/gate.sh`) requires CI success for the exact commit, from a push in this repository, on an allowed branch, and that commit must still be the branch head. Staleness is checked again after the build. CI now also runs on `test`. |
| C2 | P1 | **Fixed** | There was no concurrency group, the server ran `git reset --hard origin/BRANCH`, and image tags were mutable. | Concurrency group `deploy-<env>`, with test and develop sharing one group and no cancel-in-progress. Images are tagged `<env>-<sha>` and deployed by digest. The server checks out the exact commit. A release manifest records the commit and all four digests, and unchanged services reuse their deployed digest. A `--expect-current` check plus a file lock prevent overlapping deploys, and rollback uses the same concurrency group. |
| C3 | P1 | **Fixed** | `up -d` ran before `migrate deploy`. | Order is now: pull by digest, run the migration with the new backend image (`compose run --rm`), then write the manifest and run `up`. If the migration fails, the deploy stops with an explicit error and the old containers keep serving. The schema is never rolled back automatically. |
| C4 | P1 | **Fixed** | Staging rollback used the production compose file, reloaded nginx and probed :4422. | The environment argument is validated and the matching compose file and project name are used. nginx is reloaded only in production. The health probe uses `compose exec`. Running in the wrong environment's directory is refused. |
| C5 | P2 | **Fixed** | Rollback only warned about missing images and carried on with a partial restore; compose and config were never restored. | Rollback targets a manifest release: all images must exist (re-pulled by digest if needed) or it exits 2 having changed nothing, and it restores the compose/config of that release's commit. Migrations are not undone (documented). |
| C6 | P2 | **Fixed** | Readiness only checked that SMTP was configured. | `/health` remains liveness only. Readiness checks the DB with `SELECT 1` and a 2 s timeout (503 if it fails), pings Redis (degraded, or required with `READINESS_REDIS_REQUIRED`), reports the state of the app's own Redis links (merged from E1), SMTP, and the cabin catalogue (degraded). Results are cached for 5 s. The public response gives only the status word; details are for admins and contain fixed messages only. The deploy checks readiness and the three frontends. |

### D. Test safety and coverage

| ID | Sev | Status | Notes |
|---|---|---|---|
| D1 | P1 | **Fixed** | A shared guard, `test/helpers/test-db-guard.ts`, accepts only MySQL on a loopback host (or the compose test service), port 3307, with a `montra_test…` database, and never echoes the URL. `global-setup` and `truncateAll` use it, and `truncateAll` also checks `SELECT DATABASE()`. The integration spec requires `RUN_INTEGRATION_TESTS=1` exactly, deletes only its own rows, and attaches a real uploaded receipt before the concurrent confirms (the old fixture confirmed a PENDING top-up, which the current contract refuses). Ran on isolated MySQL: 1/1. |
| D2 | P2 | **Not reproduced (part) + fixed** | `migrate deploy` works on a fresh database: all 32 migrations, including the two new ones, apply from zero with no drift, and a second deploy is a no-op. The comment claiming otherwise was out of date and has been corrected. A new CI "Migrations" job (`scripts/ci/check-migrations.sh`) proves this on every push. E2E still uses `db push` on its throwaway database. |
| D3 | P2 | **Fixed** | See "Browser tests" below. |

### E. Reliability (worktree agent; merged at `dd69cd3`)

| ID | Sev | Status | Notes |
|---|---|---|---|
| E1 | P2 | **Fixed** | `RedisLink` reconnects with bounded back-off and fails fast while disconnected, and its state is visible to readiness. With `MULTI_INSTANCE=true`, cron jobs are skipped while Redis is down instead of running unguarded. The in-memory rate limiter is swept and capped by `THROTTLE_MEMORY_MAX_KEYS`. A real `redis:7` check passed 13/13: startup failure, recovery, drop, and recovery again. |
| E2 | P2 | **Fixed** | Reproduced: a restart between the 200 response and processing lost the message. A new `whatsapp_inbound_events` table (unique provider id, status, attempts, back-off) is written before the 200; if that write fails the webhook returns 503 so WhatsApp retries. Processing stays in order per chat, and a recovery sweep with bounded retries picks up anything left. Additive migration `20261010120000_whatsapp_inbound_events`. |
| E3 | P2 | **Fixed** | Per-user quota (`UPLOAD_USER_QUOTA_BYTES`, default 200 MB; admins exempt), a cap on unattached receipts (`UPLOAD_MAX_UNATTACHED_RECEIPTS`, 20), and a daily sweep of receipts never attached (`UPLOAD_ORPHAN_RETENTION_DAYS`, 30). Anything ever attached, or referenced by URL, is kept. Product images count toward the quota but are never swept, because free-form content may reference them. Admin `GET /upload/storage-stats`. Not done: re-encoding images and limiting image dimensions. |
| E4 | P2 | **Fixed** | The image chat endpoint now applies the same 2000-character and 50-turn limits as JSON and validates the history shape; all violations return 400 before any DB or LLM work. |
| E5 | risk | **Fixed** | The lease is renewed every ttl/3 with an owner-checked compare-and-expire, release is a compare-and-delete, and losing the lease is logged. Job runtimes could not be measured in production; the monthly invoice and ledger jobs, which have no batch limit, are the ones most at risk. |

### F. Analytics and pricing

| ID | Sev | Status | Notes |
|---|---|---|---|
| F1 | P2 | **Fixed** | Checkout now sends `order_created`. The order page sends `deposit_received` when a partial deposit is confirmed and `purchase` once the order is paid in full. Each event fires once per browser (and GA4 also de-duplicates `purchase` by transaction id), never for cancelled or waived orders, carries no customer data, and analytics failures never break the page. 6 unit tests. |
| F2 | P2 | **Fixed** | Reproduced: a fully reserved listing at 100 pulled the price of an item whose only fulfillable listing was at 200 down to 202, against 210 for the same supply without it. Candidates are now listings with stock minus reserved stock above 0. The highest-credible-price policy is unchanged, now applied over those candidates. An item with nothing fulfillable keeps the existing display-price fallback with zero stock. |

## Follow-up audit (systematic pass, G)

| # | Sev | Status | What |
|---|---|---|---|
| 1 | P1 | **Fixed** | A customer cancelling while an admin confirmed the deposit could leave a confirmed transfer cancelled with no refund. Cancel now locks the order and re-reads it in the transaction. Sub-orders are never created for an order that is already cancelled (a small window remains; see residual risks). |
| 2 | P1 | **Fixed** | Reproduced: lines of a cancelled or rejected shipment on a DELIVERED order could be returned (201), refunding the money and restoring stock twice. Only lines from delivered shipments can now be returned. |
| 3 | P1/P2 | **Fixed** | Reproduced: two concurrent cancels of a project order both returned 200 and stock was restored twice. Each transition is now claimed with a conditional write, so the second gets 409. A delivery-note confirm can no longer turn a cancelled project order into DELIVERED. |
| 4 | P2 | **Fixed** (with A5) | A manufacturer status change could overwrite an admin cancel. |
| 5 | P2 | **Decision** | Admin auto-confirm treats delivery notes older than 48 h (the note is created when the order ships) as delivered. That accrues commission and marks a cash-on-delivery order paid without anyone confirming the cash. Recommendation: auto-confirm only shipments the supplier has marked delivered. Not changed, because it alters the delivery/payment policy. |
| 6 | P2 | **Decision** | Exchange returns restore stock but never take stock for the replacement item. They also allow any item at any price, and lines without a replacement get no refund. The exchange policy needs a product decision. |
| 7 | P2 | **Decision** | The legacy manual-assign endpoint (`POST /orders/:id/assignments/manual`) creates reservations that nothing can accept, and the timeout cron rewrites line margins. Recommendation: remove the endpoint or reject it for orders fulfilled through sub-orders. |
| 8 | P3 | **Fixed** | Quote publish now re-checks BOM confirmation and offer freshness under the lock. |
| 9 | P3 | **Fixed** | Reproduced: a supplier's shipping invoice, its HTML/PDF and the invoice list showed the customer's email. |
| 10 | P3 | **Residual** | An admin can confirm a receipt the customer replaced while the admin was reviewing (orders, top-ups and cabin orders all allow re-submission while `RECEIPT_SUBMITTED`). Fix: bind the confirm call to the receipt timestamp or asset the admin saw. |
| 11 | P3 | **Fixed** | The sub-order ship/deliver claim is now also bound to the trader. |
| 12 | P3 | **Fixed** | The admin stock CSV export now neutralises formulas and escapes quotes. |
| 13 | P3 | **Fixed** | All three API clients now have timeouts (30 s / 60 s, longer for uploads). |
| — | test | **Noted** | `projects.accept-offer.race.spec` and `commission-invoice.race.spec` mock `$transaction` and `$queryRaw`, so they cannot detect a real lost update. The races fixed here have real-database tests instead. |
| — | P3 | **Residual** | `auth/login-lockout.service.ts` still uses the old "ping Redis once" pattern from before E1. |

## Migration notes

- `20261010120000_whatsapp_inbound_events` adds one new table.
- `20261010130000_receipt_assets_checkout_keys_dispositions` adds:
  - the `uploaded_assets` and `financial_dispositions` tables;
  - nullable columns `wallet_topups.proofAssetId` (UNIQUE), and `orders.checkoutKey` and `checkoutFingerprint` (UNIQUE together with `userId`);
  - `service_quotes.revision` (DEFAULT 1).
- Both migrations are additive only. The release that is still running can read and write alongside them, so they are safe to apply before the containers are swapped (the new deploy order).
- Existing rows get NULL or the default, so the new unique indexes cannot conflict with pre-existing duplicate receipt URLs.
- Verified: on a database at the base schema, the SQL applies and leaves no drift against the new `schema.prisma`. A fresh database runs all 32 migrations cleanly, `migrate status` is clean, there is no drift, and a second deploy is a no-op.
- History was not renamed, deleted or reset.

### What changes for existing data and clients

- **Receipts uploaded before this release but never attached** have no asset row, so they can no longer be attached; the customer re-uploads. Receipts already attached stay readable by the owner of the record.
- **Older API clients:**
  - Project and service quote acceptance must now send `quoteId` or `revision`. All three frontends in this branch do.
  - Orders without an idempotency key or expected prices still work, but get no replay protection or price binding.
  - Addresses must now include a recipient and a phone. The checkout form always sends both.
- **New environment variables, all optional with safe defaults:**
  - `MULTI_INSTANCE` must be set to true before scaling the backend beyond one instance.
  - Optional tuning: `READINESS_REDIS_REQUIRED`, `THROTTLE_MEMORY_MAX_KEYS`, `UPLOAD_USER_QUOTA_BYTES`, `UPLOAD_MAX_UNATTACHED_RECEIPTS`, `UPLOAD_ORPHAN_RETENTION_DAYS`, `RECEIPT_TRUSTED_ORIGINS`.
  - Recommended deploy secret: `VPS_KNOWN_HOSTS`. Optional: `VPS_SSH_PORT`.

## Rollback limitations

- Rollback restores images and compose/config from a release manifest. It does **not** undo migrations, so every migration must stay expand-only.
- Both migrations here are expand-only, so the previous release keeps working on the new schema.
- The first deploy after this merge has no manifest to roll back to; rollback becomes available from the second deploy onward.
- `.env` on the server is not versioned.

## Business decisions needed

1. **Refund policy for cancelled service requests and maintenance contracts.** The finance review records each case, but who gets what back is up to the business (inspection fee, deposit, prepaid months).
2. **Auto-confirming deliveries after 48 h** (follow-up #5): this can mark cash-on-delivery orders paid without the cash being confirmed.
3. **Exchange returns:** stock, price difference, and lines without a replacement (follow-up #6).
4. **Legacy manual-assign endpoint:** remove it, or restrict it (follow-up #7).
5. Optional: **bind receipt confirmation to the receipt the admin reviewed** (follow-up #10).
6. **Guest cart:** should a guest's cart be kept across page loads and login? Today it is cleared (see Browser tests).

## Verification results

| Check | Result |
|---|---|
| Backend `tsc --noEmit` | clean |
| Backend unit suite (`npx jest`), HEAD | 225 suites passed, 1 skipped; **3135 passed**, 1 skipped (baseline 3043) |
| Backend e2e, isolated MySQL `montra_test_cov`, HEAD | **84/84 suites, 1836 passed**, 1 skipped (baseline 79 suites / 1777; the skip predates this work) |
| Baseline reproductions on `0fdbe4b` | A1, A3, A5 (×2), A6, A7, B1, B2 (stored as-is), B3, F2, follow-ups #2, #3, #9: all reproduced. B2's 500 did not reproduce (400). |
| Integration spec (`RUN_INTEGRATION_TESTS=1`) | 1/1 on isolated MySQL; any other opt-in value skips it; a remote URL is refused before connecting |
| Migration check (`scripts/ci/check-migrations.sh`) | 6/6 steps OK on a fresh `montra_migcheck_final` |
| frontend-client: `next build`, vitest | build OK on HEAD; 48 files / 460 tests passed (includes the 10 new checkout-key and payment-milestone tests) |
| frontend-admin: `next build`, `npm test` | build OK; 84/84 |
| frontend-trader: `next build`, `npm test` | build OK (after `npm ci`, which this container lacked); 93/93 |
| Deploy and rollback script tests | 54/54 with shimmed docker, git and gh. Six deliberately injected bugs were all caught. |
| actionlint 1.7.7 and shellcheck | clean (deployment agent) |
| `docker compose config` (prod and staging, dummy env) | valid (deployment agent) |
| nginx | not modified, so no `nginx -t` run |

### Browser tests (D3)

**Fixed (P2).** A new `browser` job in `ci.yml`, which is part of the CI result that deploy is gated on. `scripts/ci/browser-stack.sh` brings up an isolated stack:
- MySQL `montra_test_browser`, guarded to a loopback host, port 3307 and a `montra_test*` name.
- `prisma migrate deploy` plus the dev seed.
- The backend and the three apps, built and served with `next start` (admin behind its basic-auth gate), with dummy secrets only.

The new spec, `e2e/tests/critical-money-flows.spec.ts`, runs in Arabic RTL on desktop (Desktop Chrome) and mobile (Pixel 7). It covers:
- login, an expired session redirecting to login, and logout;
- checkout with a full transfer, receipt upload, admin confirmation in the UI, supplier delivery without the customer's email, and a refund request whose supplier view shows neither phone nor email;
- a 25% deposit order;
- maintenance invoice receipt access (another customer gets 404);
- service quote revision (409 `QUOTE_CHANGED` in the UI, then approval of revision 2);
- privacy checks on both the customer and supplier pages and their API payloads.

The write-oriented projects exist only on the isolated stack (`MONTRA_ISOLATED_STACK=1`). Existing suites were updated to current product rules rather than skipped. One app fix: `dir="ltr"` restored on the admin login email field.

**Result on merged HEAD `70a6285`:** `browser-stack.sh up` then `CI=1 browser-stack.sh test`: **42 passed, 0 failed, 0 flaky (2.6 min)**. By project: chromium 27, chromium-admin 5, critical-desktop 5, critical-mobile 5. The agent also ran the critical projects with `--repeat-each=3` (30/30). Not yet run on GitHub Actions. Locally, Chromium 1194 was used via `PW_CHROMIUM_EXECUTABLE`; CI installs the matching browser.

**Found, not fixed (product decision):** a guest's cart is cleared on every full page load, because the 401 from `/auth/me` triggers `logout()`, which clears the cart. A guest who adds items and then logs in arrives with an empty cart.

### Not verified

- Real GitHub Actions: the `workflow_run` trigger, job-level concurrency, and skipped jobs.
- Real VPS, SSH, and GHCR (the container registry).
- `docker compose run backend npx prisma migrate deploy` inside the real production image.
- Production job runtimes, for sizing the E5 leases.
- A real Redis restart while readiness is connected.
- Load and performance.
