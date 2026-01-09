# Commission System Documentation

## Overview

The Commission System is a comprehensive solution for tracking commission obligations in a B2B marketplace where:
- **Vendors (Traders) receive payments directly from clients**
- **The platform never handles actual money transfers**
- **The platform tracks commission obligations and generates monthly invoices**
- **Commissions are calculated only after SubOrder delivery**

---

## Core Concepts

### 1. Commission Accrual
- **Trigger**: When a SubOrder status changes to `DELIVERED`
- **Calculation**: `commissionAmount = subOrder.total × (commissionRate / 100)`
- **Rate Priority**:
  1. Trader's `customCommissionRate` (for VIP/special deals)
  2. Trader's `defaultCommissionRate`
  3. Platform default: 2.5%

### 2. Commission Status Flow
```
ACCRUED → INVOICED → PAID
                  ↓
               WAIVED (exceptional cases)
```

### 3. Trader Ledger
Monthly accounting view showing:
- **Opening Balance**: Carried forward from previous period
- **Commission Accrued**: New commissions in this period
- **Commission Paid**: Payments made in this period
- **Closing Balance**: `opening + accrued - paid`

---

## Data Models

### CommissionRecord
Tracks individual commission obligations for delivered SubOrders.

```typescript
{
  id: string
  subOrderId: string (unique)
  traderId: string
  orderId: string
  commissionRate: number // e.g., 2.5
  baseAmount: number // SubOrder total
  commissionAmount: number // Calculated
  status: 'ACCRUED' | 'INVOICED' | 'PAID' | 'WAIVED'
  accruedAt: DateTime
  invoicedAt: DateTime?
  paidAt: DateTime?
  notes: string?
}
```

### CommissionInvoice
Monthly invoices consolidating all accrued commissions for a trader.

```typescript
{
  id: string
  invoiceNumber: string // e.g., COMM-2026-0001
  traderId: string
  periodStart: DateTime
  periodEnd: DateTime
  totalCommission: number
  subOrdersSummary: JSON // Array of {subOrderId, amount, commission}
  status: 'DRAFT' | 'ISSUED' | 'PAID' | 'OVERDUE' | 'CANCELLED'
  issuedAt: DateTime?
  dueDate: DateTime?
  paidAt: DateTime?
  pdfUrl: string?
}
```

### TraderLedger
Monthly ledger entries showing commission balance movements.

```typescript
{
  id: string
  traderId: string
  periodStart: DateTime
  periodEnd: DateTime
  periodLabel: string // e.g., "January 2026"
  openingBalance: number
  commissionAccrued: number
  commissionPaid: number
  closingBalance: number
  details: JSON // Breakdown metadata
}
```

---

## Workflows

### 1. Commission Accrual Workflow

```mermaid
sequenceDiagram
    participant Trader
    participant System
    participant CommissionService
    participant Database

    Trader->>System: Update SubOrder to DELIVERED
    System->>CommissionService: accrueCommission(subOrderId)
    CommissionService->>Database: Get SubOrder + Trader
    CommissionService->>CommissionService: Calculate Rate & Amount
    CommissionService->>Database: Create CommissionRecord (ACCRUED)
    CommissionService->>Database: Update SubOrder.commissionAccrued = true
    CommissionService->>Database: Increment TraderProfile.commissionBalance
    CommissionService-->>System: Commission Accrued
    System-->>Trader: Status Updated
```

### 2. Monthly Invoice Generation Workflow

```mermaid
sequenceDiagram
    participant CronJob
    participant InvoiceService
    participant Database
    participant Trader

    Note over CronJob: 1st of month, 00:00
    CronJob->>InvoiceService: generateMonthlyInvoices(year, month)
    InvoiceService->>Database: Get traders with ACCRUED commissions
    loop For each trader
        InvoiceService->>Database: Get ACCRUED records
        InvoiceService->>InvoiceService: Calculate totalCommission
        InvoiceService->>Database: Create CommissionInvoice (DRAFT)
        InvoiceService->>Database: Update records to INVOICED
        InvoiceService->>Database: Mark invoice as ISSUED
    end
    InvoiceService-->>Trader: Send email notification (TODO)
```

### 3. Invoice Payment Workflow

