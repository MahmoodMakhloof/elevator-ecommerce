# Frontend Trader - Quick Start Guide

## 🚀 Getting Started

### Installation
```bash
cd frontend-trader
npm install
```

### Development
```bash
npm run dev
# Opens on http://localhost:3002
```

### Build
```bash
npm run build
npm run start
```

## 🌍 Localization

### Using Translations in Your Component

```typescript
"use client";

import { useI18n } from '@/lib/i18n';

export function MyComponent() {
  const { t, locale, setLocale, dir } = useI18n();
  
  return (
    <div dir={dir}>
      <h1>{t.dashboard.title}</h1>
      <p>{t.common.loading}</p>
    </div>
  );
}
```

### Available Translation Sections

```typescript
t.common.*          // Common actions (save, cancel, delete, etc.)
t.nav.*             // Navigation menu items
t.dashboard.*       // Dashboard page
t.auth.login.*      // Login page
t.auth.register.*   // Register page
t.listings.*        // Product listings
t.projects.*        // Projects and offers
t.orders.*          // Order management
t.analytics.*       // Analytics page
t.balance.*         // Balance and payouts
t.settings.*        // Settings page
t.support.*         // Support tickets
t.returns.*         // Returns management
```

### Language Switcher

Already included in the layout. To add elsewhere:

```typescript
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';

<LanguageSwitcher />
```

## 📝 Adding New Translations

### 1. Edit Translation File

`lib/i18n/translations.ts`:

```typescript
export const translations = {
  ar: {
    myFeature: {
      title: 'عنوان الميزة',
      description: 'وصف الميزة',
    },
  },
  en: {
    myFeature: {
      title: 'Feature Title',
      description: 'Feature description',
    },
  },
};
```

### 2. Use in Component

```typescript
const { t } = useI18n();

<h1>{t.myFeature.title}</h1>
<p>{t.myFeature.description}</p>
```

## 🎨 UI Components

### Button with Translation

```typescript
<Button>{t.common.save}</Button>
<Button variant="outline">{t.common.cancel}</Button>
<Button variant="destructive">{t.common.delete}</Button>
```

### Form with Translation

```typescript
<Label>{t.listings.itemName}</Label>
<Input placeholder={t.listings.itemNamePlaceholder} />
```

### Toast Notifications

```typescript
import { toast } from 'react-hot-toast';

toast.success(t.listings.listingCreated);
toast.error(t.common.error);
```

## 🔍 Finding Hardcoded Text

```bash
chmod +x find-hardcoded-text.sh
./find-hardcoded-text.sh
```

This will show you any hardcoded strings that need translation.

## 📱 Testing

### Test Both Languages

1. Start dev server: `npm run dev`
2. Open http://localhost:3002
3. Login as trader
4. Click language switcher (العربية / EN)
5. Verify all text updates
6. Check RTL layout in Arabic
7. Check LTR layout in English

### Test Mobile

1. Open Chrome DevTools
2. Toggle device toolbar (Cmd+Shift+M)
3. Test on iPhone/Android sizes
4. Verify mobile menu works
5. Test language switcher on mobile

## 🐛 Troubleshooting

### "useI18n must be used within an I18nProvider"

**Solution**: Component needs "use client" directive and must be inside I18nProvider (already in root layout).

### Language doesn't persist

**Solution**: Check browser localStorage for `trader-preferred-locale` key.

### RTL layout broken

**Solution**: Ensure `dir` attribute is set on parent element. The root layout handles this automatically.

### Hydration mismatch

**Solution**: I18nProvider has built-in protection. Ensure you're using "use client" directive.

## 📚 Documentation

- **Full Docs**: `FRONTEND_TRADER_LOCALIZATION_COMPLETE.md`
- **Developer Guide**: `LOCALIZATION_GUIDE.md`
- **Summary**: `FRONTEND_TRADER_UPDATE_SUMMARY.md`

## 🎯 Common Patterns

### Dynamic Values

```typescript
// In translations
welcomeBack: 'Welcome back, {name}!'

// In component
const message = t.dashboard.welcomeBack.replace('{name}', user.name);
```

### Conditional Text

```typescript
<Badge>
  {status === 'PENDING' ? t.orders.status.pending : t.orders.status.delivered}
</Badge>
```

### Lists

```typescript
const statusOptions = [
  { value: 'PENDING', label: t.orders.status.pending },
  { value: 'DELIVERED', label: t.orders.status.delivered },
];
```

## ✅ Checklist for New Pages

- [ ] Import `useI18n` hook
- [ ] Add "use client" directive if needed
- [ ] Replace all hardcoded strings with `t.*`
- [ ] Test in both Arabic and English
- [ ] Test RTL layout
- [ ] Test mobile layout
- [ ] Verify forms work
- [ ] Check toast notifications

## 🚀 Next Steps

1. **Localize remaining pages** (see FRONTEND_TRADER_UPDATE_SUMMARY.md)
2. **Test thoroughly** in both languages
3. **Add form validation** translations
4. **Polish UI/UX** based on feedback

## 💡 Tips

- Always add translations for both languages at once
- Use semantic keys (e.g., `t.auth.login.title`)
- Test RTL layout frequently
- Keep translations consistent
- Use the find-hardcoded-text.sh script regularly

---

**Need Help?** Check the full documentation in `FRONTEND_TRADER_LOCALIZATION_COMPLETE.md`
