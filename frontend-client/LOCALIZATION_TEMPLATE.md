# Localization Template

Use this template when localizing new pages or components.

## Step 1: Add Translations

Add your translations to `lib/i18n/translations.ts`:

```typescript
// In translations.ts, add to both ar and en objects:

ar: {
  // ... existing translations
  yourFeature: {
    title: 'العنوان بالعربية',
    subtitle: 'العنوان الفرعي',
    description: 'الوصف',
    button: 'زر',
    placeholder: 'نص توضيحي',
    // Add more as needed
  },
},

en: {
  // ... existing translations
  yourFeature: {
    title: 'Title in English',
    subtitle: 'Subtitle',
    description: 'Description',
    button: 'Button',
    placeholder: 'Placeholder text',
    // Add more as needed
  },
}
```

## Step 2: Import and Use in Component

```typescript
"use client"; // If it's a client component

import { useI18n } from '@/lib/i18n';

export function YourComponent() {
  const { t, locale, dir } = useI18n();
  
  return (
    <div>
      <h1>{t.yourFeature.title}</h1>
      <p>{t.yourFeature.description}</p>
      
      {/* For buttons with icons, use directional classes */}
      <button>
        <Icon className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
        {t.yourFeature.button}
      </button>
    </div>
  );
}
```

## Step 3: Handle RTL Layout

### Common Patterns

**Icons with text:**
```tsx
// Before
<Icon className="mr-2" />

// After (RTL-aware)
<Icon className="ltr:mr-2 rtl:ml-2" />
```

**Arrows:**
```tsx
// Before
<ArrowRight className="ml-2" />

// After (RTL-aware)
<ArrowRight className="ltr:ml-2 rtl:mr-2" />
```

**Flex direction:**
```tsx
// Usually automatic, but if needed:
<div className="flex ltr:flex-row rtl:flex-row-reverse">
```

**Text alignment:**
```tsx
// Usually automatic via CSS, but if needed:
<div className="ltr:text-left rtl:text-right">
```

**Positioning:**
```tsx
// Before
<div className="absolute right-4">

// After
<div className="absolute ltr:right-4 rtl:left-4">
```

## Common Translation Keys Already Available

```typescript
// Common
t.common.loading
t.common.error
t.common.success
t.common.save
t.common.cancel
t.common.delete
t.common.edit
t.common.view
t.common.search
t.common.viewAll
t.common.items
t.common.egp

// Navigation
t.nav.home
t.nav.items
t.nav.categories
t.nav.projects
t.nav.traders
t.nav.cart
t.nav.favorites
t.nav.orders
t.nav.profile
t.nav.login
t.nav.register
t.nav.logout

// Items
t.items.title
t.items.searchPlaceholder
t.items.noResults
t.items.addToCart
t.items.viewDetails
t.items.inStock
t.items.outOfStock

// Projects
t.projects.title
t.projects.myProjects
t.projects.createNew
t.projects.uploadBom
t.projects.projectName
t.projects.projectDescription

// Cart
t.cart.title
t.cart.empty
t.cart.checkout
t.cart.subtotal
t.cart.total

// Orders
t.orders.title
t.orders.orderNumber
t.orders.orderDate
t.orders.viewOrder

// Auth
t.auth.login.title
t.auth.login.email
t.auth.login.password
t.auth.register.title
```

## Quick Checklist

- [ ] Added translations to both `ar` and `en` objects
- [ ] Imported `useI18n` hook
- [ ] Replaced all hardcoded text with `t.yourFeature.key`
- [ ] Updated icon margins with `ltr:` and `rtl:` prefixes
- [ ] Updated absolute positioning with directional classes
- [ ] Tested in both Arabic and English
- [ ] Verified RTL layout looks correct
- [ ] Checked that all text is readable and properly aligned

## Example: Complete Page Localization

```typescript
"use client";

import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ArrowRight, Plus } from 'lucide-react';

export function ExamplePage() {
  const { t } = useI18n();
  
  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t.yourFeature.title}</h1>
          <p className="text-muted-foreground">{t.yourFeature.subtitle}</p>
        </div>
        <Button>
          <Plus className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
          {t.yourFeature.button}
        </Button>
      </div>
      
      {/* Content */}
      <Card>
        <CardContent className="p-6">
          <p>{t.yourFeature.description}</p>
          
          <Button variant="link" className="mt-4">
            {t.common.viewAll}
            <ArrowRight className="h-4 w-4 ltr:ml-2 rtl:mr-2" />
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
```
