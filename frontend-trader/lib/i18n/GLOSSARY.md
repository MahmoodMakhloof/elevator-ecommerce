# Trader portal — i18n glossary & rules

Read this before writing any user-facing text in `frontend-trader`.
The portal serves **suppliers** (`TRADER`) and **cabin factories**
(`CABIN_MANUFACTURER`). Arabic is the default (RTL); English is secondary.

## Where messages live

```
lib/i18n/
  messages/ar/<namespace>.ts   ← source of truth for the SHAPE
  messages/en/<namespace>.ts   ← typed `typeof Ar`: missing/extra keys fail tsc
  messages/{ar,en}/index.ts    ← barrels (list every namespace in both)
  context.tsx                  ← I18nProvider, useI18n() → { t, locale, dir, setLocale }
  interpolate.ts               ← interpolate("أهلاً يا {name}", { name })
  types.ts                     ← Locale, Messages, LOCALE_COOKIE, dirFor()
  translations.ts              ← compat re-export only (do not edit)
```

**Add a key:** add it to `messages/ar/<ns>.ts` AND `messages/en/<ns>.ts`
(`npx tsc --noEmit` tells you if you forgot one). **Add a namespace:** create
both files, then import + list it in both `index.ts` barrels.
Never inline `locale === "ar" ? … : …` in new code — add a key.

Namespaces: `common`, `ui` (component defaults), `shell` (nav/top bar),
`notifications`, `auth`, `validation`, `errors`, `status` (every backend enum),
plus page namespaces `dashboard`, `orders`, `listings`, `itemRequests`,
`projects`, `returns`, `balance`, `settings`, `support`, `analytics`, `nav`
(legacy, prefer `shell`). Page agents may reshape their own page namespace
(rename/remove keys) as long as tsc stays green.

## Helpers (never hand-roll these)

| Need | Use |
|---|---|
| Placeholder text | `interpolate(t.x.y, { name })` from `@/lib/i18n` |
| Money | `<Money amount={x} />` or `formatCurrency(x, locale)` — whole pounds, never piastres |
| Counts | `formatNumber(n, locale)` |
| Dates | `<DateText value={d} withTime? relative? />` or `formatDate(d, { locale, withTime })` |
| Status label/colour | `<StatusBadge kind="subOrder" status={s} />`, `getStatusLabel(t, kind, s)` |
| Any caught error | `getErrorMessage(err, t, fallback?)` from `@/lib/api/errors` — never `err.message` / `response.data.message` |
| Zod messages | `t.validation.*` (build the schema inside the component with `useMemo(…, [t])`) |

## Tone

Simple, professional **Egyptian Arabic** — like a helpful account manager, not
a government form and not slang.

- Talk to the user directly: «طلبات مستنية ردك»، «ضيف سعرك ومخزونك على صنف موجود».
- Short confirmations in past tense: «اتحفظ»، «الطلب اتشحن»، «المنتج اتمسح».
- Errors say what happened + what to do: «معرفناش نحمّل الطلبات. حاول تاني.»
- Buttons are verbs: «ضيف منتج»، «اطبع الفاتورة»، «بلّغ عن فشل التسليم».
- No «يرجى / الرجاء / عذراً»، no «فشل X» as a sentence, no emojis, no ALL CAPS.
- Status labels stay short nouns/adjectives: «اتشحن»، «قيد المراجعة»، «ملغي».
- Numbers/emails/phones/codes inside Arabic: wrap in `<bdi dir="ltr">` (InfoRow `ltr`).
- English: plain, friendly sentence case ("Add listing", "Couldn't load orders").

## Canonical terms (one term per concept)

| Concept (backend) | عربي | English | Never use |
|---|---|---|---|
| Catalog item (`Item`) | **صنف** / الأصناف | **item** | منتج (for catalog items) |
| Supplier's price+stock on an item (`SupplierListing`) | **منتج** / منتجاتي | **listing** / My listings | عرض (reserved for quotes), قائمة |
| Supplier's share of a customer order (`SubOrder`) | **طلب** / طلبات العملاء | **order** / Customer orders | طلب فرعي، تعيين، التعيينات المعلقة |
| Order waiting for the supplier | طلب مستني ردك | order waiting on you | تعيين معلق |
| Customer order number | رقم الطلب | order number | — |
| Category | **القسم** / الأقسام | category | الفئة، التصنيف |
| Brand | **الماركة** | brand | العلامة التجارية |
| Stock | المخزون | stock | — |
| Lead time | مدة التجهيز | lead time | وقت التسليم (for listings) |
| Supplier price | سعرك | your price | سعر المورد |
| Item request (`ItemRequest`) | طلب إضافة صنف | item request | طلب صنف جديد (ok as button) |
| Project (customer BOM) | مشروع / المشاريع | project | — |
| Project quote (`ProjectOffer`) | **عرض سعر** | quote / offer | — |
| Open-market part request (`PartRequest`) | **طلب عرض سعر** / طلبات عرض سعر (nav, page title, inbox) | quote request / Quote requests | طلب سوق مفتوح، طلبات القطع (for these) |
| Project order (`ProjectOrder`) | طلب مشروع | project order | — |
| Cabin job offered to a factory (`CabinOffer`) | **عرض** (عروض وطلبات الكبائن) | offer | — |
| Cabin order (`CabinOrder`) | طلب كابينة | cabin order | — |
| Cabin price book | أسعار الكبائن | cabin prices | كتالوج الكابينة |
| Cabin factory | مصنع كبائن | cabin factory | مصنع الكابينة، manufacturer (UI) |
| Deposit | العربون | deposit | مقدم |
| Return (`ReturnRequest`) | مرتجع / المرتجعات | return | — |
| Exchange | استبدال | exchange | — |
| Delivery note | إذن التسليم | delivery note | — |
| Invoice (platform → supplier) | فاتورة | invoice | — |
| Balance page | **الحساب مع المنصة** | account with the platform | الرصيد (as page name) |
| What the account owes the platform | **مستحقات المنصة** | platform dues | عمولة، هامش |
| Support ticket | تذكرة / الدعم | ticket / support | — |
| Dashboard home | **الرئيسية** | Home | لوحة التحكم |
| Platform (Montra) | المنصة / فريق المنصة | the platform / Montra team | الإدارة |
| Customer | العميل | customer | — |
| Live / paused listing | ظاهر للعملاء / موقوف | Live / Paused | نشط / غير نشط |

### Status labels (from `t.status`, via StatusBadge)

- Returns: REQUESTED «طلب جديد», UNDER_REVIEW «قيد المراجعة», APPROVED «موافق عليه»,
  REJECTED «مرفوض», PROCESSING «جاري الاستلام», COMPLETED «مكتمل», CANCELLED «ملغي».
- Sub-orders: ASSIGNED «مطلوب تجهيزه», SHIPPED «اتشحن», DELIVERED «اتسلّم», DELIVERY_FAILED «فشل التسليم».
- Tones: success = done/paid/live; warning = needs the user / waiting; info = in
  progress; danger = failed/rejected/overdue; neutral = cancelled/closed/paused.

## Money visibility (owner decision 2026-09-16)

Suppliers and factories must **not** see the platform margin, commission rate
or customer mark-up. Show: what they are owed (their own price), the deposit
the platform holds, cash to collect on delivery, and what they owe the
platform on the account page. What they owe is always «مستحقات المنصة»
("platform dues") — never «عمولة» or a percentage. The legacy margin keys
(`platformCommission`, `totalMargin`, `priceForCustomer`, `commissionRate`…)
are gone; do not reintroduce them.
