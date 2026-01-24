# Frontend Trader - Quick Reference Card

## 🚀 Quick Commands

```bash
# Development
cd frontend-trader
npm run dev              # Start dev server (port 3002)

# Find hardcoded text
./find-hardcoded-text.sh

# Build
npm run build
npm run start
```

## 💻 Using Translations

### Import
```typescript
import { useI18n } from '@/lib/i18n';
```

### Use in Component
```typescript
const { t, locale, setLocale, dir } = useI18n();
```

### Common Patterns
```typescript
// Text
<h1>{t.dashboard.title}</h1>

// Button
<Button>{t.common.save}</Button>

// Input
<Input placeholder={t.form.placeholder} />

// Toast
toast.success(t.messages.success);

// Dynamic value
const msg = t.welcome.replace('{name}', user.name);
```

## 📚 Translation Sections

```typescript
t.common.*          // save, cancel, delete, edit, view
t.nav.*             // dashboard, analytics, listings, etc.
t.dashboard.*       // Dashboard page
t.auth.login.*      // Login page
t.auth.register.*   // Register page
t.listings.*        // Listings management
t.projects.*        // Projects & offers
t.orders.*          // Order management
t.analytics.*       // Analytics page
t.balance.*         // Balance & payouts
t.settings.*        // Settings page
t.support.*         // Support tickets
t.returns.*         // Returns management
```

## 🎨 Language Switching

### Component
```typescript
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';

<LanguageSwitcher />
```

### Programmatic
```typescript
setLocale('ar');  // Switch to Arabic
setLocale('en');  // Switch to English
```

## ✅ Page Localization Checklist

- [ ] Add "use client" if needed
- [ ] Import `useI18n` hook
- [ ] Replace all hardcoded strings
- [ ] Test in Arabic (RTL)
- [ ] Test in English (LTR)
- [ ] Test on mobile
- [ ] Verify forms work
- [ ] Check toast messages

## 📁 Key Files

```
lib/i18n/
├── translations.ts    # All translations
├── context.tsx        # Provider
└── index.ts           # Exports

components/layout/
└── LanguageSwitcher.tsx

app/
├── layout.tsx         # Root with I18nProvider
└── dashboard/
    └── layout.tsx     # Localized navigation
```

## 🔍 Finding Hardcoded Text

```bash
chmod +x find-hardcoded-text.sh
./find-hardcoded-text.sh
```

## 📖 Documentation

- **Quick Start**: `QUICK_START.md`
- **Dev Guide**: `LOCALIZATION_GUIDE.md`
- **Full Docs**: `../FRONTEND_TRADER_LOCALIZATION_COMPLETE.md`
- **Checklist**: `../TRADER_LOCALIZATION_CHECKLIST.md`

## 🐛 Common Issues

### "useI18n must be used within an I18nProvider"
Add "use client" directive

### Language doesn't persist
Check localStorage: `trader-preferred-locale`

### RTL layout broken
Ensure `dir` attribute is set (automatic in root layout)

## 💡 Tips

- Always add both AR and EN translations
- Use semantic keys (e.g., `t.auth.login.title`)
- Test RTL layout frequently
- Keep translations consistent
- Use find-hardcoded-text.sh regularly

---

**Need Help?** See `LOCALIZATION_GUIDE.md` for detailed guide
