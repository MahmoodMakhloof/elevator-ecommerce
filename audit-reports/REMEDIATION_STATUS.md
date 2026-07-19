# Audit Remediation Status

Last updated: 2026-07-19. Verified against the working tree by a six-agent
sweep over all 12 module reports, then remaining items fixed.

## Executive summary — 15 critical issues

| # | Issue | Status |
|---|-------|--------|
| 1 | Money stored as Float | ✅ Fixed — `Decimal(19,4)` migration + `money.util` everywhere |
| 2 | Paymob webhook forged callbacks | ✅ Fixed — HMAC-SHA512 + amount/currency validation, enforced by default |
| 3 | JWT in localStorage | ✅ Fixed — httpOnly cookies in all three frontends |
| 4 | No stock reservation at checkout | ✅ Fixed — `reservedStock` lifecycle with FOR UPDATE + CHECK constraints |
| 5 | Wallet top-up race | ✅ Fixed — conditional updateMany + row locks |
| 6 | Manual credit TOPUP reason | ✅ Fixed — TOPUP excluded from manual credits, idempotency keys |
| 7 | Commission invoice overwrites accruals | ✅ Fixed — FOR UPDATE locks, atomic decrement |
| 8 | Duplicate commission reversal | ✅ Fixed — locked transaction + `commissionReversedAt` guard |
| 9 | acceptOffer race | ✅ Fixed — project row lock + in-tx re-check |
| 10 | Post-award mutation | ✅ Fixed — `requireProjectMutable` on all mutators |
| 11 | Cabin deposit races | ✅ Fixed — FOR UPDATE on cabin order + commission record |
| 12 | Hardcoded LLM API key | ✅ Fixed — provider replaced; env-only key, throws if unset |
| 13 | No .dockerignore | ✅ Fixed — all four images |
| 14 | CI/CD develop overwrites prod | ✅ Fixed — separate VPS dirs/tags per branch |
| 15 | Item deletion breaks history | ✅ Fixed — reference-count guard + relaxed cascades |

## Fixed in the 2026-07-19 session

- **financial.service.spec** — updated to the rewritten CommissionRecord-based balance (2 failing tests).
- **10-14** LLM call timeout (30s axios timeout).
- **09-6** `settleDeposit` now locks the commission_records row (FOR UPDATE).
- **10-3 residual** `/chat/image` history validated (user-role only, bounded).
- **10-9/15** internal margins endpoint aggregates in DB; supplier emails removed from internal payloads.
- **10-18** Cloudinary dependency + env keys removed (was unused).
- **09-7 / 08-2 / 05-10 / 05-11** `AccrualReconciliationCronService` — 30-min sweep re-accruing DELIVERED sub/project/cabin orders with `commissionAccrued=false`.
- **03-2** `FulfillmentReconciliationCronService` — 30-min sweep creating missing sub-orders for stalled orders (deposit/card-held orders excluded).
- **11-3** payment iframe: Paymob-origin allowlist + sandbox attribute.
- **11-5/6** SSR TLS bypass now dev-only in all three frontends; client uses guarded `require("https")`.
- **11-7** admin basic-auth middleware fails closed (503) in production; env vars wired into compose + .env.example.
- **11-9** invoice srcDoc iframe sandboxed (no scripts).
- **11-11** `@next/swc-darwin-arm64` moved to optionalDependencies (fixes Linux `npm ci`).
- **07-7/8** matching: category score requires real BOMCategory→catalog-slug match (parent-aware); stock score requires a single listing to cover the quantity.
- **07-9 / 03-12** project status machine: DRAFT → QUOTED on offer generation, back to DRAFT when offers cleared.
- **07-11** admin projects list capped at limit ≤ 100.
- **07-12** project creation restricted to CUSTOMER/ADMIN roles.
- **07-13** commission/markup rate clamped to [0, 25%] in offers + matching prices.
- **07-14 / 03-14** cancelling the last active project order reverts the project to QUOTED and clears `assignedTraderId`; award/regeneration guards now ignore CANCELLED orders.
- **08-11** stock restore on return completion logs a warning when no listing matched.
- **08-13** return type derived from request (exchange lines → EXCHANGE, else REFUND_ONLY) — API refund returns now correctly reverse commission. Same-item exchange flow (client UI) unchanged.
- **08-15** return rate = returns / paid orders (was returns / (sales/1000)).
- **05-8** invoice generation wrapped in `retryOnUniqueCollision` with number regenerated per attempt.
- **05-9** delivery-notes sub-order accrual now locks the SubOrder row and re-checks `commissionAccrued` (same guard as CommissionService).
- **05-12** ledger opening balance = most recent prior ledger (not exact previous month).
- **05-14** delivery-notes accrual `balanceBefore` from last ledger entry (not profile balance).
- **05-15** trader commission summary includes REVERSED totals/counts.
- **05-7** `CronLockService` (Redis SET NX, graceful single-instance fallback) wraps all cron jobs.
- **02-10** slug-collision P2002 now returns a slug-specific conflict message.
- **04-9** wallet mutations write ActivityLog + customer notification (manual credit/debit, top-up confirm).
- **04-10 (partial)** stale-card cron writes `CANCELLED` (was misspelled `CANCELED`).

