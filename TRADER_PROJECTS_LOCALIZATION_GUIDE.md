# Trader Projects Pages Localization Guide

## Overview
The trader projects pages contain extensive hardcoded Arabic text that needs to be localized. This guide outlines the required translations and changes.

## Files to Localize

### 1. Projects List Page
**File**: `frontend-trader/app/dashboard/projects/page.tsx`

**Current State**: Fully hardcoded in Arabic
**Status**: ❌ Not localized

**Required Changes**:
- Import `useI18n` hook (already imported ✅)
- Add translation keys for all hardcoded text
- Replace all Arabic strings with `t.projects.*` calls

**Hardcoded Text to Replace** (partial list):
- "تحديث" → `t.common.refresh`
- "تصدير" → `t.common.export`
- "إجمالي المشاريع" → `t.projects.totalProjects`
- "مسودة" → `t.projects.status.draft`
- "في انتظار العروض" → `t.projects.status.pendingQuotes`
- "تم تقديم العروض" → `t.projects.status.quoted`
- "تم الطلب" → `t.projects.status.ordered`
- "ملغية" → `t.projects.status.cancelled`
- "ترتيب حسب" → `t.common.sortBy`
- "الأحدث أولاً" → `t.common.newest`
- "الأقدم أولاً" → `t.common.oldest`
- "الأعلى قيمة" → `t.projects.highestValue`
- "بحث في المشاريع..." → `t.projects.searchProjects`
- "المباني" → `t.projects.buildings`
- "الأدوار" → `t.projects.floors`
- "المصاعد" → `t.projects.elevators`
- "العميل" → `t.common.customer`
- "عمولة مستحقة" → `t.projects.commissionAccrued`
- And many more...

### 2. Project Details Page
**File**: `frontend-trader/app/dashboard/projects/[id]/page.tsx`

**Current State**: Fully hardcoded in Arabic
**Status**: ❌ Not localized

**Required Changes**:
- Import `useI18n` hook
- Add translation keys
- Replace all hardcoded text

**Hardcoded Text to Replace** (partial list):
- "جاري التحميل..." → `t.common.loading`
- "المشروع غير موجود" → `t.projects.notFound`
- "رجوع" → `t.common.back`
- "تحديث" → `t.common.refresh`
- "تصدير" → `t.common.export`
- "معلومات العميل" → `t.projects.customerInfo`
- "معلومات الطلب" → `t.projects.orderInfo`
- "عرض التفاصيل" → `t.common.viewDetails`
- "حالة الطلب" → `t.orders.orderStatus`
- "عدد المنتجات" → `t.common.itemCount`
- "عمولة المنصة" → `t.projects.platformCommission`
- "نسبة العمولة" → `t.projects.commissionRate`
- "حالة التوصيل" → `t.orders.deliveryStatus`
- "تم الشحن" → `t.orders.status.shipped`
- "تم التوصيل" → `t.orders.status.delivered`
- "فشل التوصيل" → `t.orders.status.deliveryFailed`
- "قائمة المواد (BOM)" → `t.projects.bomList`
- "المواصفات الفنية للمصاعد" → `t.projects.technicalSpecs`
- "الحمولة" → `t.projects.capacity`
- "السرعة" → `t.projects.speed`
- "عدد الوقفات" → `t.projects.stops`
- "نوع الباب" → `t.projects.doorType`
- "نوع الماكينة" → `t.projects.machineType`
- "نوع التحكم" → `t.projects.controlType`
- And many more...

### 3. Project Order Details Page
**File**: `frontend-trader/app/dashboard/project-orders/[id]/page.tsx`

**Current State**: Fully hardcoded in Arabic
**Status**: ❌ Not localized

**Required Changes**:
- Import `useI18n` hook
- Add translation keys
- Replace all hardcoded text
- Update `statusLabels` object to use translations

