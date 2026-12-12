# Remaining Pages Localization Guide

## Pages to Localize

Based on the URLs provided:
1. `/dashboard/sub-orders/[id]` - Sub Order Details
2. `/dashboard/projects` - Projects List  
3. `/dashboard/projects/[id]` - Project Details
4. `/dashboard/project-orders/[id]` - Project Order Details

## Current Status

### ✅ Already Complete
- Translation keys added to `lib/i18n/translations.ts`
- i18n hook imported in sub-order details page
- `getStatusLabel()` helper function added

### 🔄 Needs Implementation

#### 1. Sub Order Details (`/dashboard/sub-orders/[id]/page.tsx`)

**Status**: Partially started - needs completion

**Required Changes**:

```typescript
// Replace all hardcoded Arabic text with translation keys

// Toast messages
toast.error("فشل تحميل تفاصيل الطلب") 
→ toast.error(t.common.error)

toast.success(`تم تحديث الحالة بنجاح`) 
→ toast.success(t.orders.statusUpdatedSuccess)

toast.error("فشل تحديث الحالة") 
→ toast.error(t.orders.statusUpdateFailed)

toast.success("تم الإبلاغ عن فشل التسليم") 
→ toast.success(t.orders.failureReported)

// UI Text - replace all instances
"جاري تحميل البيانات..." → {t.orders.loadingData}
"طلب رقم:" → {t.orders.orderNumber}:
"الملخص المالي" → {t.orders.financialSummary}
"مستحقات المورد" → {t.orders.supplierAmount}
"عمولة المنصة" → {t.orders.platformCommission}
"بيانات العميل" → {t.orders.customerInfo}
"تفاصيل المنتجات" → {t.orders.productDetails}

// Status labels - already have helper function
statusLabels[status] → getStatusLabel(status)

// Date formatting
new Date(date).toLocaleDateString("ar-EG", ...)
→ new Date(date).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', ...)

// Currency formatting  
new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" })
→ new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: "currency", currency: "EGP" })
```

#### 2. Projects List (`/dashboard/projects/page.tsx`)

**Status**: Already localized ✅

This page already uses `useI18n` and translation keys.

#### 3. Project Details (`/dashboard/projects/[id]/page.tsx`)

**Status**: Needs localization

**Required Changes**:

```typescript
// 1. Add i18n import
import { useI18n } from "@/lib/i18n";

// 2. Use hook in component
const { t, locale } = useI18n();

// 3. Replace hardcoded text
"جاري التحميل..." → {t.common.loading}
"المشروع غير موجود" → {t.projects.notFound}
"رجوع" → {t.projects.back}
"تحديث" → {t.projects.refresh}
"تصدير" → {t.projects.export}
"المباني" → {t.projects.buildings}
"عدد المباني" → {t.projects.buildingsCount}
"الأدوار" → {t.projects.floors}
"لكل مبنى" → {t.projects.floorsPerBuilding}
"المصاعد" → {t.projects.elevators}
"إجمالي المصاعد" → {t.projects.totalElevators}
"العروض" → {t.projects.offers}
"عروض مقدمة" → {t.projects.offersSubmitted}
"معلومات العميل" → {t.projects.customerInfo}
"الاسم" → {t.projects.name}
"البريد الإلكتروني" → {t.projects.email}
"الهاتف" → {t.projects.phone}
"تاريخ الإنشاء" → {t.projects.createdAt}
"معلومات الطلب" → {t.projects.orderInfo}
"عمولة المنصة" → {t.projects.platformCommission}
"نسبة العمولة" → {t.projects.commissionRate}
"عمولة مستحقة" → {t.projects.commissionAccrued}
"مستحقة" → {t.projects.accrued}
"حالة التوصيل" → {t.projects.deliveryStatus}
"تم الشحن" → {t.projects.shipped}
"تم التوصيل" → {t.projects.delivered}
"فشل التوصيل" → {t.projects.deliveryFailed}
"السبب" → {t.projects.failureReason}
"قائمة المواد (BOM)" → {t.projects.bomItems}
"منتج" → {t.projects.bomItemsCount}
"دور المنتج" → {t.projects.productRole}
"الفئة" → {t.projects.category}
"كود" → {t.projects.code}
"الكمية المطلوبة" → {t.projects.requiredQuantity}
"المواصفات الفنية للمصاعد" → {t.projects.specifications}
"مصعد" → {t.projects.elevator}
"الحمولة" → {t.projects.capacity}
"السرعة" → {t.projects.speed}
"عدد الوقفات" → {t.projects.stops}
"نوع الباب" → {t.projects.doorType}
"نوع الماكينة" → {t.projects.machineType}
"نوع التحكم" → {t.projects.controlType}
"نوع الكابينة" → {t.projects.cabinType}
"نوع المحرك" → {t.projects.driveType}

// 4. Status labels
const getStatusLabel = (status: string) => {
  const statusMap: Record<string, string> = {
    DRAFT: t.projects.status.draft,
    PENDING_QUOTES: t.projects.status.pendingQuotes,
    QUOTED: t.projects.status.quoted,
    ORDERED: t.projects.status.ordered,
    CANCELLED: t.projects.status.cancelled,
  };
  return statusMap[status] || status;
};

// Use: getStatusLabel(project.status)

// 5. Date formatting
new Date(project.createdAt).toLocaleDateString(
  locale === 'ar' ? 'ar-EG' : 'en-US',
  { year: 'numeric', month: 'long', day: 'numeric' }
)

// 6. Currency formatting
project.order.total.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')
```

