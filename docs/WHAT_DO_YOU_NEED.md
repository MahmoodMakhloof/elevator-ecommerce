# «محتاج إيه؟» / "What do you need?"

One entry point (reorg phase 3, item 1) in the customer app and the customer site. Two short
questions route the visitor to an existing create flow. No backend flow changed; only analytics events were added.

## Routing

| Q1 (KIND) | Q2 (SCOPE) | Destination | Web | Customer app |
|---|---|---|---|---|
| قطع غيار (PARTS) | — | open-market quote request | `/market` | `/request/new` |
| خدمة أو شغل (WORK) | عمل واحد (SINGLE) | «اطلب فني» (service job) | `/technicians/request` | `/technicians/request` |
| خدمة أو شغل (WORK) | مشروع كامل (PROJECT) | tender (sealed offers) | `/tenders/new` | `/tender/new` |

The decision is a pure function, `nextNeedStep(kind, scope)`, in `frontend-client/lib/needs/route-need.ts`
and `mobile/apps/customer/src/features/need/route-need.ts` (same table, different paths; keep in sync).

Prefill: none. The existing create flows accept no parameter that these answers could fill (web forms take none;
the app's `request/new` only takes `mode`/`title`/`brand` for the store link and camera shortcuts).

## Placement

- Site: banner at the top of the home page, first item in the header navigation row, first item in the mobile drawer's services group. Page: `/need`.
- Customer app: row at the top of the Home tab, screen `app/need.tsx`. The bottom tab bar is foundation-owned and was not changed; the master plan's phase 3b sets the 5-tab layout with «محتاج إيه؟» as a tab.

## Analytics (docs/ANALYTICS.md)

| Event | Props | When |
|---|---|---|
| `needs.opened` | — | the entry screen/page opens |
| `needs.answered` | `step` KIND/SCOPE, `answer` PARTS/WORK/SINGLE/PROJECT | each answer |
| `needs.routed` | `destination` PARTS/TECHNICIAN/TENDER | just before navigating |

The destination form's own event (`market.request_form_opened`, `services.job_form_opened`, `tenders.form_opened`) fires as before.
Dashboard: funnel «مدخل محتاج إيه؟» on «المؤشرات» (`FUNNELS`, market `NEEDS`).

## Tests

- Unit: `frontend-client/lib/needs/route-need.test.ts` (vitest); `node --experimental-strip-types --test mobile/apps/customer/src/features/need/route-need.test.mjs`.
- Playwright: `e2e/tests/need-entry.spec.ts` (home → entry, each destination, back).