- **users e2e regression** — `enableImplicitConversion` coerced any non-empty string to `true` for `UpdateUserAdminDto.isActive`; fixed by reading the raw value from `obj` in the transform. Note: ~16 other `@IsBoolean` DTO fields (all admin-gated flags) still silently coerce; harden with the same pattern if it ever matters.

## Verification

- Backend: `tsc` clean, unit suite 796 passed, e2e 1105 passed (43/43 suites,
  two consecutive fully-green runs).
- All three frontends: `tsc` clean.
- Two e2e flakes were root-caused and fixed in the test harness:
  - `app.factory` now stops all registered cron jobs — the `EVERY_5_MINUTES`
    supplier-timeout sweeps could fire mid-run at wall-clock boundaries and
    reassign test-created PENDING assignments.
  - The "admin sees orders of multiple customers" test now creates customerB's
    order itself: it used to depend on the concurrent-checkout race test, whose
    loser correctly gets a 400 since checkout-time stock reservation.

## Second pass (2026-07-19, same day): former deferrals now implemented

- **07-10 ✅** pre-award payloads now use project-scoped opaque item tokens (`it1.` AES-256-GCM, deterministic SIV-style IV — `src/projects/item-token.util.ts`). BOM add/update accept tokens or raw ids; masked BOM lines, matching candidates, and anonymized offers all tokenize; add/update responses are masked for the installer. E2e updated to assert tokens.
- **10-16 ✅** payment receipts (wallet top-ups, cabin deposits) now upload via `POST /upload/receipt` into `private-uploads/` (outside the static root) and are served only through `GET /files/receipts/:filename` — owner or FINANCE/ADMIN, 404 to everyone else. Both client cards switched. Old receipts remain public until migrated (USER_ACTIONS.md §5).
- **04-10 ✅** `PaymentTransactionStatus` enum (PENDING/PAID/FAILED/CANCELLED) with data migration normalizing legacy `CANCELED` rows (`20260719120000_payment_tx_status_enum_and_project_restrict`).
- **01-5 ✅** `ProjectOrder.project` is now `onDelete: Restrict` (same migration) — a project with orders cannot be deleted even if an app guard is bypassed.
- **04-4 ✅** manual wallet credits/debits capped at 50,000 EGP per operation (overridable via `wallet_manual_entry_max` system setting). Dual approval remains an optional feature (USER_ACTIONS.md §6).
- **DTO coercion ✅** shared `@ToBoolean()` decorator applied to all 17 `@IsBoolean` DTO fields — garbage strings now 400 instead of coercing to `true`.
- **02-9 ✅** `JwtStrategy.validate` returns `isActive` so RolesGuard's check is meaningful.
- **12-7 ✅ (code side)** `deploy.yml` declares `environment: production`/`test` per branch; secret scoping + reviewers are repo settings (USER_ACTIONS.md §3).
- **12-8 ✅** health-gated deploy (backend `/health` poll, fails the workflow), previous images snapshotted as `rollback-<tag>` on the VPS, `scripts/rollback.sh` + manual **Rollback** workflow (`.github/workflows/rollback.yml`).

## Remaining (needs the operator) — see USER_ACTIONS.md

Secret rotation + history purge, ADMIN_BASIC_AUTH env vars, GitHub Environments
setup, one rollback drill, legacy-receipt migration, optional product decisions.

- **01-3** `OrderItem @@unique([orderId, itemId])` with nullable `itemId`: no action — `itemId` is always set at creation; NULL only appears via `onDelete: SetNull` afterwards, which cannot create duplicate lines.
- Rate fields (`defaultCommissionRate` etc.) remain Float — they are multipliers, not money.
