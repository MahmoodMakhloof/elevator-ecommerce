#!/bin/bash

# Script to localize sub-order details page
FILE="frontend-trader/app/dashboard/sub-orders/[id]/page.tsx"

# Backup the file
cp "$FILE" "$FILE.backup"

# Replace hardcoded Arabic text with translation keys
sed -i '' 's/تكلفة الشحن/{t.orders.shippingCost}/g' "$FILE"
sed -i '' 's/مصاريف التوصيل/{t.orders.deliveryCost}/g' "$FILE"
sed -i '' 's/إجمالي الطلب/{t.orders.orderTotalForCustomer}/g' "$FILE"
sed -i '' 's/السعر للعميل/{t.orders.priceForCustomer}/g' "$FILE"
sed -i '' 's/سجل التتبع/{t.orders.trackingLog}/g' "$FILE"
sed -i '' 's/تم القبول/{t.orders.acceptedAt}/g' "$FILE"
sed -i '' 's/تم الشحن/{t.orders.shippedAt}/g' "$FILE"
sed -i '' 's/تم التوصيل/{t.orders.deliveredAt}/g' "$FILE"
sed -i '' 's/بيانات العميل/{t.orders.customerInfo}/g' "$FILE"
sed -i '' 's/غير متوفر/{t.common.loading}/g' "$FILE"
sed -i '' 's/معلومات العميل/{t.orders.customerDetails}/g' "$FILE"
sed -i '' 's/رقم الهاتف/{t.projects.phone}/g' "$FILE"
sed -i '' 's/اضغط للاتصال/{t.orders.clickToCall}/g' "$FILE"
sed -i '' 's/البريد الإلكتروني/{t.projects.email}/g' "$FILE"
sed -i '' 's/اضغط لإرسال بريد/{t.orders.clickToEmail}/g' "$FILE"
sed -i '' 's/عنوان التوصيل/{t.orders.deliveryAddress}/g' "$FILE"
sed -i '' 's/فتح في الخرائط/{t.orders.openInMaps}/g' "$FILE"
sed -i '' 's/ملاحظات العميل/{t.orders.customerNotes}/g' "$FILE"
sed -i '' 's/طريقة الدفع/{t.orders.paymentMethod}/g' "$FILE"
sed -i '' 's/الدفع عند الاستلام/Cash on Delivery/g' "$FILE"
sed -i '' 's/دفع إلكتروني/Online Payment/g' "$FILE"
sed -i '' 's/تفاصيل المنتجات/{t.orders.productDetails}/g' "$FILE"
sed -i '' 's/عدد المنتجات:/{t.orders.itemsCount}:/g' "$FILE"
sed -i '' 's/المنتج/{t.orders.product}/g' "$FILE"
sed -i '' 's/الكمية/{t.projects.quantity}/g' "$FILE"
sed -i '' 's/سعر المورد (للوحدة)/{t.orders.supplierPricePerUnit}/g' "$FILE"
sed -i '' 's/سعر البيع (للوحدة)/{t.orders.sellingPricePerUnit}/g' "$FILE"
sed -i '' 's/الإجمالي/{t.common.total}/g' "$FILE"
sed -i '' 's/تحديث حالة الطلب/{t.orders.updateOrderStatus}/g' "$FILE"
sed -i '' 's/سيتم تغيير حالة الطلب إلى/{t.orders.statusWillChange}/g' "$FILE"
sed -i '' 's/هل أنت متأكد من المتابعة؟/{t.orders.areSure}/g' "$FILE"
sed -i '' 's/إلغاء/{t.common.cancel}/g' "$FILE"
sed -i '' 's/تأكيد التحديث/{t.orders.confirmUpdate}/g' "$FILE"
sed -i '' 's/جاري المعالجة.../{t.orders.processing}/g' "$FILE"
sed -i '' 's/الإبلاغ عن فشل التسليم/{t.orders.reportFailure}/g' "$FILE"
sed -i '' 's/يرجى توضيح سبب عدم القدرة على تسليم الطلب/{t.orders.failureReasonPrompt}/g' "$FILE"
sed -i '' 's/السبب الرئيسي/{t.orders.mainReason}/g' "$FILE"
sed -i '' 's/اختر سبب الرفض\/الفشل/{t.orders.selectReason}/g' "$FILE"
sed -i '' 's/العميل لا يرد/{t.orders.customerUnreachable}/g' "$FILE"
sed -i '' 's/العميل رفض الاستلام/{t.orders.customerRefused}/g' "$FILE"
sed -i '' 's/العنوان غير صحيح/{t.orders.wrongAddress}/g' "$FILE"
sed -i '' 's/تلف في المنتجات/{t.orders.damagedItems}/g' "$FILE"
sed -i '' 's/سبب آخر/{t.orders.otherReason}/g' "$FILE"
sed -i '' 's/ملاحظات إضافية/{t.orders.additionalNotes}/g' "$FILE"
sed -i '' 's/اكتب مزيد من التفاصيل.../{t.orders.writeDetails}/g' "$FILE"
sed -i '' 's/تأكيد الفشل/{t.orders.confirmFailure}/g' "$FILE"

# Replace date formatting
sed -i '' 's/toLocaleString("ar-EG")/toLocaleString(locale === '\''ar'\'' ? '\''ar-EG'\'' : '\''en-US'\'')/g' "$FILE"
sed -i '' 's/toLocaleDateString("ar-EG")/toLocaleDateString(locale === '\''ar'\'' ? '\''ar-EG'\'' : '\''en-US'\'')/g' "$FILE"

# Replace currency formatting
sed -i '' 's/NumberFormat("ar-EG",/NumberFormat(locale === '\''ar'\'' ? '\''ar-EG'\'' : '\''en-US'\'',/g' "$FILE"

echo "Localization complete! Original file backed up to $FILE.backup"
