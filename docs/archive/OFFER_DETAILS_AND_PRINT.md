# Offer Details & Print Feature

## New Features Added

### 1. Expandable Offer Details
Each offer now has a "Details" button that expands to show:
- Summary statistics (Total, Delivery, Items count, Coverage)
- Complete items breakdown table
- Item descriptions and categories
- Supplier information

### 2. Print Functionality
Each offer has a "Print" button that:
- Opens a print-friendly view in a new window
- Formats the offer professionally
- Includes all item details
- Auto-triggers print dialog
- Closes after printing

## UI Components

### Collapsed View (Default)
```
┌─────────────────────────────────────────────────────┐
│ Rank #1                                             │
│ Supplier A                                          │
│ Coverage: 100% • Availability: 100                  │
│                                                     │
│ Total: 45,000 EGP                                   │
│ Delivery: 7 days                                    │
│                                                     │
│ [Details ▼]  [Print 🖨]                            │
└─────────────────────────────────────────────────────┘
```

### Expanded View
```
┌─────────────────────────────────────────────────────┐
│ Rank #1                                             │
│ Supplier A                                          │
│ Coverage: 100% • Availability: 100                  │
│                                                     │
│ Total: 45,000 EGP                                   │
│ Delivery: 7 days                                    │
│                                                     │
│ [Details ▲]  [Print 🖨]                            │
├─────────────────────────────────────────────────────┤
│ Summary Stats:                                      │
│ ┌──────────┬──────────┬──────────┬──────────┐     │
│ │ 💰 Total │ 📅 Days  │ 📦 Items │ ✓ Cover  │     │
│ │ 45,000   │ 7        │ 4        │ 100%     │     │
│ │ EGP      │ days     │ products │ complete │     │
│ └──────────┴──────────┴──────────┴──────────┘     │
│                                                     │
│ Items Breakdown:                                    │
│ ┌────────────────────────────────────────────────┐ │
│ │ Item          │ Cat  │ Qty │ Price │ Total   │ │
│ ├────────────────────────────────────────────────┤ │
│ │ KONE Door     │ Door │ 6   │ 850   │ 5,100   │ │
│ │ Schindler M.  │ Mach │ 1   │ 12,500│ 12,500  │ │
│ │ Otis Cable    │ Cable│ 120 │ 45    │ 5,400   │ │
│ │ Siemens Panel │ Ctrl │ 2   │ 3,200 │ 6,400   │ │
│ ├────────────────────────────────────────────────┤ │
│ │                      Total: │ 45,000 EGP      │ │
│ └────────────────────────────────────────────────┘ │
│                                                     │
│ Supplier Information:                               │
│ Company: Supplier A                                 │
│ Contact: John Doe                                   │
└─────────────────────────────────────────────────────┘
```

### Print View
```
┌─────────────────────────────────────────────────────┐
│                                                     │
│ SUPPLIER A                                          │
│ Offer Rank #1                                       │
│ ─────────────────────────────────────────────────  │
│                                                     │
│ Total Price: 45,000.00 EGP                         │
│ Delivery Estimate: 7 days                          │
│ Coverage: 100%                                      │
│ Availability Score: 100                             │
│                                                     │
│ Items Breakdown                                     │
│ ═══════════════════════════════════════════════    │
│ Item              Quantity    Unit Price    Total  │
│ ───────────────────────────────────────────────    │
│ KONE Auto Door    6 PCS       850.00       5,100   │
│ Schindler Mach    1 SET       12,500.00    12,500  │
│ Otis Cable        120 M       45.00        5,400   │
│ Siemens Panel     2 SET       3,200.00     6,400   │
│ ───────────────────────────────────────────────    │
│                              Total: 45,000.00 EGP  │
│                                                     │
│ Generated on 01/19/2026 at 10:30 AM                │
│ This is an automated offer.                        │
└─────────────────────────────────────────────────────┘
```

## Features

### Expandable Details
- **Toggle Button**: Click "Details" to expand/collapse
- **Smooth Transition**: Animated expand/collapse
- **One at a Time**: Expanding one collapses others
- **Persistent State**: Stays expanded until clicked again

