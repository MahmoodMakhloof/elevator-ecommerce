# Sub-Order Details Page - i18n Updates Required

## Hardcoded Text to Replace

### Toast Messages
1. Line ~117: `toast.error("فشل تحميل تفاصيل الطلب")` → `toast.error(t.orders.noOrdersDescription)`
2. Line ~161: `toast.success(\`تم تحديث الحالة بنجاح\`)` → `toast.success(t.orders.statusUpdatedSuccess)`
3. Line ~164: `toast.error(error?.response?.data?.message || "فشل تحديث الحالة")` → `toast.error(error?.response?.data?.message || t.orders.statusUpdateFailed)`
4. Line ~175: `toast.success("تم الإبلاغ عن فشل التسليم")` → `toast.success(t.orders.failureReported)`
5. Line ~181: `toast.error(error?.response?.data?.message || "فشل العملية")` → `toast.error(error?.response?.data?.message || t.orders.operationFailed)`
6. Line ~193: `toast.error("فشل طباعة الفاتورة")` → `toast.error(t.common.error)`

### UI Text (Need to search and replace in JSX)
- All uses of `statusLabels[status]` → `getStatusLabel(status)`
- "جاري تحميل البيانات..." → `{t.orders.loadingData}`
- "طلب رقم:" → `{t.orders.orderNumber}:`
- "تم الإنشاء:" → `{t.orders.createdOn}:`
- "إجراءات سريعة:" → `{t.orders.quickActions}:`
- "طباعة الفاتورة" → `{t.orders.printInvoice}`
- "إذن تسليم" → `{t.orders.deliveryNote}`
- "تحديث الحالة إلى:" → `{t.orders.updateStatusTo}:`
- "إبلاغ عن فشل تسليم" → `{t.orders.reportDeliveryFailure}`
- "الملخص المالي" → `{t.orders.financialSummary}`
- "مستحقات المورد" → `{t.orders.supplierAmount}`
- "المبلغ المحول لك" → `{t.orders.supplierAmountDesc}`
- "عمولة المنصة" → `{t.orders.platformCommission}`
- "إجمالي الهامش" → `{t.orders.totalMargin}`
- "تكلفة الشحن" → `{t.orders.shippingCost}`
- "مصاريف التوصيل" → `{t.orders.deliveryCost}`
- "إجمالي الطلب" → `{t.orders.orderTotalForCustomer}`
- "السعر للعميل" → `{t.orders.priceForCustomer}`
- "سجل التتبع" → `{t.orders.trackingLog}`
- "تم القبول" → `{t.orders.acceptedAt}`
- "تم الشحن" → `{t.orders.shippedAt}`
- "تم التوصيل" → `{t.orders.deliveredAt}`
- "بيانات العميل" → `{t.orders.customerInfo}`
- "معلومات العميل" → `{t.orders.customerDetails}`
- "رقم الهاتف" → `{t.projects.phone}`
- "البريد الإلكتروني" → `{t.projects.email}`
- "اضغط للاتصال" → `{t.orders.clickToCall}`
- "اضغط لإرسال بريد" → `{t.orders.clickToEmail}`
- "عنوان التوصيل" → `{t.orders.deliveryAddress}`
- "فتح في الخرائط" → `{t.orders.openInMaps}`
- "ملاحظات العميل" → `{t.orders.customerNotes}`
- "طريقة الدفع" → `{t.orders.paymentMethod}`
- "الدفع عند الاستلام" → Cash on Delivery
- "دفع إلكتروني" → Online Payment
- "تفاصيل المنتجات" → `{t.orders.productDetails}`
- "عدد المنتجات:" → `{t.orders.itemsCount}:`
- "المنتج" → `{t.orders.product}`
- "الكمية" → `{t.projects.quantity}`
- "سعر المورد (للوحدة)" → `{t.orders.supplierPricePerUnit}`
- "سعر البيع (للوحدة)" → `{t.orders.sellingPricePerUnit}`
- "الإجمالي" → `{t.common.total}`
- "تحديث حالة الطلب" → `{t.orders.updateOrderStatus}`
- "سيتم تغيير حالة الطلب إلى" → `{t.orders.statusWillChange}`
- "هل أنت متأكد من المتابعة؟" → `{t.orders.areSure}`
- "إلغاء" → `{t.common.cancel}`
- "تأكيد التحديث" → `{t.orders.confirmUpdate}`
- "جاري المعالجة..." → `{t.orders.processing}`
- "الإبلاغ عن فشل التسليم" → `{t.orders.reportFailure}`
- "يرجى توضيح سبب عدم القدرة على تسليم الطلب" → `{t.orders.failureReasonPrompt}`
- "السبب الرئيسي" → `{t.orders.mainReason}`
- "اختر سبب الرفض/الفشل" → `{t.orders.selectReason}`
- "العميل لا يرد" → `{t.orders.customerUnreachable}`
- "العميل رفض الاستلام" → `{t.orders.customerRefused}`
- "العنوان غير صحيح" → `{t.orders.wrongAddress}`
- "تلف في المنتجات" → `{t.orders.damagedItems}`
- "سبب آخر" → `{t.orders.otherReason}`
- "ملاحظات إضافية" → `{t.orders.additionalNotes}`
- "اكتب مزيد من التفاصيل..." → `{t.orders.writeDetails}`
- "تأكيد الفشل" → `{t.orders.confirmFailure}`

## Date Formatting
Replace all instances of:
```typescript
new Date(date).toLocaleDateString("ar-EG", ...)
```
With:
```typescript
new Date(date).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', ...)
```

## Currency Formatting
Replace all instances of:
```typescript
new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" }).format(amount)
```
With:
```typescript
new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP" }).format(amount)
```