**Hardcoded Text to Replace** (partial list):
- "طلب مشروع" → `t.projects.projectOrder`
- "طلب رقم" → `t.orders.orderNumber`
- "تم الإنشاء" → `t.common.createdAt`
- "إجراءات سريعة" → `t.common.quickActions`
- "طباعة الفاتورة" → `t.orders.printInvoice`
- "إذن تسليم" → `t.orders.deliveryNote`
- "تحديث الحالة إلى" → `t.orders.updateStatusTo`
- "إبلاغ عن فشل تسليم" → `t.orders.reportDeliveryFailure`
- "الملخص المالي" → `t.orders.financialSummary`
- "مستحقات المورد" → `t.orders.supplierDues`
- "المبلغ المحول لك" → `t.orders.amountTransferred`
- "عمولة المنصة" → `t.projects.platformCommission`
- "إجمالي الهامش" → `t.orders.totalMargin`
- "تكلفة الشحن" → `t.orders.shippingCost`
- "مصاريف التوصيل" → `t.orders.deliveryCost`
- "إجمالي الطلب" → `t.orders.orderTotal`
- "السعر للعميل" → `t.orders.customerPrice`
- "سجل التتبع" → `t.orders.trackingHistory`
- "بيانات العميل" → `t.orders.customerData`
- "معلومات العميل" → `t.orders.customerInfo`
- "رقم الهاتف" → `t.common.phone`
- "اضغط للاتصال" → `t.common.clickToCall`
- "البريد الإلكتروني" → `t.common.email`
- "اضغط لإرسال بريد" → `t.common.clickToEmail`
- "عنوان التوصيل" → `t.orders.deliveryAddress`
- "فتح في الخرائط" → `t.common.openInMaps`
- "ملاحظات العميل" → `t.orders.customerNotes`
- "طريقة الدفع" → `t.orders.paymentMethod`
- "الدفع عند الاستلام" → `t.orders.cashOnDelivery`
- "دفع إلكتروني" → `t.orders.onlinePayment`
- "تفاصيل المنتجات" → `t.orders.itemDetails`
- "عدد المنتجات" → `t.common.itemCount`
- "المنتج" → `t.common.item`
- "الكمية" → `t.common.quantity`
- "سعر المورد (للوحدة)" → `t.orders.supplierUnitPrice`
- "سعر البيع (للوحدة)" → `t.orders.sellingUnitPrice`
- "الإجمالي" → `t.common.total`
- "تحديث حالة الطلب" → `t.orders.updateOrderStatus`
- "سيتم تغيير حالة الطلب إلى" → `t.orders.statusWillChangeTo`
- "هل أنت متأكد من المتابعة؟" → `t.common.confirmProceed`
- "إلغاء" → `t.common.cancel`
- "تأكيد التحديث" → `t.common.confirmUpdate`
- "الإبلاغ عن فشل التسليم" → `t.orders.reportDeliveryFailure`
- "يرجى توضيح سبب عدم القدرة على تسليم الطلب" → `t.orders.deliveryFailureReason`
- "السبب الرئيسي" → `t.common.mainReason`
- "اختر سبب الرفض/الفشل" → `t.orders.selectFailureReason`
- "العميل لا يرد" → `t.orders.customerUnreachable`
- "العميل رفض الاستلام" → `t.orders.customerRefused`
- "العنوان غير صحيح" → `t.orders.wrongAddress`
- "تلف في المنتجات" → `t.orders.damagedItems`
- "سبب آخر" → `t.common.other`
- "ملاحظات إضافية" → `t.common.additionalNotes`
- "اكتب مزيد من التفاصيل..." → `t.common.writeMoreDetails`
- "تأكيد الفشل" → `t.orders.confirmFailure`
- And many more...

## Required Translation Keys

### Add to `frontend-trader/lib/i18n/translations.ts`

