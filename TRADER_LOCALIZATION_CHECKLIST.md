# Frontend Trader - Localization Checklist

## ✅ Phase 1: Infrastructure (COMPLETE)

### Core System
- [x] Create i18n translations file (500+ keys)
- [x] Create i18n context provider
- [x] Create i18n index exports
- [x] Add language switcher component
- [x] Update root layout with I18nProvider
- [x] Add RTL/LTR support
- [x] Add LocalStorage persistence

### UI/UX Improvements
- [x] Redesign dashboard layout
- [x] Add gradient backgrounds
- [x] Improve sidebar design
- [x] Add responsive mobile menu
- [x] Update navigation with icons
- [x] Add user profile section
- [x] Improve visual hierarchy

### Documentation
- [x] Create full technical documentation
- [x] Create developer guide
- [x] Create quick start guide
- [x] Create update summary
- [x] Create helper script (find-hardcoded-text.sh)

### Code Cleanup
- [x] Remove backup files
- [x] Remove duplicate files
- [x] Organize file structure

## ⏳ Phase 2: Page Localization (IN PROGRESS - 33%)

### Auth Pages
- [x] Login page (`app/(auth)/login/page.tsx`)
- [x] Register page (`app/(auth)/register/page.tsx`)
- [ ] Auth layout (`app/(auth)/layout.tsx`)

### Dashboard
- [x] Dashboard home (`app/dashboard/page.tsx`)
  - [x] Welcome message
  - [x] Stat cards (all 4)
  - [x] Chart labels (Revenue Trend, Orders by Status, Top Products)
  - [x] Quick actions
  - [x] Recent orders table
  - [x] Top customers section
  - [x] Reviews & ratings section
  - [x] Low stock alert
  - [x] Period selector

### Listings
- [ ] Listings list (`app/dashboard/listings/page.tsx`)
- [ ] Create listing (`app/dashboard/listings/new/page.tsx`)
- [ ] Edit listing (`app/dashboard/listings/[id]/page.tsx`)
- [ ] Listing components

### Projects
- [ ] Projects list (`app/dashboard/projects/page.tsx`)
- [ ] Project details (`app/dashboard/projects/[id]/page.tsx`)
- [ ] Offer form
- [ ] Project components

### Orders
- [ ] Sub-orders list (`app/dashboard/sub-orders/page.tsx`)
- [ ] Sub-order details (`app/dashboard/sub-orders/[id]/page.tsx`)
- [ ] Supplier orders (`app/dashboard/supplier-orders/accepted/page.tsx`)
- [ ] Order history (`app/dashboard/supplier-orders/history/page.tsx`)
- [ ] Project orders (`app/dashboard/project-orders/[id]/page.tsx`)

### Pending Assignments
- [ ] Pending assignments list (`app/dashboard/pending-assignments/page.tsx`)

### Balance & Payouts
- [ ] Balance page (`app/dashboard/balance/page.tsx`)
- [ ] Payouts page (`app/dashboard/payouts/page.tsx`)

### Analytics
- [ ] Analytics page (`app/dashboard/analytics/page.tsx`)
- [ ] Chart labels
- [ ] Metric cards
- [ ] Export options

### Settings
- [ ] Settings page (`app/dashboard/settings/page.tsx`)
- [ ] Profile section
- [ ] Company section
- [ ] Bank details section
- [ ] Notifications section
- [ ] Security section

### Support
- [ ] Support tickets list (`app/dashboard/support/page.tsx`)
- [ ] Create ticket (`app/dashboard/support/new/page.tsx`)
- [ ] Ticket details (`app/dashboard/support/[id]/page.tsx`)

### Returns
- [ ] Returns list (`app/dashboard/returns/page.tsx`)
- [ ] Return details (`app/dashboard/returns/[id]/page.tsx`)

## 📋 Phase 3: Components & Forms (PENDING)

### UI Components
- [ ] Button loading states
- [ ] Empty state messages
- [ ] Error messages
- [ ] Success messages
- [ ] Confirmation dialogs
- [ ] Tooltips

### Form Components
- [ ] Form labels
- [ ] Input placeholders
- [ ] Validation messages
- [ ] Helper text
- [ ] Error states

### Data Display
- [ ] Table headers
- [ ] Table empty states
- [ ] Pagination labels
- [ ] Sort options
- [ ] Filter labels

### Notifications
- [ ] Toast messages
- [ ] Alert messages
- [ ] Notification badges

## 🧪 Phase 4: Testing (PENDING)

### Functionality Testing
- [ ] Language switching works
- [ ] RTL layout displays correctly
- [ ] LTR layout displays correctly
- [ ] Translations persist after reload
- [ ] All navigation items translated
- [ ] All buttons translated
- [ ] All forms translated

### Visual Testing
- [ ] Arabic text displays properly
- [ ] English text displays properly
- [ ] No text overflow in Arabic
- [ ] No text overflow in English
- [ ] Icons align correctly in RTL
- [ ] Icons align correctly in LTR

### Responsive Testing
- [ ] Desktop (1920x1080)
- [ ] Laptop (1366x768)
- [ ] Tablet (768x1024)
- [ ] Mobile (375x667)
- [ ] Mobile menu works
- [ ] Language switcher works on mobile