### Summary Statistics
Four key metrics displayed as cards:
1. **Total Price**: With currency
2. **Delivery Time**: In days
3. **Items Count**: Number of products
4. **Coverage**: Percentage complete

### Items Table
Detailed breakdown showing:
- Item name and description
- Category
- Quantity with unit (PCS, SET, M, KG)
- Unit price
- Total price per item
- Grand total at bottom

### Supplier Information
Shows:
- Company name
- Contact person (if available)
- Additional details can be added

### Print Functionality
- **Professional Layout**: Clean, print-optimized design
- **Complete Information**: All offer details included
- **Branded Header**: Company name and rank
- **Formatted Tables**: Easy-to-read item breakdown
- **Footer**: Generation timestamp and disclaimer
- **Auto-Print**: Opens print dialog automatically
- **Auto-Close**: Closes print window after printing

## Technical Implementation

### State Management
```typescript
const [expandedOfferId, setExpandedOfferId] = useState<string | null>(null);

const toggleExpand = (offerId: string) => {
  setExpandedOfferId(expandedOfferId === offerId ? null : offerId);
};
```

### Print Function
```typescript
const handlePrint = (offer: SupplierOffer) => {
  const printWindow = window.open('', '_blank');
  printWindow.document.write(printContent);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
    printWindow.close();
  }, 250);
};
```

### Responsive Design
- **Mobile**: Stacked layout, full-width buttons
- **Tablet**: 2-column grid for stats
- **Desktop**: 4-column grid, side-by-side buttons

## User Interactions

### View Details
1. Click "Details" button
2. Offer expands to show full information
3. Click "Details" again to collapse
4. Expanding another offer auto-collapses the current one

### Print Offer
1. Click "Print" button (works from collapsed or expanded view)
2. New window opens with formatted offer
3. Print dialog appears automatically
4. After printing, window closes
5. Original page remains unchanged

## Print Styles

### Page Layout
- **Margins**: 40px all around
- **Font**: Arial, professional and readable
- **Colors**: Blue theme for headers
- **Borders**: Clean lines and separators

### Header Section
- Large company name
- Rank badge
- Blue bottom border

### Info Boxes
- Grid layout (2 columns)
- Light gray background
- Blue left border accent
- Large, bold values

### Items Table
- Blue header background
- Alternating row colors
- Clear borders
- Bold total row

### Footer
- Timestamp
- Disclaimer text
- Centered, small text

## Benefits

### For Users
1. **Quick Overview**: See summary at a glance
2. **Detailed Review**: Expand to see all items
3. **Easy Comparison**: Compare multiple offers
4. **Professional Printing**: Share with stakeholders
5. **Documentation**: Keep printed records

### For Business
1. **Transparency**: All details visible
2. **Professionalism**: Clean, branded output
3. **Efficiency**: Quick print without formatting
4. **Compliance**: Complete documentation
5. **Communication**: Easy to share with team

## Future Enhancements

- [ ] Export to PDF
- [ ] Email offer directly
- [ ] Save as favorite
- [ ] Compare multiple offers side-by-side
- [ ] Add notes to offers
- [ ] Accept/reject offers
- [ ] Request modifications
- [ ] Track offer history

## Accessibility

- **Keyboard Navigation**: Tab through buttons
- **Screen Readers**: Proper ARIA labels
- **High Contrast**: Clear text and borders
- **Print Friendly**: Optimized for printing
- **Responsive**: Works on all devices

## Browser Compatibility

- ✅ Chrome/Edge: Full support
- ✅ Firefox: Full support
- ✅ Safari: Full support
- ✅ Mobile Browsers: Full support
- ⚠️ Print: Requires popup permission

## Usage Example

```typescript
<OfferList
  offers={supplierOffers}
  onGenerateOffers={handleGenerateOffers}
  generating={isGenerating}
  canGenerate={bomConfirmed}
/>
```

## Summary

Added comprehensive offer details view with:
- ✅ Expandable details section
- ✅ Summary statistics cards
- ✅ Complete items breakdown table
- ✅ Supplier information
- ✅ Professional print functionality
- ✅ Responsive design
- ✅ Clean, modern UI

Users can now view all offer details and print professional-looking offer documents with a single click!

---

**Date**: January 19, 2026  
**Feature**: Offer details and print  
**Status**: Complete