#### 4. Project Order Details (`/dashboard/project-orders/[id]/page.tsx`)

**Status**: Needs localization

**Similar changes as Project Details page**

## Quick Implementation Steps

### Step 1: Complete Sub-Order Details
```bash
# File: frontend-trader/app/dashboard/sub-orders/[id]/page.tsx
# Already has i18n imported and getStatusLabel helper
# Just need to replace all hardcoded Arabic strings with t.orders.* keys
```

### Step 2: Localize Project Details
```bash
# File: frontend-trader/app/dashboard/projects/[id]/page.tsx
1. Add: import { useI18n } from "@/lib/i18n";
2. Add: const { t, locale } = useI18n();
3. Add getStatusLabel helper function
4. Replace all hardcoded Arabic text
5. Update date/currency formatting
```

### Step 3: Localize Project Order Details
```bash
# File: frontend-trader/app/dashboard/project-orders/[id]/page.tsx
# Same steps as Project Details
```

## Translation Keys Available

All necessary translation keys are already added in `lib/i18n/translations.ts`:

- `t.common.*` - Common terms (loading, error, success, etc.)
- `t.orders.*` - Order-related translations
- `t.projects.*` - Project-related translations
- `t.orders.status.*` - Order status labels
- `t.projects.status.*` - Project status labels

## Testing Checklist

After implementation:
- [ ] Switch language and verify all text changes
- [ ] Check RTL/LTR layout
- [ ] Verify dates format correctly
- [ ] Verify currency formats correctly
- [ ] Check status labels display correctly
- [ ] Test toast notifications
- [ ] Verify Arabic fields from backend display when available

## Estimated Effort

- Sub-Order Details: 30 minutes (already started)
- Project Details: 45 minutes
- Project Order Details: 45 minutes

**Total: ~2 hours**

## Benefits

Once complete:
- ✅ Full bilingual support for all trader pages
- ✅ Consistent user experience
- ✅ Professional Arabic interface
- ✅ Easy language switching
- ✅ Proper RTL layout
- ✅ Localized dates and numbers

## Next Steps

1. Complete sub-order details page (highest priority - user provided URL)
2. Localize project details page
3. Localize project order details page
4. Test all pages in both languages
5. Update documentation

## Notes

- All translation keys are already defined
- i18n system is fully functional
- Just need to replace hardcoded text with translation keys
- Use find/replace for efficiency
- Test after each page completion
