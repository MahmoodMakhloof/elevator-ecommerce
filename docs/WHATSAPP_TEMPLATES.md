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
| `montra_part_request_link` | Utility | {{1}} request title, {{2}} place | **signed reply token** (`https://montralift.com/r/`), no login — replaces `montra_part_request` once its env var is set (`WA_TPL_PART_REQUEST_LINK`) | open market → traders (incl. «light» WhatsApp-only traders) |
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

## Business notices (seller/ops, v9)

The backend sends these **utility** templates through the Meta WhatsApp Cloud API
(`backend/src/whatsapp/business-templates.ts`, `whatsapp-business-templates.service.ts`)
when a matching in-app notice is created for a business (trader / factory). Each one is
**off until the owner creates it in WhatsApp Manager, Meta approves it, and its name is put
in the env var** below. `WHATSAPP_ENABLED=true` is also required. Language: Arabic (`ar`),
or the business owner's locale (`en`) if you also create an English translation of the
same template name.

Recipient: the business WhatsApp number (`TraderProfile.whatsappPhone`), else the owner's
login phone, else the business phone. Numbers in the text use Latin digits; money uses
`ج.م` for EGP and the currency code otherwise.

| Key | Suggested template name | Env var | When | Body params | URL button |
|---|---|---|---|---|---|
| Store order | `montra_store_order` | `WA_TPL_STORE_ORDER` | a store sub-order is assigned to the supplier | `{{1}}` order number | dynamic suffix = sub-order id → base URL `https://trader.montralift.com/dashboard/sub-orders/` |
| Cabin offer | `montra_cabin_offer` | `WA_TPL_CABIN_OFFER` | a cabin order is offered to a factory (expiring offer) | `{{1}}` order number, `{{2}}` hours left to answer | suffix = cabin order id → `https://trader.montralift.com/dashboard/cabin-orders/` |
| Dues due | `montra_dues_due` | `WA_TPL_DUES_DUE` | a dues reminder notice (`metadata.kind = "DUES_DUE"`, `amount`, `currency`) | `{{1}}` amount with currency, e.g. `12,500 ج.م` | static URL `https://trader.montralift.com/dashboard/balance` |
| Partner approved | `montra_partner_approved` | `WA_TPL_PARTNER_APPROVED` | a supplier application is approved (admin or automatic) | `{{1}}` application reference (`PA-XXXXXX`) | static URL `https://trader.montralift.com/dashboard/market/settings` |
| Plan ends soon | `montra_plan_expiring` | `WA_TPL_PLAN_EXPIRING` | the plan period ends within `market.planExpiryNoticeDays` (`metadata.kind = "market.plan.expiring"`) | `{{1}}` days left, `{{2}}` end date (`YYYY-MM-DD`) | static URL `https://trader.montralift.com/dashboard/market/plan` |
| Founding trader welcome | `montra_trader_welcome` | `WA_TPL_TRADER_WELCOME` | an admin marks a trader as founding (`metadata.kind = "market.founding.welcome"`) | `{{1}}` free months | static URL `https://trader.montralift.com/dashboard/market/plan` |
| Monthly summary | `montra_trader_monthly` | `WA_TPL_TRADER_MONTHLY` | the monthly performance summary goes out (`metadata.kind = "market.monthly.report"`, settings `growth.traderReport*`) | `{{1}}` month (`YYYY-MM`), `{{2}}` requests received, `{{3}}` replied, `{{4}}` median reply minutes (`—` with no reply) | static URL `https://trader.montralift.com/dashboard/market/report?period=previous` |

### Suggested Arabic copy (MSA) to submit to Meta

