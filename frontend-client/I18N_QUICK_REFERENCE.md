# i18n Quick Reference Card

## Import
```typescript
import { useI18n } from '@/lib/i18n';
```

## Basic Usage
```typescript
const { t, locale, setLocale, dir } = useI18n();

// Use translations
<h1>{t.home.hero.title}</h1>

// Check current language
{locale === 'ar' ? 'Arabic' : 'English'}

// Change language
<button onClick={() => setLocale('en')}>Switch to English</button>

// Check direction
{dir === 'rtl' ? 'Right to Left' : 'Left to Right'}
```

## RTL-Aware Classes

### Icons with Text
```tsx
// ❌ Wrong
<Icon className="mr-2" />

// ✅ Correct
<Icon className="ltr:mr-2 rtl:ml-2" />
```

### Arrows
```tsx
// ❌ Wrong
<ArrowRight className="ml-2" />

// ✅ Correct
<ArrowRight className="ltr:ml-2 rtl:mr-2" />
```

### Absolute Positioning
```tsx
// ❌ Wrong
<div className="absolute right-4" />

// ✅ Correct
<div className="absolute ltr:right-4 rtl:left-4" />
```

### Padding/Margin
```tsx
// ❌ Wrong
<div className="pl-4" />

// ✅ Correct
<div className="ltr:pl-4 rtl:pr-4" />
```

## Common Translations

```typescript
// Common
t.common.loading          // "جاري التحميل..." / "Loading..."
t.common.save            // "حفظ" / "Save"
t.common.cancel          // "إلغاء" / "Cancel"
t.common.viewAll         // "عرض الكل" / "View all"
t.common.egp             // "ج.م" / "EGP"

// Navigation
t.nav.home               // "الرئيسية" / "Home"
t.nav.items              // "المنتجات" / "Products"
t.nav.projects           // "المشاريع" / "Projects"
t.nav.cart               // "السلة" / "Cart"
t.nav.login              // "تسجيل الدخول" / "Login"

// Home
t.home.hero.title        // "توريد قطع غيار المصاعد" / "Source Elevator Parts"
t.home.hero.uploadBomBtn // "ارفع قائمة المواد واحصل على عروض" / "Upload BOM & Get Quotes"

// Items
t.items.addToCart        // "أضف للسلة" / "Add to cart"
t.items.inStock          // "متوفر" / "In stock"

// Projects
t.projects.createNew     // "مشروع جديد" / "New Project"
t.projects.uploadBom     // "ارفع قائمة المواد" / "Upload BOM"

// Cart
t.cart.checkout          // "إتمام الطلب" / "Checkout"
t.cart.total             // "الإجمالي" / "Total"

// Orders
t.orders.viewOrder       // "عرض الطلب" / "View Order"
t.orders.trackOrder      // "تتبع الطلب" / "Track Order"
```

## Adding New Translations

1. Open `lib/i18n/translations.ts`
2. Add to both objects:

```typescript
ar: {
  mySection: {
    myKey: 'النص بالعربية',
  },
},
en: {
  mySection: {
    myKey: 'Text in English',
  },
}
```

3. Use in component:
```typescript
{t.mySection.myKey}
```

## Complete Example

```typescript
"use client";

import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Plus, ArrowRight } from 'lucide-react';

export function MyPage() {
  const { t } = useI18n();
  
  return (
    <div className="space-y-6">
      {/* Title */}
      <h1 className="text-3xl font-bold">
        {t.mySection.title}
      </h1>
      
      {/* Button with icon */}
      <Button>
        <Plus className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
        {t.mySection.createButton}
      </Button>
      
      {/* Link with arrow */}
      <a href="#" className="flex items-center gap-2">
        {t.common.viewAll}
        <ArrowRight className="h-4 w-4" />
      </a>
      
      {/* Positioned element */}
      <div className="relative">
        <span className="absolute top-2 ltr:right-2 rtl:left-2">
          {t.mySection.badge}
        </span>
      </div>
    </div>
  );
}
```

## Testing Checklist

- [ ] Text displays in correct language
- [ ] Layout direction is correct (RTL/LTR)
- [ ] Icons are on correct side
- [ ] Arrows point in correct direction
- [ ] Absolute positioned elements are correct
- [ ] Font is appropriate (Cairo/Inter)
- [ ] Language switcher works
- [ ] Preference persists on reload

## Tips

1. **Always test both languages** before committing
2. **Use semantic keys** not literal translations
3. **Keep translations short** for buttons/labels
4. **Be consistent** with terminology
5. **Use common translations** when available
6. **Add context** in comments for translators

## Need Help?

See full documentation:
- `LOCALIZATION_GUIDE.md` - Complete guide
- `LOCALIZATION_TEMPLATE.md` - Step-by-step template
