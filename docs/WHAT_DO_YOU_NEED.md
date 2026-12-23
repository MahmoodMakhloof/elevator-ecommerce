# «ماذا تحتاج؟» / "What do you need?"

One entry point in the customer app (centre tab «اطلب») and on the customer site (`/need`). One screen
shows every choice, grouped; one tap opens the existing create flow, with the service already picked.
Until December 2026 it was two questions, one after the other. No backend flow changed.

## Routing

| Group | Choice | Destination | Web | Customer app |
|---|---|---|---|---|
| قطع غيار | اطلب سعر قطعة (PARTS) | open-market quote request | `/market` | `/request/new` |
| فني أو شركة | إصلاح عطل (REPAIR) | «اطلب فني» (service job) | `/technicians/request?service=repair` | `/technicians/request` + `service` |
| فني أو شركة | صيانة (MAINTENANCE) | «اطلب فني» | `…?service=maintenance` | same |
| فني أو شركة | تركيب مصعد (INSTALLATION) | «اطلب فني» | `…?service=installation` | same |
| فني أو شركة | تحديث مصعد قديم (MODERNIZATION) | «اطلب فني» | `…?service=modernization` | same |
| مشروع أو كابينة | اطرح مناقصة (PROJECT) | tender (sealed offers) | `/tenders/new` | `/tender/new` |
| مشروع أو كابينة | صمّم كابينة جديدة (CABIN) | cabin studio (a factory makes the design) | `/studio` | `/project/studio` |

A technician or a company sees «فني أو شركة» last (`needGroups(true)`): they ask for parts, tenders and cabins.

The table is pure data and functions (`NEED_GROUPS`, `needGroups`, `needHref`, `needDestination`, `needAnswers`) in
`frontend-client/lib/needs/route-need.ts` and `mobile/apps/customer/src/features/need/route-need.ts`
(same table, different paths; keep in sync). The service slugs are the seeded `service_categories`; the request
form picks the category, or fills the title when the country does not offer it.

A choice whose section is closed in the pilot area is hidden, and its group with it when it was the only one (docs/PILOT.md). Under the groups, «لست متأكدًا؟ اسأل
المساعد» opens the assistant.

## Placement

- Site: a chip under the home page's services (`home-need-cta`), the centre button of the phone tab bar. Page: `/need`. The choices are plain links, so search engines follow them.
- Customer app: the centre tab, `app/(tabs)/need.tsx`.

## Analytics (docs/ANALYTICS.md)

| Event | Props | When |
|---|---|---|
| `needs.opened` | — | the entry screen/page opens |
| `needs.answered` | `step` KIND/SCOPE, `answer` PARTS/WORK/CABIN/SINGLE/PROJECT | on the tap: KIND always, SCOPE too for a service (SINGLE) or a project (PROJECT) |
| `needs.routed` | `destination` PARTS/TECHNICIAN/TENDER/CABIN | just before navigating |

The destination form's own event (`market.request_form_opened`, `services.job_form_opened`, `tenders.form_opened`) fires as before.
Dashboard: funnel «مدخل محتاج إيه؟» on «المؤشرات» (`FUNNELS`, market `NEEDS`): its steps read the same as before the change.

## Tests

- Unit: `frontend-client/lib/needs/route-need.test.ts` (vitest); `node --experimental-strip-types --test mobile/apps/customer/src/features/need/route-need.test.mjs`.
- Playwright: `e2e/tests/need-entry.spec.ts` (home → entry, each destination).
