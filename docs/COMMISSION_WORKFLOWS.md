# Commission System Workflows

This document provides detailed workflow diagrams and step-by-step processes for the Commission System.

---

## Table of Contents
1. [Commission Accrual Workflow](#1-commission-accrual-workflow)
2. [Monthly Invoice Generation](#2-monthly-invoice-generation)
3. [Invoice Payment Process](#3-invoice-payment-process)
4. [Ledger Update Process](#4-ledger-update-process)
5. [Commission Waiver Process](#5-commission-waiver-process)

---

## 1. Commission Accrual Workflow

### Trigger
SubOrder status changes to `DELIVERED`

### Process Flow

```mermaid
flowchart TD
    Start[SubOrder Status → DELIVERED] --> CheckAccrued{Already Accrued?}
    CheckAccrued -->|Yes| Skip[Skip - Return Existing]
    CheckAccrued -->|No| GetRate[Get Commission Rate]
    
    GetRate --> CheckCustom{Custom Rate?}
    CheckCustom -->|Yes| UseCustom[Use customCommissionRate]
    CheckCustom -->|No| CheckDefault{Default Rate?}
    CheckDefault -->|Yes| UseDefault[Use defaultCommissionRate]
    CheckDefault -->|No| UsePlatform[Use 2.5%]
    
    UseCustom --> Calculate[Calculate: amount = total × rate / 100]
    UseDefault --> Calculate
    UsePlatform --> Calculate
    
    Calculate --> Transaction[Start Transaction]
    Transaction --> CreateRecord[Create CommissionRecord]
    CreateRecord --> UpdateSubOrder[Update SubOrder.commissionAccrued]
    UpdateSubOrder --> UpdateBalance[Increment Trader Balance]
    UpdateBalance --> Commit[Commit Transaction]
    
    Commit --> Notify[Send Notification to Trader]
    Notify --> End[End]
    Skip --> End
```

### Detailed Steps

1. **Validate SubOrder**
   - Check SubOrder exists
   - Verify status is DELIVERED or CASH_RECEIVED
   - Ensure trader is assigned

2. **Check Idempotency**
   - If `commissionAccrued = true`, return existing record
   - Prevents duplicate commission charges

3. **Determine Commission Rate**
   ```typescript
   if (trader.customCommissionRate) return trader.customCommissionRate;
   if (trader.defaultCommissionRate) return trader.defaultCommissionRate;
   return 2.5; // platform default
   ```

4. **Calculate Commission**
   ```typescript
   baseAmount = subOrder.total;
   commissionAmount = (baseAmount * commissionRate) / 100;
   ```

5. **Database Transaction**
   - Create `CommissionRecord` (status: ACCRUED)
   - Update `SubOrder.commissionAccrued = true`
   - Update `SubOrder.commissionRate` and `commissionAmount`
   - Increment `TraderProfile.commissionBalance`

6. **Post-Processing**
   - Log the commission accrual
   - Send notification to trader (optional)

### Error Handling

| Error | Action |
|-------|--------|
| SubOrder not found | Throw NotFoundException |
| Trader not assigned | Throw BadRequestException |
| Wrong status | Throw BadRequestException |
| Transaction fails | Rollback all changes |

---

## 2. Monthly Invoice Generation

### Trigger
Cron job on 1st of each month at 00:00 (Africa/Cairo)

### Process Flow

```mermaid
flowchart TD
    Start[Cron: 1st of Month 00:00] --> GetMonth[Get Previous Month Range]
    GetMonth --> FindTraders[Find Traders with ACCRUED Commissions]
    
    FindTraders --> Loop{For Each Trader}
    Loop -->|Next| GetRecords[Get ACCRUED Records in Period]
    GetRecords --> CheckEmpty{Any Records?}
    CheckEmpty -->|No| Loop
    CheckEmpty -->|Yes| CalcTotal[Calculate Total Commission]
    
    CalcTotal --> GenNumber[Generate Invoice Number]
    GenNumber --> BuildSummary[Build SubOrders Summary]
    BuildSummary --> SetDue[Set Due Date +30 days]
    
    SetDue --> TxStart[Start Transaction]
    TxStart --> CreateInvoice[Create Invoice DRAFT]
    CreateInvoice --> LinkRecords[Link Records to Invoice]
    LinkRecords --> UpdateStatus[Update Records → INVOICED]
    UpdateStatus --> IssueInvoice[Mark Invoice → ISSUED]
    IssueInvoice --> TxCommit[Commit Transaction]
    
    TxCommit --> SendEmail[Send Email to Trader]
    SendEmail --> Loop
    
    Loop -->|Done| Summary[Log Summary Report]
    Summary --> End[End]
```

### Detailed Steps

1. **Identify Period**
   ```typescript
   const lastMonth = subMonths(new Date(), 1);
   const periodStart = startOfMonth(lastMonth);
   const periodEnd = endOfMonth(lastMonth);
   ```

2. **Find Eligible Traders**
   ```sql
   SELECT DISTINCT traderId
   FROM commission_records
   WHERE status = 'ACCRUED'
   AND accruedAt BETWEEN periodStart AND periodEnd
   ```

3. **Generate Invoice Per Trader**
   For each trader:
   - Fetch all ACCRUED records in period
   - Sum `commissionAmount` for total
   - Generate unique invoice number: `COMM-YYYY-NNNN`
   - Build `subOrdersSummary` JSON array

4. **Create Invoice**
   ```typescript
   {
     invoiceNumber: "COMM-2026-0001",
     traderId: trader.id,
     periodStart,
     periodEnd,
     totalCommission,
     subOrdersSummary,
     status: "DRAFT",
     dueDate: addDays(now, 30)
   }
   ```

5. **Update Commission Records**
   - Link records to invoice
   - Change status from ACCRUED → INVOICED
   - Set `invoicedAt` timestamp

6. **Issue Invoice**
   - Change invoice status: DRAFT → ISSUED
   - Set `issuedAt` timestamp

7. **Notifications**
   - Send email to trader with invoice details
   - Include link to download PDF

### Invoice Number Format
```
COMM-YYYY-NNNN
  |    |    |
  |    |    └─ Sequential number (padded to 4 digits)
  |    └────── Year
  └─────────── Commission prefix
```

Example: `COMM-2026-0001`, `COMM-2026-0002`

---

## 3. Invoice Payment Process

### Trigger
Admin marks invoice as paid after receiving payment outside the system

### Process Flow

```mermaid
flowchart TD
    Start[Admin: Mark Invoice Paid] --> Validate{Invoice Exists?}
    Validate -->|No| Error404[Error: Not Found]
    Validate -->|Yes| CheckStatus{Status Valid?}
    
    CheckStatus -->|PAID| Error400a[Error: Already Paid]
    CheckStatus -->|CANCELLED| Error400b[Error: Cancelled]
    CheckStatus -->|Valid| GetRecords[Get Linked Commission Records]
    
    GetRecords --> TxStart[Start Transaction]
    TxStart --> UpdateInvoice[Update Invoice → PAID]
    UpdateInvoice --> SetPaidAt[Set paidAt Timestamp]
    SetPaidAt --> UpdateRecords[Update Records → PAID]
    UpdateRecords --> DecBalance[Decrement Trader Balance]
    DecBalance --> TxCommit[Commit Transaction]
    
    TxCommit --> UpdateLedger[Update Trader Ledger]
    UpdateLedger --> Success[Return Success]
    
    Error404 --> End[End]
    Error400a --> End
    Error400b --> End
    Success --> End
```

### Detailed Steps

1. **Validation**
   - Check invoice exists
   - Verify status is ISSUED or OVERDUE
   - Cannot pay PAID or CANCELLED invoices

2. **Transaction**
   ```typescript
   // Update invoice
   invoice.status = 'PAID';
   invoice.paidAt = paymentDate || now();
   
   // Update commission records
   records.forEach(r => {
     r.status = 'PAID';
     r.paidAt = invoice.paidAt;
   });
   
   // Decrease trader balance
   trader.commissionBalance -= invoice.totalCommission;
   ```

3. **Ledger Update**
   - Update current month's ledger
   - Add to `commissionPaid`
   - Recalculate `closingBalance`

4. **Confirmation**
   - Send confirmation to trader
   - Log payment in audit trail

### Payment Methods (External)
Since the platform doesn't handle money:
- Bank transfer
- Cash payment
- Mobile wallet
- Check

Admin uploads receipt/proof and marks invoice paid.

---

## 4. Ledger Update Process

### Trigger
- Cron job on 1st of month at 01:00
- Manual recalculation request

### Process Flow

```mermaid
flowchart TD
    Start[Update Ledger for Period] --> GetPrevious[Get Previous Period Ledger]
    GetPrevious --> Opening[Opening Balance = Previous Closing]
    
    Opening --> QueryAccrued[Sum Commissions ACCRUED in Period]
    QueryAccrued --> QueryPaid[Sum Commissions PAID in Period]
    
    QueryPaid --> Calculate[Calculate Closing Balance]
    Calculate --> Formula[Closing = Opening + Accrued - Paid]
    
    Formula --> GetInvoices[Get Invoice IDs for Period]
    GetInvoices --> BuildDetails[Build Details JSON]
    
    BuildDetails --> Upsert[Upsert Ledger Record]
    Upsert --> Success[Return Ledger]
    Success --> End[End]
```

### Detailed Steps

1. **Get Opening Balance**
   ```typescript
   const previousLedger = await findLedger(traderId, previousMonth);
   const opening = previousLedger?.closingBalance || 0;
   ```

2. **Calculate Accrued**
   ```sql
   SELECT SUM(commissionAmount)
   FROM commission_records
   WHERE traderId = :traderId
   AND accruedAt BETWEEN :periodStart AND :periodEnd
   ```

3. **Calculate Paid**
   ```sql
   SELECT SUM(commissionAmount)
   FROM commission_records
   WHERE traderId = :traderId
   AND status = 'PAID'
   AND paidAt BETWEEN :periodStart AND :periodEnd
   ```

4. **Closing Balance**
   ```typescript
   closingBalance = openingBalance + commissionAccrued - commissionPaid;
   ```

5. **Build Details**
   ```json
   {
     "subOrderCount": 15,
     "invoiceIds": ["inv-1", "inv-2"],
     "invoiceNumbers": ["COMM-2026-0001"],
     "calculatedAt": "2026-01-01T01:00:00Z"
   }
   ```

6. **Upsert Ledger**
   - If exists: update
   - If new: create
   - Unique constraint: `(traderId, periodStart)`

---

## 5. Commission Waiver Process

### Trigger
Admin decides to waive a commission (exceptional cases)

### Process Flow

```mermaid
flowchart TD
    Start[Admin: Waive Commission] --> GetRecord[Get Commission Record]
    GetRecord --> Validate{Valid Status?}
    
    Validate -->|PAID| Error400[Error: Already Paid]
    Validate -->|Valid| TxStart[Start Transaction]
    
    TxStart --> UpdateRecord[Update Status → WAIVED]
    UpdateRecord --> SetNotes[Set Waiver Reason in Notes]
    SetNotes --> CheckStatus{Was ACCRUED?}
    
    CheckStatus -->|Yes| DecBalance[Decrement Trader Balance]
    CheckStatus -->|No| Skip[Skip Balance Update]
    
    DecBalance --> TxCommit[Commit Transaction]
    Skip --> TxCommit
    TxCommit --> Log[Log Waiver Action]
    Log --> Success[Return Success]
    
    Error400 --> End[End]
    Success --> End
```

### Detailed Steps

1. **Validation**
   - Check record exists
   - Cannot waive PAID commissions
   - Require admin role

2. **Transaction**
   ```typescript
   record.status = 'WAIVED';
   record.notes = `Waived by admin. Reason: ${reason}`;
   
   // Only adjust balance if previously accrued
   if (previousStatus === 'ACCRUED') {
     trader.commissionBalance -= record.commissionAmount;
   }
   ```

3. **Audit Trail**
   - Log who waived it
   - Log when waived
   - Log reason
   - Keep original commission amount for records

### Common Waiver Reasons
- Customer dispute resolved in trader's favor
- Platform error in calculation
- Promotional period
- Goodwill gesture
- Contract renegotiation

---

## Status Transition Matrix

### CommissionRecord Status

| From | To | Trigger |
|------|-----|---------|
| (none) | ACCRUED | SubOrder delivered |
| ACCRUED | INVOICED | Monthly invoice generation |
| INVOICED | PAID | Admin marks invoice paid |
| ACCRUED/INVOICED | WAIVED | Admin waives commission |

### CommissionInvoice Status

| From | To | Trigger |
|------|-----|---------|
| (none) | DRAFT | Invoice created |
| DRAFT | ISSUED | Invoice finalized |
| ISSUED | PAID | Payment received |
| ISSUED | OVERDUE | Past due date (cron) |
| OVERDUE | PAID | Payment received |
| DRAFT/ISSUED | CANCELLED | Admin cancels |

---

## Timeline Example

### January 2026 Activity

| Date | Event | Details |
|------|-------|---------|
| Jan 5 | SubOrder Delivered | Commission: 250 EGP (ACCRUED) |
| Jan 12 | SubOrder Delivered | Commission: 500 EGP (ACCRUED) |
| Jan 20 | SubOrder Delivered | Commission: 300 EGP (ACCRUED) |
| **Jan 31** | **Month End** | **Total Accrued: 1,050 EGP** |
| Feb 1 00:00 | Cron: Invoice Gen | Invoice COMM-2026-0015 issued |
| Feb 1 01:00 | Cron: Ledger Gen | Ledger for Jan 2026 created |
| Feb 10 | Trader Pays | Bank transfer: 1,050 EGP |
| Feb 10 | Admin Marks Paid | Invoice status → PAID |
| Feb 10 | Balance Updated | Trader balance: 0 EGP |

---

## Integration Points

### 1. SubOrder Service Integration
**File**: `backend/src/sub-orders/sub-orders.service.ts`

```typescript
async updateSubOrderStatus(subOrderId, traderId, newStatus) {
  // ... existing code ...
  
  // Commission accrual
  if (newStatus === "DELIVERED") {
    await this.commissionService.accrueCommission(subOrderId);
  }
  
  // ... rest of code ...
}
```

### 2. Notification Service (Future)
```typescript
// After commission accrued
await this.notificationService.create({
  userId: trader.userId,
  type: 'COMMISSION_ACCRUED',
  title: 'Commission Accrued',
  message: `Commission of ${amount} EGP accrued for SubOrder ${subOrderId}`
});

// After invoice issued
await this.notificationService.create({
  userId: trader.userId,
  type: 'INVOICE_ISSUED',
  title: 'Commission Invoice Issued',
  message: `Invoice ${invoiceNumber} issued: ${total} EGP due by ${dueDate}`
});
```

---

## Monitoring & Alerts

### Key Metrics to Track
1. **Total Commissions Accrued** (daily/monthly)
2. **Collection Rate**: (Paid / Invoiced) × 100
3. **Average Days to Payment**
4. **Overdue Invoice Count**
5. **Waived Commission Rate**

### Alerts to Configure
- Invoice generation failure
- Overdue invoices > 7 days
- Trader balance > threshold
- Commission accrual errors

---

**Last Updated**: January 2026  
**Version**: 1.0.0
