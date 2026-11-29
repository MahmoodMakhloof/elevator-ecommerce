# السوق المفتوح (Open market)

The customer posts a part request (photos, a voice note, a few specs). Every trader
interested in its category is notified. Traders answer with offers (one or more
prices). The customer compares the offers and taps **contact** to get the trader's
number. Montra stays out of the deal: the contact reveal is the only record of who
won it, and it triggers the "rate the trader" request.

Backend: `backend/src/open-market/` · Migration: `20261129120000_open_market`.

## Flow

| Step | What happens |
|---|---|
| Customer signs in | `POST /auth/otp/request` → WhatsApp code → `POST /auth/otp/verify` (`client: "app"` returns the token in the body). An account is created on first sign-in. |
| Customer posts | `POST /market/requests`. Dispatch rows are created for every active trader in the category (or its parent), with an in-app notification and an Expo push. |
| Trader not reached | No app: WhatsApp template right away. App but not opened within 20 min: WhatsApp template. |
| Trader opens it | `GET /trader/market/requests/:id` marks it seen. If they neither offer nor decline within 3 h, they get one push reminder. |
| Trader offers | `PUT /trader/market/requests/:id/offer` with `options: [{label, price}]`, plus agent / origin / warranty / delivery. Valid 24 h by default (7 days max). The customer gets a push right away. Customers without the app get a WhatsApp message at most every 30 min. |
| Customer contacts | `POST /market/offers/:id/contact` returns the phone, WhatsApp and a wa.me link, and records the reveal. |
| Rating | 3 days after a reveal: push, or a WhatsApp template if push did not reach. `POST /market/offers/:id/review`. |
| Admin | `GET /admin/part-requests?noOffers=true`. An admin alert is raised for any request still without offers after 2 h. |

Traders choose their categories with `PUT /trader/market/categories`. **A trader
with no categories receives nothing.**

## WhatsApp (Meta Cloud API)

WAHA has been removed. Configure it in `backend/.env` (see `.env.example`). The webhook is
`https://api.montralift.com/api/v1/whatsapp/webhook`. Subscribe it to the `messages` field.

Templates to create in WhatsApp Manager (language: Arabic `ar`). The names must match:

| Name | Category | Body | Button |
|---|---|---|---|
| `montra_otp` | Authentication | (Meta's fixed text) | Copy code |
| `montra_part_request` | Utility | `طلب قطعة جديد على مونترا: {{1}} — {{2}}. افتح الطلب وابعت سعرك.` | URL: `https://trader.montralift.com/market/{{1}}` |
| `montra_offers_received` | Utility | `وصلك {{1}} عرض سعر على طلبك: {{2}}. قارن العروض واختار الأنسب.` | URL: `https://montralift.com/market/requests/{{1}}` |
| `montra_rate_trader` | Utility | `اشتريت من {{1}}؟ قيّم التاجر وساعد غيرك يختار صح.` | URL: `https://montralift.com/market/rate/{{1}}` |

Free-form messages (bot replies, agent replies) only reach customers within 24 hours
of their last message. Proactive free-text notices outside that window are now
parked as FAILED instead of retried. Order and trader notifications that still use
free text need templates of their own (see "Open items").

## Push

Expo push (`exp.host`), no SDK. The app registers with `POST /devices` after
sign-in and removes the device with `DELETE /devices/:token` on sign-out. Tokens
Expo reports as `DeviceNotRegistered` are deleted.

## Open items

- The existing order and trader WhatsApp notices (`whatsapp-notifier`,
  `whatsapp-order-notifier`, review requests) still send free text. They need templates.
- The admin WhatsApp page still shows a QR/connect card. With the Cloud API, "connect"
  only re-checks the number.
- UI: the customer and trader screens for the web and the Expo app.
