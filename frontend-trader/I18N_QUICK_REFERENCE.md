# i18n Quick Reference - Frontend Trader

## Quick Start

### 1. Import the Hook
```typescript
import { useI18n } from "@/lib/i18n";
```

### 2. Use in Component
```typescript
export default function MyPage() {
  const { t, locale } = useI18n();
  
  return (
    <div>
      <h1>{t.dashboard.title}</h1>
      <p>{t.common.loading}</p>
    </div>
  );
}
```

## Common Patterns

### Display Text
```typescript
// Simple text
<h1>{t.dashboard.title}</h1>

// With variables
<p>{t.dashboard.welcomeBack.replace('{name}', user.name)}</p>

// Status labels
<Badge>{t.orders.status[order.status.toLowerCase()]}</Badge>
```

### Backend Data with Arabic Fields
```typescript
// Product name
const displayName = locale === 'ar' && item.nameAr ? item.nameAr : item.name;

// Description
const displayDesc = locale === 'ar' && item.descriptionAr 
  ? item.descriptionAr 
  : item.description;

// In JSX
<h2>{locale === 'ar' && item.nameAr ? item.nameAr : item.name}</h2>
```

### Date Formatting
```typescript
// Short date
new Date(date).toLocaleDateString(
  locale === 'ar' ? 'ar-EG' : 'en-US'
)

// Long date with time
new Date(date).toLocaleDateString(
  locale === 'ar' ? 'ar-EG' : 'en-US',
  {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }
)
```

### Currency Formatting
```typescript
// EGP currency
new Intl.NumberFormat(
  locale === 'ar' ? 'ar-EG' : 'en-US',
  { style: 'currency', currency: 'EGP' }
).format(amount)

// Simple number
amount.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')
```

### Toast Messages
```typescript
import { toast } from 'react-hot-toast';

// Success
toast.success(t.listings.listingCreated);

// Error
toast.error(t.common.error);

// With dynamic content
toast.success(t.orders.statusUpdated.replace('{status}', newStatus));
```

## Translation Keys Structure

### Common
```typescript
t.common.loading
t.common.error
t.common.success
t.common.save
t.common.cancel
t.common.delete
t.common.edit
t.common.view
t.common.search
t.common.filter
```

### Navigation
```typescript
t.nav.dashboard
t.nav.listings
t.nav.projects
t.nav.orders
t.nav.balance
t.nav.returns
t.nav.support
t.nav.settings
t.nav.logout
```

### Dashboard
```typescript
t.dashboard.title
t.dashboard.welcome
t.dashboard.totalRevenue
t.dashboard.totalOrders
t.dashboard.recentOrders
```

### Listings
```typescript
t.listings.title
t.listings.addNew
t.listings.createListing
t.listings.editListing
t.listings.supplierPrice
t.listings.stock
t.listings.listingCreated
```

### Projects
```typescript
t.projects.title
t.projects.projectDetails
t.projects.submitOffer
t.projects.customerInfo
t.projects.bomItems
t.projects.specifications
```

### Orders
```typescript
t.orders.title
t.orders.orderDetails
t.orders.orderNumber
t.orders.orderStatus
t.orders.status.pending
t.orders.status.confirmed
t.orders.status.delivered
```

### Returns
```typescript
t.returns.title
t.returns.returnDetails
t.returns.approveReturn
t.returns.rejectReturn
t.returns.status.pending
```

### Support
```typescript
t.support.title
t.support.createTicket
t.support.ticketDetails
t.support.subject
t.support.message
```

### Settings
```typescript
t.settings.title
t.settings.profile
t.settings.company
t.settings.security
t.settings.profileUpdated
```

### Balance
```typescript
t.balance.title
t.balance.currentBalance
t.balance.commissionOwed
t.balance.payouts
```

## Status Mappings

### Order Status
```typescript
const statusLabels = {
  PENDING: t.orders.status.pending,
  CONFIRMED: t.orders.status.confirmed,
  SHIPPED: t.orders.status.shipped,
  DELIVERED: t.orders.status.delivered,
  CANCELLED: t.orders.status.cancelled,
};
```

### Project Status
```typescript
const projectStatus = {
  DRAFT: t.projects.status.draft,
  PENDING_QUOTES: t.projects.status.pendingQuotes,
  QUOTED: t.projects.status.quoted,
  ORDERED: t.projects.status.ordered,
  CANCELLED: t.projects.status.cancelled,
};
```

### Return Status
```typescript
const returnStatus = {
  PENDING: t.returns.status.pending,
  APPROVED: t.returns.status.approved,
  REJECTED: t.returns.status.rejected,
  RECEIVED: t.returns.status.received,
  REFUNDED: t.returns.status.refunded,
};
```

## Form Validation Messages

```typescript
// Required field
{!value && <span className="text-red-500">{t.listings.pleaseSelectItem}</span>}

// Success message
toast.success(t.listings.listingCreated);

// Error message
toast.error(t.listings.failedToCreateListing);
```

## Language Switcher

Already integrated in the layout. To add elsewhere:

```typescript
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";

<LanguageSwitcher />
```

## RTL/LTR Handling

The system automatically handles RTL/LTR. For special cases:

```typescript
// Force LTR for phone numbers
<p dir="ltr">{phone}</p>

// Check current direction
const isRTL = locale === 'ar';

// Conditional classes
<div className={cn("flex", isRTL ? "flex-row-reverse" : "flex-row")}>
```

## Adding New Translations

1. Open `lib/i18n/translations.ts`
2. Add to both `ar` and `en` objects:

```typescript
export const translations = {
  ar: {
    myNewSection: {
      title: 'العنوان',
      description: 'الوصف',
    },
  },
  en: {
    myNewSection: {
      title: 'Title',
      description: 'Description',
    },
  },
};
```

3. Use in component:
```typescript
<h1>{t.myNewSection.title}</h1>
```

## Tips & Best Practices

1. **Always use translations** - Never hardcode text
2. **Test both languages** - Switch language and verify UI
3. **Handle long text** - Arabic text can be longer
4. **Use semantic keys** - `t.orders.orderCreated` not `t.orders.msg1`
5. **Group related translations** - Keep organized by feature
6. **Provide fallbacks** - Handle missing Arabic fields gracefully
7. **Format dates/numbers** - Use locale-aware formatters
8. **Test RTL layout** - Ensure proper alignment and spacing

## Common Issues & Solutions

### Issue: Text not translating
**Solution**: Check if translation key exists in both `ar` and `en`

### Issue: RTL layout broken
**Solution**: Use Flexbox which auto-reverses, avoid absolute positioning

### Issue: Arabic field not showing
**Solution**: Verify field exists in backend response and use proper fallback:
```typescript
{locale === 'ar' && item.nameAr ? item.nameAr : item.name}
```

### Issue: Date showing wrong format
**Solution**: Use locale-aware formatter:
```typescript
new Date(date).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US')
```

## Testing Checklist

- [ ] All text is translated (no hardcoded strings)
- [ ] Language switcher works
- [ ] RTL layout looks correct
- [ ] Arabic fields display when available
- [ ] Dates format correctly
- [ ] Currency displays properly
- [ ] Toast messages are localized
- [ ] Form validation messages are localized
- [ ] Status labels are translated
- [ ] Mobile view works in both languages

## Resources

- **Translations File**: `lib/i18n/translations.ts`
- **i18n Context**: `lib/i18n/context.tsx`
- **Language Switcher**: `components/layout/LanguageSwitcher.tsx`
- **Example Pages**: `app/dashboard/**/page.tsx`