```mermaid
sequenceDiagram
    participant Admin
    participant InvoiceService
    participant Database

    Admin->>InvoiceService: markInvoicePaid(invoiceId)
    InvoiceService->>Database: Get Invoice + CommissionRecords
    InvoiceService->>Database: Update Invoice.status = PAID
    InvoiceService->>Database: Update records to PAID
    InvoiceService->>Database: Decrement TraderProfile.commissionBalance
    InvoiceService-->>Admin: Payment Confirmed
```

---

## API Endpoints

### Admin Endpoints (`/admin/commissions`)

#### Commission Records
- `GET /admin/commissions/records` - List all commission records
- `GET /admin/commissions/records/:id` - Get specific record
- `PATCH /admin/commissions/records/:id/waive` - Waive commission
- `GET /admin/commissions/traders/:traderId/summary` - Trader summary

#### Invoices
- `GET /admin/commissions/invoices` - List all invoices
- `GET /admin/commissions/invoices/:id` - Get invoice details
- `POST /admin/commissions/invoices/generate` - Generate invoices for period
- `PATCH /admin/commissions/invoices/:id/mark-paid` - Mark invoice as paid
- `PATCH /admin/commissions/invoices/:id/cancel` - Cancel invoice
- `GET /admin/commissions/invoices/:id/pdf` - Download PDF

#### Ledgers
- `GET /admin/commissions/traders/:traderId/ledger` - Get trader ledger
- `GET /admin/commissions/traders/:traderId/balance` - Current balance
- `POST /admin/commissions/traders/:traderId/ledger/recalculate` - Recalculate all ledgers
- `GET /admin/commissions/ledger/summary` - Platform-wide summary
- `POST /admin/commissions/ledger/generate` - Generate all ledgers for month

#### Reports
- `GET /admin/commissions/reports/summary` - Platform-wide commission summary

### Trader Endpoints (`/trader/commissions`)

#### Commission Records
- `GET /trader/commissions/records` - My commission records
- `GET /trader/commissions/records/:id` - Get specific record

#### Invoices
- `GET /trader/commissions/invoices` - My invoices
- `GET /trader/commissions/invoices/:id` - Invoice details
- `GET /trader/commissions/invoices/:id/pdf` - Download PDF

#### Ledger
- `GET /trader/commissions/ledger` - My ledger history
- `GET /trader/commissions/balance` - My current balance

---

## Scheduled Jobs

### 1. Monthly Invoice Generation
- **Schedule**: 1st of each month at 00:00 (Africa/Cairo)
- **Action**: Generate invoices for previous month
- **Service**: `CommissionCronService.generateMonthlyInvoices()`

### 2. Monthly Ledger Generation
- **Schedule**: 1st of each month at 01:00 (Africa/Cairo)
- **Action**: Generate ledgers for previous month
- **Service**: `CommissionCronService.generateMonthlyLedgers()`

### 3. Overdue Invoice Check
- **Schedule**: Daily at 09:00 (Africa/Cairo)
- **Action**: Find and mark overdue invoices
- **Service**: `CommissionCronService.checkOverdueInvoices()`

### 4. Daily Commission Summary
- **Schedule**: Daily at 20:00 (Africa/Cairo)
- **Action**: Generate daily summary report
- **Service**: `CommissionCronService.dailyCommissionSummary()`

---

## Configuration

### Trader Commission Rates
Set custom rates per trader in TraderProfile:

```typescript
// Default rate (applies to all traders unless overridden)
defaultCommissionRate: 2.5 // %

// Custom rate for VIP/special deal traders
customCommissionRate: 1.5 // % (optional)
```

### System Settings
Platform-wide settings can be configured in `SystemSetting` table:
```sql
INSERT INTO system_settings (key, value, category, label)
VALUES ('commission_default_rate', '2.5', 'commission', 'Default Commission Rate (%)');
```

---

## Database Migration

Run the migration to create all commission tables:

```bash
cd backend
npx prisma migrate deploy
```

Migration file: `20260109181009_add_commission_system/migration.sql`

---

## Integration Points

### 1. SubOrder Status Update
File: `backend/src/sub-orders/sub-orders.service.ts`

When SubOrder → DELIVERED:
```typescript
await this.commissionService.accrueCommission(subOrderId);
```

### 2. Module Registration
File: `backend/src/app.module.ts`

```typescript
@Module({
  imports: [
    // ... other modules
    CommissionsModule,
    // ...
  ],
})
export class AppModule {}
```

---

## Business Rules

