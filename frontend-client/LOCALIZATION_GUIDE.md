# Frontend Client Localization Guide

## Overview

The frontend-client app now supports full bilingual functionality with **Arabic as the default language** and English as a secondary option. Users can switch between languages using the language switcher in the header.

## Features

- ✅ Arabic (default) and English support
- ✅ RTL (Right-to-Left) layout for Arabic
- ✅ LTR (Left-to-Right) layout for English
- ✅ Cairo font for Arabic text
- ✅ Inter font for English text
- ✅ Persistent language preference (localStorage)
- ✅ Dynamic direction switching
- ✅ Language switcher in header

## Architecture

### Translation System

**Location**: `frontend-client/lib/i18n/`

```
lib/i18n/
├── translations.ts    # Translation dictionaries (ar/en)
├── context.tsx        # I18n context provider
└── index.ts          # Public exports
```

### Key Components

1. **I18nProvider** (`lib/i18n/context.tsx`)
   - Manages current locale state
   - Persists preference to localStorage
   - Updates document direction and lang attribute
   - Provides `useI18n()` hook

2. **Translation Files** (`lib/i18n/translations.ts`)
   - Structured translation objects for Arabic and English
   - Type-safe with TypeScript
   - Organized by feature/section

3. **Language Switcher** (`components/layout/LanguageSwitcher.tsx`)
   - Toggle button in header
   - Shows current language
   - Switches between AR/EN

## Usage

### In Components

```tsx
import { useI18n } from '@/lib/i18n';

export function MyComponent() {
  const { t, locale, setLocale, dir } = useI18n();
  
  return (
    <div>
      <h1>{t.home.hero.title}</h1>
      <p>{t.home.hero.description}</p>
    </div>
  );
}
```

### RTL-Aware Styling

Use Tailwind's `ltr:` and `rtl:` prefixes for directional styles:

```tsx
<div className="ltr:ml-2 rtl:mr-2">
  <Icon className="h-5 w-5" />
  <span>{text}</span>
</div>
```

### Adding New Translations

1. Open `lib/i18n/translations.ts`
2. Add to both `ar` and `en` objects:

```typescript
export const translations = {
  ar: {
    myFeature: {
      title: 'العنوان',
      description: 'الوصف',
    },
  },
  en: {
    myFeature: {
      title: 'Title',
      description: 'Description',
    },
  },
};
```

3. Use in components:

```tsx
const { t } = useI18n();
return <h1>{t.myFeature.title}</h1>;
```

## Translation Coverage

### ✅ Fully Localized

- Home page (hero, stats, how it works, benefits, CTA)
- Header navigation
- Common UI elements
- Footer (structure ready)

### 🔄 Needs Localization

The following pages/components need to be updated to use translations:

- `/items` - Product listing page
- `/items/[id]` - Product detail page
- `/projects` - Projects listing
- `/projects/new` - Create project page
- `/projects/[id]` - Project detail page
- `/cart` - Shopping cart
- `/checkout` - Checkout flow
- `/orders` - Order history
- `/orders/[id]` - Order detail
- `/login` - Login page
- `/register` - Registration page
- `/profile` - User profile
- `/traders` - Traders listing
- `/traders/[id]` - Trader detail
- `/categories` - Categories page
- `/favorites` - Favorites page
- `/support` - Support page
- Footer component

## Fonts

- **Arabic**: Cairo (Google Fonts)
- **English**: Inter (Google Fonts)
- Both fonts are loaded in `app/layout.tsx`
- Font switching is automatic based on locale

## CSS & RTL Support

Global styles in `app/globals.css` include:

```css
[dir="rtl"] {
  direction: rtl;
  text-align: right;
}

[dir="ltr"] {
  direction: ltr;
  text-align: left;
}
```

## Best Practices

1. **Always use translations**: Never hardcode text in components
2. **Use directional classes**: Use `ltr:` and `rtl:` prefixes for margins, padding, etc.
3. **Test both directions**: Always test UI in both Arabic and English
4. **Keep translations in sync**: When adding English text, add Arabic translation
5. **Use semantic keys**: Name translation keys based on meaning, not content

## Testing

1. Start the dev server: `npm run dev`
2. Open http://localhost:3004/marketplace
3. Click the language switcher in the header
4. Verify:
   - Text changes to selected language
   - Layout direction changes (RTL/LTR)
   - Font changes appropriately
   - All UI elements are properly aligned

## Future Enhancements

- [ ] Add more languages (French, German, etc.)
- [ ] Implement date/time localization
- [ ] Add number formatting (currency, decimals)
- [ ] Implement pluralization rules
- [ ] Add translation management tool
- [ ] Server-side language detection
- [ ] SEO optimization for multiple languages
