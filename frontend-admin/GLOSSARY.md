# Montra Admin — Arabic glossary & copy rules

Read this before writing any user-facing text in `frontend-admin`. The admin is Arabic-only (`ar-EG`, RTL).

## Tone

Professional Egyptian Arabic addressed to staff: clear, polite, neutral. No slang and no colloquial spellings; no English where an Arabic term exists.

| Write | Not |
|---|---|
| تعذّر تحميل البيانات | معرفناش نحمّل البيانات |
| حدثت مشكلة أثناء تحميل الصفحة | الصفحة بايظة |
| لا توجد طلبات | مفيش طلبات |

## Terms

| Term | Use for | Avoid |
|---|---|---|
| الأصناف | Catalog items | المنتجات |
| التجار | Trader accounts in general | |
| الموردون | Suppliers of items | |
| مصانع الكبائن | Cabin manufacturers | المصنّعين |
| العملاء | Customers | الزبائن |
| الطلب / الطلبات | Orders | الأوردر |
| العربون | Deposit | الدفعة المقدمة (except where the nav search keyword needs it) |
| المستحقات | Dues | |
| العمولة | Commission | |
| عرض السعر | Quote | الكوتيشن |
| قائمة المواد | BOM | BOM, بوم (keyword aliases for search only) |
| المرتجعات | Returns | |
| الإيصال | Receipt | |
| المحفظة | Wallet | |

Sidebar and page titles come from `lib/nav/nav-config.ts`; reuse those labels verbatim in `PageHeader` titles.

## Button verbs

حفظ، إلغاء، حذف، تأكيد، اعتماد، رفض، إضافة، تعديل، تصدير، استيراد.

- One verb per button; the object goes in the title or description, not the label.
- Destructive confirmations name the object in the title: "حذف الصنف؟" with `tone: "destructive"` and `confirmLabel: "حذف"`.
- Dialog defaults already provide "هل أنت متأكد؟", "تأكيد", "إلغاء", "السبب", "اختياري".

## Formats

| Value | Rule |
|---|---|
| Money | `<Money amount={x} />` or `formatMoney(x)`: whole pounds, "١٬٥٧٥ ج.م.", never decimals |
| Numbers | `formatNumber(n)` |
| Dates | `<DateText value={d} withTime? relative? />`, or `formatDateText` / `formatRelativeTime` |
| Digits | Arabic-Indic digits everywhere (the helpers use `ar-EG`; never `toLocaleString("en")` or raw numbers in text) |
| IDs, emails, phones, codes | Wrap in `<bdi dir="ltr">`, or `<InfoRow ltr />` |
| Status labels | `<StatusBadge />`; labels come from `arabicLabel` in `lib/i18n` |

## Messages

| Case | Copy |
|---|---|
| Success | تم حفظ التغييرات |
| Failure | تعذّر حفظ التغييرات, followed by the reason from `arabicErrorMessage(message, status)` (`@/lib/i18n`) |
| Load failure | `ErrorState` default: "تعذّر تحميل البيانات" |
| Empty list | "لا توجد …" plus what will appear here or what to do |
| Required field | "السبب مطلوب" style: noun + مطلوب; generic fallback "هذا الحقل مطلوب" only when no noun is available (usePrompt's default — pass `requiredMessage` to name the noun) |

```tsx
try {
  await apiClient.updateThing(id, body);
  toast.success("تم حفظ التغييرات");
} catch (e) {
  const err = e as { response?: { data?: { message?: unknown }; status?: number }; message?: string };
  toast.error(`تعذّر حفظ التغييرات: ${arabicErrorMessage(err.response?.data?.message ?? err.message, err.response?.status)}`);
}
```

Failure messages use the "تعذّر …" form with the shadda; do not use "فشل" or "حصل خطأ".
