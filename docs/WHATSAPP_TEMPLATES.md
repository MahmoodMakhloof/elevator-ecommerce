# WhatsApp templates for business notices (v9 seller/ops audit)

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

## Suggested Arabic copy (MSA) to submit to Meta

- **montra_store_order** — «لديك طلب جديد من متجر مونترا رقم {{1}}. جهّز الشحنة وحدّد حجمها من صفحة الطلب.» Button: «عرض الطلب».
- **montra_cabin_offer** — «عُرض عليك طلب تصنيع كابينة رقم {{1}}. يُرجى القبول أو الاعتذار خلال {{2}} ساعة، وإلا يُحوَّل إلى مصنع آخر.» Button: «عرض الطلب».
- **montra_dues_due** — «تذكير: مستحقات المنصة عليك {{1}}. يمكنك السداد من صفحة الرصيد بالتحويل البنكي.» Button: «صفحة الرصيد».
- **montra_partner_approved** — «تمت الموافقة على طلب انضمامك إلى مونترا ({{1}}). سجّل الدخول إلى تطبيق مونترا للأعمال برقم الموبايل نفسه، ثم اختر فئات السوق.» Button: «إعدادات السوق».

Category: **Utility** for all four (they follow an action of the business or the platform).

## Notes

- The dues template has a hook but no producer yet: the dues reminder job should create the
  trader notice with `metadata: { kind: "DUES_DUE", amount, currency }` (follow-up).
- Templates are sent immediately (no quiet-hours deferral): orders and cabin offers are time-bound.
- Existing templates (`montra_otp`, `montra_part_request`, `montra_offers_received`,
  `montra_rate_trader`, `montra_service_job`) are listed in `backend/.env.example`.
