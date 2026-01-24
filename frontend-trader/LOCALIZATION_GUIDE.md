# Frontend Trader - Localization Guide

## Quick Start

### Using Translations in Components

```typescript
"use client";

import { useI18n } from '@/lib/i18n';

export function MyComponent() {
  const { t, locale, setLocale, dir } = useI18n();
  
  return (
    <div>
      <h1>{t.dashboard.title}</h1>
      <p>{t.common.loading}</p>
      <button onClick={() => setLocale('ar')}>العربية</button>
      <button onClick={() => setLocale('en')}>English</button>
    </div>
  );
}
```

### Available Translation Sections

- `t.common.*` - Common actions and labels
- `t.nav.*` - Navigation menu items
- `t.dashboard.*` - Dashboard page
- `t.auth.login.*` - Login page
- `t.auth.register.*` - Register page
- `t.listings.*` - Product listings
- `t.projects.*` - Projects and offers
- `t.orders.*` - Order management
- `t.analytics.*` - Analytics page
- `t.balance.*` - Balance and payouts
- `t.settings.*` - Settings page
- `t.support.*` - Support tickets
- `t.returns.*` - Returns management

### Language Switcher

Already implemented in the layout. To add it to other pages:

```typescript
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';

<LanguageSwitcher />
```

### RTL Support

The direction is automatically handled. Access it via:

```typescript
const { dir } = useI18n(); // 'rtl' or 'ltr'
```

## Adding New Translations

### 1. Add to Translation File

Edit `lib/i18n/translations.ts`:

```typescript
export const translations = {
  ar: {
    mySection: {
      myKey: 'النص بالعربية',
    },
  },
  en: {
    mySection: {
      myKey: 'Text in English',
    },
  },
};
```

### 2. Update TypeScript Types

The types are automatically inferred, but for new sections, update the interface:

```typescript
interface TranslationStructure {
  common: Record<string, string>;
  nav: Record<string, string>;
  mySection: Record<string, any>; // Add your section
  // ... other sections
}
```

### 3. Use in Component

```typescript
const { t } = useI18n();
<p>{t.mySection.myKey}</p>
```

## Best Practices

### ✅ DO

- Use translation keys for ALL user-facing text
- Keep translations consistent across pages
- Test both Arabic (RTL) and English (LTR) layouts
- Use semantic translation keys (e.g., `t.auth.login.title`)
- Add translations for both languages at the same time

### ❌ DON'T

- Hardcode user-facing text in components
- Mix languages in the same translation key
- Forget to test RTL layout
- Use technical terms as translation keys
- Leave untranslated strings

## Common Patterns

### Button Labels

```typescript
<Button>{t.common.save}</Button>
<Button>{t.common.cancel}</Button>
<Button>{t.common.delete}</Button>
```

### Form Fields

```typescript
<Label>{t.listings.itemName}</Label>
<Input placeholder={t.listings.itemNamePlaceholder} />
```

### Status Badges

```typescript
<Badge>{t.orders.status.pending}</Badge>
<Badge>{t.orders.status.delivered}</Badge>
```

### Toast Messages

```typescript
toast.success(t.listings.listingCreated);
toast.error(t.common.error);
```

### Dynamic Values

For values that need interpolation, use template literals:

```typescript
// In translations.ts
welcomeBack: 'Welcome back, {name}!',

// In component
const message = t.dashboard.welcomeBack.replace('{name}', user.name);
```

## Testing Checklist

- [ ] All text is translated (no hardcoded strings)
- [ ] Arabic (RTL) layout looks correct
- [ ] English (LTR) layout looks correct
- [ ] Language switcher works
- [ ] Translations persist after page reload
- [ ] Mobile layout works in both languages
- [ ] Forms work in both languages
- [ ] Toast notifications are translated

## Troubleshooting

### Issue: "useI18n must be used within an I18nProvider"

**Solution:** Ensure your component is wrapped with I18nProvider (already done in root layout).

### Issue: Hydration mismatch

**Solution:** The I18nProvider has built-in hydration protection. Make sure you're using "use client" directive.

### Issue: Language doesn't persist

**Solution:** Check browser localStorage. The key is `trader-preferred-locale`.

### Issue: RTL layout broken

**Solution:** Ensure Tailwind CSS is properly configured for RTL. The direction is set on `<html>` element.

## File Structure

```
frontend-trader/
├── lib/
│   └── i18n/
│       ├── translations.ts    # All translations
│       ├── context.tsx        # I18n provider
│       └── index.ts           # Exports
├── components/
│   └── layout/
│       └── LanguageSwitcher.tsx
└── app/
    └── layout.tsx             # Root with I18nProvider
```

## Support

For questions or issues with localization:
1. Check this guide
2. Review `lib/i18n/translations.ts` for available keys
3. Look at existing localized components for examples
4. Refer to `FRONTEND_TRADER_LOCALIZATION_COMPLETE.md` for full documentation
