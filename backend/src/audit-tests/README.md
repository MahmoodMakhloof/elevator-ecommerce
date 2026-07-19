# Audit Regression Tests

These tests were produced during the production-readiness audit of the Montra Lifts platform.
They document and regression-guard the most critical bugs discovered during code review.

## Unit tests (run with `npm test`)

| File | Module | Vulnerability guarded |
|------|--------|-----------------------|
| `src/payments/paymob.webhook.security.spec.ts` | Paymob webhook | Missing HMAC verification, missing amount/currency validation |
| `src/wallet/wallet-topup.security.spec.ts` | Wallet / top-up | Manual credit/debit has no idempotency key; rejectTopup is non-transactional |
| `src/orders/orders.stock.spec.ts` | Orders | Stock is checked but not reserved/decremented at checkout (oversell) |
| `src/projects/projects.accept-offer.race.spec.ts` | Projects / RFQ | acceptOffer project-order check and order numbering are outside the transaction |
| `src/cabin/deposit-escrow.idempotent.spec.ts` | Cabin deposit escrow | refundDeposit / forfeitDeposit can create duplicate DepositTransactions |
| `src/commissions/commission-invoice.race.spec.ts` | Commission invoice | markInvoicePaid overwrites balance; generateInvoice has phantom-read gap |

## Integration tests

| File | Requirements |
|------|--------------|
| `src/audit-tests/integration/wallet-topup-race.integration.spec.ts` | MySQL test DB running (`npm run test:db:up`). Set `RUN_INTEGRATION_TESTS=1` to enable. |

## E2E tests

| File | Requirements |
|------|--------------|
| `e2e/tests/paymob-webhook-security.spec.ts` | Running backend + a seeded pending card order. Set `RUN_E2E_SECURITY_TESTS=1` and `E2E_PAYMOB_TARGET_ORDER_ID`. |

## Running

```bash
# Backend unit tests only
npm test

# Integration tests (requires Docker / test DB)
npm run test:db:up
RUN_INTEGRATION_TESTS=1 npm test -- src/audit-tests/integration

# E2E security tests (requires full stack)
RUN_E2E_SECURITY_TESTS=1 E2E_PAYMOB_TARGET_ORDER_ID=<uuid> npx playwright test paymob-webhook-security.spec.ts
```
