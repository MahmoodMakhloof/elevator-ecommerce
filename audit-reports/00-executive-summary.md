# Montra Lifts — Production-Readiness Audit

## Executive Summary

This audit assessed the Montra Lifts B2B marketplace platform for production readiness across architecture, database, security, business logic, performance, and DevOps. The system demonstrates solid high-level design (JWT token-version revocation, deposit guards, dual-revenue commission model, sub-order fulfillment, stock-reservation schema field) but is **not production-ready** in its current state.

**Verdict: NOT CERTIFIED FOR PRODUCTION.**

Multiple critical vulnerabilities allow an attacker or insider to create money, steal money, obtain goods without paying, duplicate orders/commissions, corrupt inventory, or take over accounts. The most severe issues are concentrated in money precision (`Float` everywhere), webhook authentication, wallet/commission race conditions, missing stock reservation, and frontend token storage.

## Critical Issues Summary

| # | Issue | Impact | Primary Files |
|---|-------|--------|---------------|
| 1 | **Money stored as Float** | Financial drift, unreconcilable ledgers | `schema.prisma` (all money fields) |
| 2 | **Paymob webhook accepts forged callbacks** | Goods shipped without payment | `payments/paymob.service.ts` |
| 3 | **JWT tokens in localStorage** | XSS → account takeover | All frontend auth stores |
| 4 | **No stock reservation at checkout** | Overselling, paid-but-unfulfillable orders | `orders/orders.service.ts` |
| 5 | **Wallet top-up race (confirmed → cancelled)** | Unbacked wallet balances | `wallet/wallet-topup.service.ts` |
| 6 | **Manual wallet credit allows TOPUP reason** | Money creation without receipt | `wallet/wallet.service.ts` |
| 7 | **Commission invoice payment overwrites concurrent accruals** | Lost revenue / incorrect balances | `commissions/commission-invoice.service.ts` |
| 8 | **Duplicate commission reversal on concurrent returns** | Revenue loss | `returns/returns.service.ts` |
| 9 | **RFQ acceptOffer race → duplicate awards** | Duplicate supplier obligations | `projects/projects.service.ts` |
| 10 | **Post-award project/BOM mutation allowed** | Contract basis destroyed | `projects/projects.service.ts` |
| 11 | **Cabin deposit operations not race-safe** | Double settlement/refund | `cabin/deposit-escrow.service.ts` |
| 12 | **Hardcoded DAHL API key** | Unauthorized LLM usage / data leak | `chat/llm/dahl.service.ts` |
| 13 | **No .dockerignore — secrets baked into images** | Secret leakage to registries | All `Dockerfile`s |
| 14 | **CI/CD deploys develop using master on same VPS** | Production corruption | `.github/workflows/deploy.yml` |
| 15 | **Items can be deleted while referenced by orders** | Historical order corruption | `items/items.service.ts`, `schema.prisma` |

## Module Report Index

| # | Report | File |
|---|--------|------|
| 01 | Prisma Schema & Database | `01-prisma-database.md` |
| 02 | Authentication & Authorization | `02-authentication-authorization.md` |
| 03 | Orders, SubOrders & Fulfillment | `03-orders-suborders.md` |
| 04 | Payments, Wallet & Paymob | `04-payments-wallet-paymob.md` |
| 05 | Commission Engine | `05-commission-engine.md` |
| 06 | Stock, Inventory & Supplier Listings | `06-stock-inventory-listings.md` |
| 07 | Projects, RFQ & BOM | `07-projects-rfq-bom.md` |
| 08 | Delivery Notes & Returns | `08-delivery-notes-returns.md` |
| 09 | Cabin Orders | `09-cabin-orders.md` |
| 10 | Uploads, Security & Backend Infrastructure | `10-uploads-security-infrastructure.md` |
| 11 | Frontends | `11-frontends.md` |
| 12 | DevOps, CI/CD & Docker | `12-devops-cicd-docker.md` |

## Risk Heat Map

| Area | Financial Risk | Security Risk | Operational Risk | Scalability Risk |
|------|---------------|---------------|------------------|------------------|
| Database / Money | **Critical** | High | High | Medium |
| Payments / Wallet | **Critical** | **Critical** | High | Medium |
| Commission Engine | **Critical** | Medium | High | Medium |
| Orders / SubOrders | **Critical** | Medium | **Critical** | High |
| Stock / Inventory | **Critical** | Low | **Critical** | High |
| Projects / RFQ | **Critical** | Medium | High | Medium |
| Cabin Orders | **Critical** | Medium | High | Low |
| Delivery / Returns | **Critical** | Medium | High | Medium |
| Auth | High | **Critical** | High | Medium |
| Uploads / Security | Medium | **Critical** | Medium | Medium |
| Frontends | High | **Critical** | Medium | Low |
| DevOps / CI/CD | **Critical** | **Critical** | **Critical** | Medium |

## Top 10 Blockers to Production

1. **Migrate all money fields from `Float` to `Decimal(19,4)`** (or integer piastres). This touches every service, DTO, and calculation.
2. **Implement Paymob HMAC verification and amount reconciliation.** Until then, orders can be marked paid for free.
3. **Move JWT storage from `localStorage` to httpOnly cookies.** XSS currently equals full account takeover.
4. **Implement stock reservation at checkout.** Without it, overselling is guaranteed under load.
5. **Fix wallet top-up race conditions and restrict manual credits.** Currently wallets can be credited without receipts or overwritten after confirmation.
6. **Make all financial mutations atomic with `FOR UPDATE` / conditional updates.** Commission payment, return reversal, deposit settlement, and invoice generation all have race conditions.
7. **Lock RFQ `acceptOffer` and reserve stock atomically.** Duplicate awards and overselling are possible.
8. **Block post-award project/BOM mutations and item deletion when referenced.** Historical records can be destroyed.
9. **Fix DevOps secrets and CI/CD environment separation.** Images contain `.env` files; develop deploys overwrite production.
10. **Add nginx security headers and validate payment iframe origin.** Clickjacking and phishing are currently trivial.

## Estimated Remediation Effort

- **P0 fixes (production blockers):** 6–8 weeks of focused engineering.
- **P1 fixes (high severity):** Additional 3–4 weeks.
- **P2 fixes (medium/low):** Additional 2–3 weeks.
- **Total estimated time to production readiness:** 10–14 weeks with a dedicated team.

## Testing Recommendations

For each fix, add:
- **Unit tests** for calculation utilities and state machines.
- **Integration tests** using a real test database with concurrent operations (e.g., two simultaneous `acceptOffer` or `confirmTopup` calls).
- **E2E tests** for critical user journeys: checkout, payment webhook, return, commission invoice, wallet top-up.
- **Regression tests** for race conditions and financial reconciliation.

## Final Recommendation

**Do not deploy Montra Lifts to production** until the P0 items above are implemented, reviewed, and tested under concurrent load. The current codebase is suitable for controlled internal/demo use only. The architecture is sound, but the implementation requires a hardening sprint focused on atomicity, financial precision, authentication security, and deployment safety before it can safely process real customer money.

## Audit Methodology

- Read every file in the audited modules.
- Cross-checked Prisma schema against service implementations.
- Used parallel subagents for deep dives, then verified findings with direct code reads.
- Focused on concrete, reproducible issues with exact file paths, line numbers, and suggested code changes.

## Confidence Level

**High.** Findings are based on direct inspection of source code and schema, with multiple verification passes.
