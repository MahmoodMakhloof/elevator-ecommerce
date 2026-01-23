# 🌍 Frontend Client - Bilingual Support (Arabic/English)

## ✅ Implementation Complete

The frontend-client app now has **full bilingual support** with **Arabic as the default language**.

## 🚀 Quick Start

### For Users
1. Open the app at http://localhost:3004/marketplace
2. Click the language switcher (🌐) in the header
3. Toggle between Arabic (ع) and English (EN)
4. Your preference is saved automatically

### For Developers
```typescript
import { useI18n } from '@/lib/i18n';

function MyComponent() {
  const { t } = useI18n();
  return <h1>{t.home.hero.title}</h1>;
}
```

## 📁 Key Files

| File | Purpose |
|------|---------|
| `lib/i18n/translations.ts` | All translations (AR/EN) |
| `lib/i18n/context.tsx` | I18n provider & hook |
| `components/layout/LanguageSwitcher.tsx` | Language toggle button |
| `LOCALIZATION_GUIDE.md` | Complete documentation |
| `LOCALIZATION_TEMPLATE.md` | Step-by-step guide |
| `I18N_QUICK_REFERENCE.md` | Quick reference card |

## 🎯 What's Localized

✅ **Home Page** (100% complete)
- Hero section with BOM focus
- Statistics (250+ suppliers, 12k+ parts, 24h turnaround)
- How It Works (4 steps)
- Platform Benefits (4 cards)
- Categories section
- Featured items
- Trusted suppliers
- Final CTA

✅ **Header Navigation**
- All menu items
- User dropdown
- Language switcher

✅ **Common Elements**
- Buttons, labels, placeholders
- Error messages
- Loading states

## 🔄 What Needs Localization

Use the same pattern to localize:

**High Priority:**
- `/items` - Product listing
- `/projects` - Projects page
- `/projects/new` - Create project
- `/cart` - Shopping cart
- `/login` & `/register` - Auth pages

**Medium Priority:**
- Product details, Order history, Profile, Traders

**Low Priority:**
- Categories, Favorites, Support, Footer

## 📖 Documentation

1. **[LOCALIZATION_GUIDE.md](./LOCALIZATION_GUIDE.md)** - Complete guide with architecture, usage, and best practices
2. **[LOCALIZATION_TEMPLATE.md](./LOCALIZATION_TEMPLATE.md)** - Step-by-step template for localizing new pages
3. **[I18N_QUICK_REFERENCE.md](./I18N_QUICK_REFERENCE.md)** - Quick reference card for common patterns

## 🛠️ How to Localize a New Page

### 1. Add Translations
```typescript
// In lib/i18n/translations.ts
ar: {
  myPage: {
    title: 'العنوان',
    button: 'زر',
  },
},
en: {
  myPage: {
    title: 'Title',
    button: 'Button',
  },
}
```

### 2. Use in Component
```typescript
import { useI18n } from '@/lib/i18n';

export function MyPage() {
  const { t } = useI18n();
  return <h1>{t.myPage.title}</h1>;
}
```

### 3. Handle RTL
```tsx
// Icons with text
<Icon className="ltr:mr-2 rtl:ml-2" />

// Arrows
<ArrowRight className="ltr:ml-2 rtl:mr-2" />

// Positioning
<div className="absolute ltr:right-4 rtl:left-4" />
```

## 🎨 Fonts

- **Arabic**: Cairo (Google Fonts)
- **English**: Inter (Google Fonts)
- Automatically switches based on language

## 🧪 Testing

```bash
# Start dev server
npm run dev

# Test checklist:
✓ Text changes when switching language
✓ Layout direction changes (RTL/LTR)
✓ Icons are on correct side
✓ Fonts change appropriately
✓ Preference persists on reload
```

## 🔍 Find Untranslated Text

```bash
# Run the helper script
./find-hardcoded-text.sh
```

## 💡 Best Practices

1. ✅ **Always use translations** - Never hardcode text
2. ✅ **Use directional classes** - `ltr:` and `rtl:` prefixes
3. ✅ **Test both languages** - Before committing
4. ✅ **Keep translations in sync** - Update both AR and EN
5. ✅ **Use semantic keys** - Based on meaning, not content

## 🌟 Features

- ✅ Arabic as default language
- ✅ Full RTL support
- ✅ Persistent language preference
- ✅ Type-safe translations
- ✅ Automatic font switching
- ✅ Dynamic direction switching
- ✅ No page reload needed
- ✅ SEO-ready with proper lang attributes

## 📊 Translation Coverage

```
Home Page:        ████████████████████ 100%
Header:           ████████████████████ 100%
Common Elements:  ████████████████████ 100%
Items Page:       ░░░░░░░░░░░░░░░░░░░░   0%
Projects Page:    ░░░░░░░░░░░░░░░░░░░░   0%
Cart Page:        ░░░░░░░░░░░░░░░░░░░░   0%
Auth Pages:       ░░░░░░░░░░░░░░░░░░░░   0%
Profile:          ░░░░░░░░░░░░░░░░░░░░   0%
```

## 🤝 Contributing

When adding new features:
1. Add translations to `lib/i18n/translations.ts`
2. Use `useI18n()` hook in components
3. Apply RTL-aware classes
4. Test in both languages
5. Update this README if needed

## 📞 Support

- See `LOCALIZATION_GUIDE.md` for detailed documentation
- See `LOCALIZATION_TEMPLATE.md` for step-by-step instructions
- See `I18N_QUICK_REFERENCE.md` for quick reference

## 🎉 Success Criteria

✅ Arabic is the default language
✅ Users can switch to English
✅ RTL layout works perfectly
✅ All text on home page is translated
✅ Language preference persists
✅ Fonts are appropriate for each language
✅ No TypeScript errors
✅ Documentation is complete

---

**Status**: ✅ Ready for use
**Default Language**: Arabic (ar)
**Supported Languages**: Arabic, English
**Next Step**: Localize remaining pages using the template