### Browser Testing
- [ ] Chrome (latest)
- [ ] Firefox (latest)
- [ ] Safari (latest)
- [ ] Edge (latest)
- [ ] Mobile Safari
- [ ] Mobile Chrome

### User Flow Testing
- [ ] Login flow (both languages)
- [ ] Register flow (both languages)
- [ ] Create listing (both languages)
- [ ] Submit offer (both languages)
- [ ] Manage orders (both languages)
- [ ] View analytics (both languages)
- [ ] Update settings (both languages)

## 🎨 Phase 5: Polish (PENDING)

### Formatting
- [ ] Date formatting (locale-aware)
- [ ] Time formatting (locale-aware)
- [ ] Number formatting (Arabic numerals)
- [ ] Currency formatting (EGP)
- [ ] Relative time (e.g., "2 hours ago")

### Advanced i18n
- [ ] Pluralization support
- [ ] Context-aware translations
- [ ] Gender-specific translations (if needed)
- [ ] Fallback translations
- [ ] Missing translation warnings

### Accessibility
- [ ] Lang attribute on HTML
- [ ] Dir attribute on HTML
- [ ] ARIA labels translated
- [ ] Screen reader support
- [ ] Keyboard navigation

### Performance
- [ ] Lazy load translations
- [ ] Optimize bundle size
- [ ] Minimize re-renders
- [ ] Cache translations

## 📊 Progress Tracking

### Overall Completion
- **Phase 1**: ✅ 100% Complete
- **Phase 2**: ⏳ 33% Complete (5/15 pages - Login, Register, Dashboard Home + Payouts fix)
- **Phase 3**: ⏳ 0% Complete
- **Phase 4**: ⏳ 0% Complete
- **Phase 5**: ⏳ 0% Complete

### Translation Coverage
- **Infrastructure**: ✅ 100%
- **Navigation**: ✅ 100%
- **Common Actions**: ✅ 100%
- **Page Content**: ⏳ 33%
- **Components**: ⏳ 0%
- **Forms**: ⏳ 0%

### File Statistics
- **Total Pages**: ~18
- **Localized Pages**: 5 (Login, Register, Dashboard Home, Payouts fixed)
- **Remaining Pages**: 13
- **Translation Keys**: 500+
- **Languages**: 2 (AR, EN)

## 🎯 Priority Order

### High Priority (Do First)
1. ✅ Login page
2. ⏳ Register page
3. ⏳ Dashboard home
4. ⏳ Listings pages
5. ⏳ Projects pages

### Medium Priority (Do Second)
6. ⏳ Orders pages
7. ⏳ Balance page
8. ⏳ Analytics page
9. ⏳ Settings page

### Low Priority (Do Last)
10. ⏳ Support pages
11. ⏳ Returns pages
12. ⏳ Component polish
13. ⏳ Advanced features

## 📝 Notes

### Translation Guidelines
- Always add both Arabic and English at the same time
- Use semantic keys (e.g., `t.auth.login.title`)
- Keep translations consistent across pages
- Test RTL layout after each page
- Use the find-hardcoded-text.sh script regularly

### Common Patterns
```typescript
// Button
<Button>{t.common.save}</Button>

// Form field
<Label>{t.listings.itemName}</Label>
<Input placeholder={t.listings.itemNamePlaceholder} />

// Toast
toast.success(t.listings.listingCreated);

// Dynamic value
const msg = t.dashboard.welcomeBack.replace('{name}', user.name);
```

### Testing Checklist Per Page
- [ ] Import useI18n hook
- [ ] Replace all hardcoded strings
- [ ] Test in Arabic (RTL)
- [ ] Test in English (LTR)
- [ ] Test on mobile
- [ ] Verify forms work
- [ ] Check toast messages

## 🚀 Quick Commands

### Development
```bash
cd frontend-trader
npm run dev
```

### Find Hardcoded Text
```bash
./frontend-trader/find-hardcoded-text.sh
```

### Build & Test
```bash
npm run build
npm run start
```

## 📚 Resources

- **Full Docs**: `FRONTEND_TRADER_LOCALIZATION_COMPLETE.md`
- **Dev Guide**: `frontend-trader/LOCALIZATION_GUIDE.md`
- **Quick Start**: `frontend-trader/QUICK_START.md`
- **Summary**: `FRONTEND_TRADER_UPDATE_SUMMARY.md`
- **Complete**: `TRADER_FRONTEND_COMPLETE.md`

## ✅ Definition of Done

A page is considered "done" when:
- [ ] All user-facing text uses translations
- [ ] No hardcoded strings remain
- [ ] Tested in both Arabic and English
- [ ] RTL layout works correctly
- [ ] LTR layout works correctly
- [ ] Mobile layout works
- [ ] Forms function properly
- [ ] Toast notifications are translated
- [ ] Error messages are translated
- [ ] Loading states are translated

---

**Last Updated**: January 24, 2026
**Current Phase**: Phase 2 - Page Localization
**Next Milestone**: Complete Auth Pages (Register)