- **montra_store_order** — «لديك طلب جديد من متجر مونترا رقم {{1}}. جهّز الشحنة وحدّد حجمها من صفحة الطلب.» Button: «عرض الطلب».
- **montra_cabin_offer** — «عُرض عليك طلب تصنيع كابينة رقم {{1}}. يُرجى القبول أو الاعتذار خلال {{2}} ساعة، وإلا يُحوَّل إلى مصنع آخر.» Button: «عرض الطلب».
- **montra_dues_due** — «تذكير: مستحقات المنصة عليك {{1}}. يمكنك السداد من صفحة الرصيد بالتحويل البنكي.» Button: «صفحة الرصيد».
- **montra_partner_approved** — «تمت الموافقة على طلب انضمامك إلى مونترا ({{1}}). سجّل الدخول إلى تطبيق مونترا للأعمال برقم الموبايل نفسه، ثم اختر فئات السوق.» Button: «إعدادات السوق».

- **montra_plan_expiring** — «تنتهي باقتك في مونترا بعد {{1}} يوم (في {{2}}). جدّد من صفحة الباقة لتواصل استقبال العروض بلا حد.» Button: «صفحة الباقة».
- **montra_trader_welcome** — «أهلًا بك تاجرًا مؤسسًا في مونترا. فعّلنا لك {{1}} شهرًا مجانًا، وتصلك الطلبات الجديدة قبل غيرك.» Button: «صفحة الباقة».
  _Note: the Meta-approved body still says «تاجرًا مؤسسًا»; the in-app notice now says «شريكًا مؤسسًا». Re-submit the template with the new wording to align. Factory partners get the in-app notice only (no WhatsApp template)._
- **montra_trader_monthly** — «ملخص أدائك في مونترا لشهر {{1}}: وصلك {{2}} طلب، ورددت على {{3}}، ومتوسط سرعة ردك {{4}} دقيقة. التفاصيل وترتيبك والطلبات الفائتة في صفحة التقرير.» Button: «تقرير الشهر».

- **montra_part_request_link** (concierge item 2) — same body as `montra_part_request`, different button:
  - AR: «طلب سعر جديد على مونترا: {{1}} — {{2}}. اضغط وردّ بسعرك مباشرة بدون تسجيل أو تطبيق.» Button: «ردّ بسعرك», dynamic URL `https://montralift.com/r/{{1}}` (the suffix is the signed token, about 70 characters).
  - EN: "New price request on Montra: {{1}} — {{2}}. Tap to reply with your price, no sign-up or app needed." Button: "Send your price", dynamic URL `https://montralift.com/r/{{1}}`.
  - Category Utility; languages `ar` + `en`. Env var `WA_TPL_PART_REQUEST_LINK` (empty = the app keeps sending the old `montra_part_request` with the request id, so nothing breaks before Meta approves it).

- **montra_request_tracking** (concierge item 1) — to the customer when an admin opens a request for them:
  - AR: «طلبك رقم {{1}} ({{2}}) وصل مونترا واتبعت للتجار. تابع العروض من غير تسجيل دخول.» Button: «تابع طلبك», dynamic URL `https://montralift.com/t/{{1}}` (the suffix is the signed tracking token).
  - EN: "Your request {{1}} ({{2}}) reached Montra and is going out to traders. Follow the offers without signing in." Button: "Track your request", dynamic URL `https://montralift.com/t/{{1}}`.
  - Category Utility; languages `ar` + `en`. Env var `WA_TPL_REQUEST_TRACKING`. Empty or unapproved: if the customer's 24h window is open the same message goes as plain text (reference + link); otherwise nothing is sent and the admin sees the link to copy.

Category: **Utility** for all seven (they follow an action of the business or the platform).

### Notes

- The dues template has a hook but no producer yet: the dues reminder job should create the
  trader notice with `metadata: { kind: "DUES_DUE", amount, currency }` (follow-up).
- Templates are sent immediately (no quiet-hours deferral): orders and cabin offers are time-bound.
  The monthly summary is the exception: its job only runs outside quiet hours in the trader's country.
- Existing templates (`montra_otp`, `montra_part_request`, `montra_offers_received`,
  `montra_rate_trader`, `montra_service_job`) are listed under «Existing» above and in `backend/.env.example`.
