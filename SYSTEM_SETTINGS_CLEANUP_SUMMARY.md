# System Settings Cleanup & Enhancement Summary

## ✅ Changes Completed

### 1. Removed Unused Settings

تم إزالة الإعدادات التالية لأنها غير مستخدمة في الكود:

- ❌ `min_order_amount` - لا يوجد validation للحد الأدنى للطلب
- ❌ `deposit_percentage` - منطق deposit معقد ويستخدم thresholds بدلاً من نسبة واحدة
- ❌ `shipping_fee_default` - تكلفة الشحن تأتي من supplier listings أو DTO
- ❌ `free_shipping_threshold` - منطق الشحن المجاني غير مطبق
- ❌ `platform_name` - يستخدم من CMS settings (`company.name`) وليس system settings
- ❌ `support_phone` - يستخدم من CMS settings (`company.phone`)
- ❌ `max_listings_per_trader` - لا يوجد validation للحد الأقصى

### 2. Added Critical Deposit Configuration Settings

تم إضافة إعدادات مهمة لجعل منطق deposit قابل للتكوين:

- ✅ `deposit_expiry_hours` (48) - عدد الساعات قبل انتهاء صلاحية deposit
- ✅ `deposit_large_order_threshold` (100000) - الحد الأدنى للطلبات الكبيرة (EGP)
- ✅ `deposit_large_order_percentage` (20) - نسبة deposit للطلبات الكبيرة (%)
- ✅ `deposit_medium_order_threshold_min` (20000) - الحد الأدنى للطلبات المتوسطة (EGP)
- ✅ `deposit_medium_order_threshold_max` (100000) - الحد الأقصى للطلبات المتوسطة (EGP)
- ✅ `deposit_medium_order_percentage` (15) - نسبة deposit للطلبات المتوسطة للمستخدمين الجدد (%)
- ✅ `trusted_user_months` (6) - عدد الأشهر لتعتبر المستخدم "موثوق" (deposit معفى للطلبات المتوسطة)

### 3. Kept Important Settings

- ✅ `commission_rate` (0.03) - مستخدم في `PricingEngineService`
- ✅ `commission_max_cap_egp` (1000) - مستخدم في `PricingEngineService`
- ✅ `supplier_accept_timeout_minutes` (30) - مستخدم في `SupplierAssignService` و `OrdersService`
- ✅ `order_assignment_mode` (automatic) - مستخدم في `OrdersService`
- ✅ `tax_rate` (0.14) - محفوظ للاستخدام المستقبلي في الفواتير
- ✅ `support_email` - مستخدم في `InvoiceService.generateInvoiceHTML()`

### 4. Code Changes

#### DepositService (`backend/src/payments/deposit.service.ts`)
- ✅ إضافة method `getDepositConfig()` لقراءة جميع إعدادات deposit من system settings
- ✅ تحديث `calculateDepositRequirement()` لاستخدام الإعدادات بدلاً من القيم hardcoded
- ✅ تحديث `createDeposit()` لاستخدام `deposit_expiry_hours` من settings

#### InvoiceService (`backend/src/payments/invoice.service.ts`)
- ✅ إضافة method `getSupportEmail()` لقراءة support email من system settings
- ✅ تحديث `generateInvoiceHTML()` لاستخدام support email من settings

#### PaymentsService (`backend/src/payments/payments.service.ts`)
- ✅ تحديث `createOrderWithPayment()` لإزالة hardcoded `expiryHours: 48`

#### Seed Script (`backend/prisma/seed.ts`)
- ✅ تنظيف seed script لإزالة settings غير المستخدمة
- ✅ إضافة settings الجديدة للdeposit configuration
- ✅ إضافة `support_email` setting

## 📊 Final System Settings List

### Pricing Settings
1. `commission_rate` - 3% commission
2. `commission_max_cap_egp` - 1000 EGP max commission cap
3. `tax_rate` - 14% VAT (for future use)

### Payment/Deposit Settings
4. `deposit_expiry_hours` - 48 hours
5. `deposit_large_order_threshold` - 100,000 EGP
6. `deposit_large_order_percentage` - 20%
7. `deposit_medium_order_threshold_min` - 20,000 EGP
8. `deposit_medium_order_threshold_max` - 100,000 EGP
9. `deposit_medium_order_percentage` - 15%
10. `trusted_user_months` - 6 months

### Order Settings
11. `supplier_accept_timeout_minutes` - 30 minutes
12. `order_assignment_mode` - automatic/manual

### General Settings
13. `support_email` - support@elevator-parts.com

## 🎯 Benefits

1. **Configurability**: يمكن للـ admin تغيير منطق deposit من admin panel بدون تغيير الكود
2. **Maintainability**: كل القيم الهامة في مكان واحد (system settings)
3. **Flexibility**: يمكن تعديل thresholds ونسب deposit بسهولة
4. **Clean Codebase**: إزالة settings غير المستخدمة يحسن الوضوح

## 📝 Next Steps (Optional)

1. **Admin UI**: إضافة UI في admin panel لتعديل deposit settings
2. **Validation**: إضافة validation للقيم (مثلاً: deposit percentage بين 0-100)
3. **Audit Log**: تسجيل تغييرات settings في activity logs
4. **Min Order Amount**: إذا رغبت في تطبيق حد أدنى للطلبات، أضف validation في `OrdersService.create()`