```typescript
projects: {
  // List page
  myProjects: 'مشاريعي',
  availableProjects: 'المشاريع المتاحة',
  totalProjects: 'إجمالي المشاريع',
  highestValue: 'الأعلى قيمة',
  searchProjects: 'بحث في المشاريع...',
  buildings: 'المباني',
  floors: 'الأدوار',
  elevators: 'المصاعد',
  commissionAccrued: 'عمولة مستحقة',
  projectValue: 'قيمة',
  inProgress: 'قيد الإنشاء',
  pending: 'منتظرة',
  readyToOrder: 'جاهزة للطلب',
  active: 'نشطة',
  inactive: 'غير نشطة',
  
  // Details page
  notFound: 'المشروع غير موجود',
  customerInfo: 'معلومات العميل',
  orderInfo: 'معلومات الطلب',
  platformCommission: 'عمولة المنصة',
  commissionRate: 'نسبة العمولة',
  bomList: 'قائمة المواد (BOM)',
  technicalSpecs: 'المواصفات الفنية للمصاعد',
  capacity: 'الحمولة',
  speed: 'السرعة',
  stops: 'عدد الوقفات',
  doorType: 'نوع الباب',
  machineType: 'نوع الماكينة',
  controlType: 'نوع التحكم',
  cabinType: 'نوع الكابينة',
  driveType: 'نوع المحرك',
  requiredQuantity: 'الكمية المطلوبة',
  offersSubmitted: 'عروض مقدمة',
  totalElevators: 'إجمالي المصاعد',
  perBuilding: 'لكل مبنى',
  
  // Project order
  projectOrder: 'طلب مشروع',
  
  status: {
    draft: 'مسودة',
    pendingQuotes: 'في انتظار العروض',
    quoted: 'تم تقديم العروض',
    ordered: 'تم الطلب',
    cancelled: 'ملغي',
    pending: 'في انتظار العروض',
    accepted: 'تم الطلب',
  },
},

orders: {
  // ... existing order translations ...
  
  // Add project order specific
  financialSummary: 'الملخص المالي',
  supplierDues: 'مستحقات المورد',
  amountTransferred: 'المبلغ المحول لك',
  totalMargin: 'إجمالي الهامش',
  shippingCost: 'تكلفة الشحن',
  deliveryCost: 'مصاريف التوصيل',
  orderTotal: 'إجمالي الطلب',
  customerPrice: 'السعر للعميل',
  trackingHistory: 'سجل التتبع',
  customerData: 'بيانات العميل',
  deliveryAddress: 'عنوان التوصيل',
  customerNotes: 'ملاحظات العميل',
  paymentMethod: 'طريقة الدفع',
  cashOnDelivery: 'الدفع عند الاستلام',
  onlinePayment: 'دفع إلكتروني',
  itemDetails: 'تفاصيل المنتجات',
  supplierUnitPrice: 'سعر المورد (للوحدة)',
  sellingUnitPrice: 'سعر البيع (للوحدة)',
  updateOrderStatus: 'تحديث حالة الطلب',
  statusWillChangeTo: 'سيتم تغيير حالة الطلب إلى',
  reportDeliveryFailure: 'الإبلاغ عن فشل التسليم',
  deliveryFailureReason: 'يرجى توضيح سبب عدم القدرة على تسليم الطلب',
  selectFailureReason: 'اختر سبب الرفض/الفشل',
  customerUnreachable: 'العميل لا يرد',
  customerRefused: 'العميل رفض الاستلام',
  wrongAddress: 'العنوان غير صحيح',
  damagedItems: 'تلف في المنتجات',
  confirmFailure: 'تأكيد الفشل',
  printInvoice: 'طباعة الفاتورة',
  deliveryNote: 'إذن تسليم',
  updateStatusTo: 'تحديث الحالة إلى',
  deliveryStatus: 'حالة التوصيل',
  
  status: {
    pending: 'قيد الانتظار',
    confirmed: 'مؤكد',
    assigned: 'مُسند',
    shipped: 'تم الشحن',
    delivered: 'تم التوصيل',
    deliveryFailed: 'فشل التسليم',
    cancelled: 'ملغي',
  },
},

common: {
  // ... existing common translations ...
  
  // Add missing
  refresh: 'تحديث',
  export: 'تصدير',
  sortBy: 'ترتيب حسب',
  newest: 'الأحدث أولاً',
  oldest: 'الأقدم أولاً',
  customer: 'العميل',
  phone: 'رقم الهاتف',
  clickToCall: 'اضغط للاتصال',
  email: 'البريد الإلكتروني',
  clickToEmail: 'اضغط لإرسال بريد',
  openInMaps: 'فتح في الخرائط',
  mainReason: 'السبب الرئيسي',
  other: 'سبب آخر',
  additionalNotes: 'ملاحظات إضافية',
  writeMoreDetails: 'اكتب مزيد من التفاصيل...',
  confirmProceed: 'هل أنت متأكد من المتابعة؟',
  confirmUpdate: 'تأكيد التحديث',
  itemCount: 'عدد المنتجات',
  item: 'المنتج',
  quantity: 'الكمية',
  quickActions: 'إجراءات سريعة',
  createdAt: 'تم الإنشاء',
  viewDetails: 'عرض التفاصيل',
},
```

## English Translations

All the above keys need English equivalents. Example:

```typescript
en: {
  projects: {
    myProjects: 'My Projects',
    availableProjects: 'Available Projects',
    totalProjects: 'Total Projects',
    // ... etc
  },
  // ... etc
}
```

## Implementation Steps

1. **Add all translation keys** to `frontend-trader/lib/i18n/translations.ts`
2. **Import useI18n** in each page component
3. **Replace hardcoded text** with translation calls
4. **Update status objects** to use translations
5. **Test both languages** thoroughly

## Estimated Effort

- **Translation keys**: ~200+ keys to add
- **Code changes**: ~500+ lines to modify
- **Testing**: Full regression testing required
- **Time estimate**: 4-6 hours

## Priority

**HIGH** - These are core trader functionality pages with extensive user-facing text.

## Notes

- The project order details page has the most complex UI with many status-dependent messages
- All three pages share common patterns (status badges, customer info, financial summaries)
- Consider extracting shared components for status badges and customer info cards
- The `statusLabels` object in project-orders page should be converted to use `getStatusLabel()` function with translations

## Status

❌ **NOT STARTED** - Awaiting translation key additions and implementation
