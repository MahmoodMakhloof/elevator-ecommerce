# Audit Regression Tests

These tests were produced during the production-readiness audit of the Montra Lifts platform.
They document and regression-guard the most critical bugs discovered during code review.

## Unit tests (run with `npm test`)

| File | Module | Vulnerability guarded |
|------|--------|-----------------------|
| `src/wallet/wallet-topup.security.spec.ts` | Wallet / top-up | Manual credit/debit has no idempotency key; rejectTopup is non-transactional |
| `src/orders/orders.stock.spec.ts` | Orders | Stock is checked but not reserved/decremented at checkout (oversell) |
| `src/projects/projects.accept-offer.race.spec.ts` | Projects / RFQ | acceptOffer project-order check and order numbering are outside the transaction |
| `src/cabin/deposit-escrow.idempotent.spec.ts` | Cabin deposit escrow | refundDeposit / forfeitDeposit can create duplicate DepositTransactions |
| `src/commissions/commission-invoice.race.spec.ts` | Commission invoice | markInvoicePaid overwrites balance; generateInvoice has phantom-read gap |

## Integration tests

| File | Requirements |
|------|--------------|
| `src/audit-tests/integration/wallet-topup-race.integration.spec.ts` | MySQL test DB running (`npm run test:db:up`) with the schema pushed (run the e2e suite once). Set `RUN_INTEGRATION_TESTS=1` (exactly) to enable; `INTEGRATION_DATABASE_URL` must pass `test/helpers/test-db-guard.ts`. Deletes only its own rows. |

## Running

```bash
# Backend unit tests only
npm test

# Integration tests (requires Docker / test DB)
npm run test:db:up
RUN_INTEGRATION_TESTS=1 npm test -- src/audit-tests/integration
```
