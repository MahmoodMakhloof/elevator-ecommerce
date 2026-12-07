# WhatsApp templates (Meta WhatsApp Manager)

Montra sends **approved templates** by name through the Meta Cloud API
(`backend/src/whatsapp/providers/meta-cloud.provider.ts`). Nothing is sent unless
`WHATSAPP_ENABLED=true`. Each template must be created in WhatsApp Manager with
**exactly** the name, category, language(s) and placeholders below, then approved
by Meta. Create every template in Arabic (`ar`) and English (`en`): the backend
picks the recipient's language (`User.locale`).

Copy is Modern Standard Arabic. The URL button is a *dynamic* URL whose base is
the storefront (e.g. `https://montralift.com/orders/`) and whose suffix
(`{{1}}` of the button) is the id the backend passes.

## Existing

| Name | Category | Body placeholders | Button suffix | Sent by |
|---|---|---|---|---|
| `montra_otp` | Authentication | code | copy-code | `auth/otp/otp-channel.ts` |
| `montra_part_request` | Utility | {{1}} request title, {{2}} place | request id (`/dashboard/market/`) | open market → traders |
| `montra_offers_received` | Utility | {{1}} offers count, {{2}} request title | request id (`/market/requests/`) | open market → customers without the app |
| `montra_rate_trader` | Utility | {{1}} trader name | offer id | open market → customers without the app |
| `montra_service_job` | Utility | {{1}} service, {{2}} place | job id (`/provider/jobs/`) | «اطلب فني» → providers (`SERVICE_JOB_WA_TEMPLATE`) |

## No-app customer fallbacks (buyer journey, v9)

Sent **only** when the customer has no push device (no app installed / signed
in), from the in-app notification's `metadata.whatsappFallback`
(`backend/src/notifications/whatsapp-fallback.ts`,
`backend/src/open-market/notification-whatsapp-fallback.service.ts`).

| Name | Category | Body placeholders | Button suffix (base URL) | When |
|---|---|---|---|---|
| `montra_payment_due` | Utility | {{1}} order number, {{2}} amount still to transfer, {{3}} hours left | order id (`/orders/` for store orders; cabin orders use the same template with base `/cabin-orders/` — see note) | 24 h and 3 h before an unpaid store order (`order_deposit_hold_hours`) or cabin order (`cabin.depositHoldHours`) is cancelled |
| `montra_order_update` | Utility | {{1}} order number, {{2}} new status (short text) | order id | store order status changes (skipped when the customer linked WhatsApp order updates), cabin order status changes and cancellations |
| `montra_job_offers` | Utility | {{1}} offers received so far, {{2}} job title | job id (`/technicians/jobs/`) | new offers on a «اطلب فني» job (batched, at most every 10 min) |
| `montra_deal_check` | Utility | {{1}} request title | request id (`/market/requests/`) | «اشتريت؟» deal question on an ended part request (with or without a contact reveal) |

Note: Meta templates have one fixed button base URL. For `montra_payment_due` and
`montra_order_update` use a neutral base such as `https://montralift.com/go/order/`
that redirects to `/orders/:id` or `/cabin-orders/:id` (frontend follow-up), or
create cabin twins later if a redirect is not wanted.

### Suggested copy (Arabic)

- `montra_payment_due`: «تذكير من مونترا: طلبك رقم {{1}} بانتظار التحويل ({{2}}). سيُلغى تلقائيًا بعد {{3}} ساعة إن لم يصل. ارفع الإيصال من صفحة الطلب.»
- `montra_order_update`: «تحديث من مونترا: طلبك رقم {{1}} — {{2}}.»
- `montra_job_offers`: «وصلتك عروض على طلبك في مونترا: {{1}} عرض على «{{2}}». قارن العروض وتواصل مع من يناسبك.»
- `montra_deal_check`: «هل حصلت على القطعة «{{1}}»؟ أخبرنا ممّن اشتريتها وبكم تقريبًا — إجابتك تساعد غيرك على الاختيار.»

### Suggested copy (English)

- `montra_payment_due`: "Montra reminder: order {{1}} is waiting for your transfer ({{2}}). It will be cancelled automatically in {{3}} hour(s) if it does not arrive. Upload the receipt from the order page."
- `montra_order_update`: "Montra update: order {{1}} — {{2}}."
- `montra_job_offers`: "You have offers on Montra: {{1}} offer(s) on “{{2}}”. Compare them and contact the one that suits you."
- `montra_deal_check`: "Did you get “{{1}}”? Tell us who you bought it from and for about how much — it helps others choose."