### 1. Commission Calculation
- Commission is calculated **only** on delivered SubOrders
- Rate hierarchy: `customRate > defaultRate > 2.5%`
- Base amount = SubOrder total (client-facing price)

### 2. Invoice Generation
- Invoices are generated **monthly**
- Include **all ACCRUED commissions** from the previous month
- Due date = 30 days from invoice issue date

### 3. Payment Tracking
- Platform tracks what traders **owe**, not what they've paid
- Actual payment happens **outside the system**
- Admin marks invoices as **paid** after receiving bank transfer/cash

### 4. Ledger Calculation
```
Closing Balance = Opening Balance + Commissions Accrued - Commissions Paid
```

---

## Example Scenarios

### Scenario 1: Basic Commission Flow

**Day 1**: SubOrder delivered
- SubOrder total: 10,000 EGP
- Trader rate: 2.5%
- Commission accrued: 250 EGP
- Trader balance: 250 EGP

**Day 15**: Another SubOrder delivered
- SubOrder total: 5,000 EGP
- Commission accrued: 125 EGP
- Trader balance: 375 EGP

**Feb 1**: Invoice generated
- Invoice COMM-2026-0001 issued
- Total: 375 EGP
- Due date: March 3, 2026
- Status: ISSUED

**Feb 10**: Trader pays via bank transfer
- Admin marks invoice PAID
- Trader balance: 0 EGP

### Scenario 2: VIP Trader with Custom Rate

**Setup**:
```sql
UPDATE trader_profiles
SET customCommissionRate = 1.5
WHERE id = 'trader-vip-123';
```

**SubOrder delivered**:
- SubOrder total: 100,000 EGP
- Rate applied: 1.5% (custom rate)
- Commission: 1,500 EGP (instead of 2,500 EGP at default rate)

---

## Future Enhancements

### 1. Email Notifications
- Invoice issued → Email to trader
- Invoice overdue → Reminder email
- Payment received → Confirmation email

### 2. PDF Generation
- Professional invoice PDFs
- Include: Company logo, trader details, line items, payment instructions

### 3. Payment Integration (Optional)
- Online payment gateway for traders
- Automatic invoice marking on payment receipt

### 4. Analytics Dashboard
- Commission trends
- Top traders by commission paid
- Collection rate metrics
- Forecast upcoming commissions

### 5. Multi-Currency Support
- Support different currencies
- Exchange rate tracking

---

## Troubleshooting

### Commission Not Accrued
**Problem**: SubOrder delivered but no commission record created

**Check**:
1. SubOrder status is `DELIVERED` or `CASH_RECEIVED`
2. SubOrder has `traderId` assigned
3. Check logs for commission service errors
4. Manually trigger: `POST /admin/commissions/records/:subOrderId/accrue`

### Invoice Generation Failed
**Problem**: Cron job ran but no invoices created

**Check**:
1. Are there ACCRUED commissions in the previous month?
2. Check cron job logs: `CommissionCronService`
3. Manually trigger: `POST /admin/commissions/invoices/generate`

### Ledger Balance Mismatch
**Problem**: Ledger closing balance doesn't match trader balance

**Solution**:
```
POST /admin/commissions/traders/:traderId/ledger/recalculate
```

This will recalculate all ledgers for the trader from scratch.

---

## Testing

### Manual Testing Checklist

- [ ] Create trader with custom commission rate
- [ ] Deliver SubOrder → verify commission accrued
- [ ] Check trader balance endpoint
- [ ] Generate monthly invoice (manual trigger)
- [ ] Verify commission records status changed to INVOICED
- [ ] Mark invoice as paid
- [ ] Verify trader balance decreased
- [ ] Check ledger generation
- [ ] Test overdue invoice detection

### API Testing Examples

```bash
# Get trader commission summary
curl -X GET http://localhost:4422/trader/commissions/records \
  -H "Authorization: Bearer <trader_token>"

# Generate invoices (admin)
curl -X POST http://localhost:4422/admin/commissions/invoices/generate \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"year": 2026, "month": 0}'

# Mark invoice paid (admin)
curl -X PATCH http://localhost:4422/admin/commissions/invoices/:id/mark-paid \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"paymentDate": "2026-01-15T10:00:00Z"}'
```

---

## Support

For questions or issues with the commission system:
1. Check this documentation
2. Review system logs (`CommissionService`, `CommissionInvoiceService`, `CommissionCronService`)
3. Contact development team

---

**Last Updated**: January 2026  
**Version**: 1.0.0
