# Demo enhancements — implementation checkpoint

Branch: `fix/demo-money-and-critical`. All changes are local; no staging or production deployment and no new commit was made in this session.

## Implemented in this continuation

| Request | Change |
| --- | --- |
| 0 (remaining invoice issue) | Whole-pound VAT/subtotal/total display reconciles; linked Claude's existing helper to client invoices. Listing prices also use the shared formatter. |
| 1 | New-item request entry points hidden from trader navigation and listings. Existing request records/routes retained. |
| 2 | Export/import use green/blue accents; import label translated. |
| 3 | All/active/inactive/review tabs with counts, category and stock filters, bilingual search, clear filters, quick activate/deactivate. Catalog categories remain admin-managed. |
| 4 | Selected product preview enlarged to 128–176px and uses contain. |
| 6 | Success notification, reset form and picker, remain on add page; remove the submitted item from available choices. |
| 7 | Credit and reliability cards share the statistics grid row. |
| 10 | Authenticated server-backed saved-address list/create/delete; checkout reuse restores governorate and destination, postcode and phone. Ownership enforced in queries. |
| 11 | Four shipping classes, configurable ranges by governorate, server estimate stored on creation. Trader chooses size when shipping; final fees replace the estimate in order/invoice totals under a parent-order lock. Shipping excluded from the order platform-margin calculation. |
| 12 | In-app notification popups across client/trader/admin, also manufacturer portal. Sound unlocks after browser interaction; per-account mute preference persists. Polling every 15 seconds, not WebSocket or OS notifications. Cabin submission/status changes notify customer and admin in addition to existing assignment/deposit notifications. |
| 13/16/19 | Assigned/failed/rescheduled/cash-received translations and filter labels; delivered and cash-received now distinguishable. |
| 14 | Removed delayed barcode initialization. Trader invoice print waits for load/fonts/images; popup closes after print. Barcode script still loads from CDN. |
| 18 | Integrated existing offline-receipt branch changes; removed Paymob backend and payment pages. Checkout shows COD only. Large COD orders can submit a receipt; admin queue can confirm, reject with reason, or waive. Historical payment-method values preserved in migration/schema. Legacy bank-transfer API support retained. |
| 20 | Standalone A4 project print with RTL, repeating table headers and resource readiness; no premature timed popup close. |
| 21/22 | Material/category/unit names localized; actual catalog material names visible before award, supplier/private prices still hidden. Edit choices restricted to current category; current tokenized selection retains its label. |
| 24/25 | Manufacturer financial summary shows earnings, platform margin/share, deposit and collection balance. Manufacturer/admin design summary reads current immutable snapshot lines and all groups, with legacy selection fallback. |

Previously implemented changes for 5, 8, 9, 15, 17, 23, 26, 27 remain in place. They are included in unit and disposable MySQL integration checks. Production/staging data has not been touched.

## Shipping rule

Defaults: small 100–200; medium 500–1000; large 1500–3000; very large 3500–5000 EGP. Overrides use destination section IDs, from the admin shipping-rates page. Within a band the cost interpolates by distance: 0km = minimum; 1000km or more = maximum. Before trader choice, weight/volume infer the estimated class. Missing source uses the existing average-distance estimate; missing measurements infer small. Merchant must explicitly choose size in the shipping screen.

## Additional issues found

- A COD order was marked fully paid after its first delivered sub-order. Fixed: outstanding shipments keep the parent unpaid; regression tests cover both cases.
- Customer order detail rebuilt totals from sub-orders and lost checkout shipping while assignment was pending. Fixed: it uses stored server order shipping/total.
- The receipt feature's migration relabelled historical gateway orders as bank transfers and could update to an enum value before introducing it. Fixed: preserve historical enum values and expand without rewriting payment history.
- Supplier agreement `legal/SUPPLIER_AGREEMENT.md` still describes commission deducted from supplier price; it needs business/legal review before signatures. It was not edited.

## Verification and remaining release work

Backend unit suite (follow-up audit): 1173 passed, 1 skipped; targeted financial regressions pass. Backend builds; client/trader/admin production builds pass; TypeScript checks pass. Trader tests: 10 passed.

The follow-up audit restored the existing Colima runtime and started isolated MySQL/Redis test containers (ports 3307/6380). Schema synchronization and actual integration assertions now run against `montra_test_cov`. One full run encountered Node heap exhaustion, so final verification ran suites in sequential batches of ten: all 50 integration suites passed, with 1255 assertions passed and 1 skipped. Production migration rollout is still separate from guarded test `prisma db push`.

Additional follow-up fixes:

- Admin notifications include both public admin notices and notices addressed to that admin. Mark-as-read is constrained to the same recipient scope; customer notices cannot be altered by an admin notification request.
- Receipt submission alerts administrators. Receipt URLs reject executable schemes; admin action/reason now has DTO validation.
- Cancelled/delivered orders cannot accept or settle deposits, or appear in the pending-deposit queue. Optimistic payment-state guards reject conflicting actions before fulfillment.
- Notification popups are tied to the current account. Muting sound no longer restarts polling and loses notification history.
- Automated activity logs have no fictitious `system` user; trader activity stores trader profile identifiers in the trader relation.
- Finalized shipping fees remain stable after settings changes. Cancelled/rejected deliveries are excluded from shipping quotes; malformed JSON shapes produce a validation error.
- BOM item selection ignores stale category responses, clears stale selection labels, preserves the current tokenized item label even in an empty category, and removes catalog debug dumps.
- Saved-address defaults use explicit boolean conversion.

Browser sound, physical print output and staging migration application still need manual verification.

Required release checks:

1. Disposable MySQL restored via Colima; integration suites run locally. Keep production migration application separate from the guarded test `prisma db push`.
2. Validate the two new migrations on a staging copy. Existing test setup notes historical migration-directory problems; a fresh production rollout must not be inferred from test `db push`.
3. Run merchant add/repeat-add/filter/activate workflows; print delivery note and project in Arabic and check barcode/output visually.
4. Run a large COD order: upload receipt, reject/reupload, confirm, choose shipping class, verify fee appears once, deliver all sub-orders and settle supplier commission.
5. Run a cabin order: deposit confirmation, manufacturer offer acceptance, design summary, delivery, escrow ledger credit and payout back to zero.
6. Review actual shipping ranges and catalog Arabic names with the business owner, then deploy staging and rehearse all four roles before production.
