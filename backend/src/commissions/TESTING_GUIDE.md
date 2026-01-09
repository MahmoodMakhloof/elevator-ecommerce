# Commission System Testing Guide

This guide provides instructions for testing the Commission System.

---

## Unit Tests

### Running Tests

```bash
cd backend
npm test -- commission.service.spec
```

### Test Coverage

```bash
npm test -- --coverage commissions/
```

---

## Test Files

### 1. `commission.service.spec.ts`
Tests for CommissionService:
- ✅ Commission accrual logic
- ✅ Rate calculation (custom > default > 2.5%)
- ✅ Idempotency checks
- ✅ Waiving commissions
- ✅ Trader summaries

### 2. Additional Tests Needed

Create these test files following the same pattern:

**`commission-invoice.service.spec.ts`**:
- Invoice generation
- Invoice payment marking
- Invoice cancellation
- Overdue detection

**`trader-ledger.service.spec.ts`**:
- Ledger calculation
- Opening/closing balances
- Period-to-period transitions
- Recalculation logic

**`commission.controller.spec.ts`**:
- API endpoint authorization
- Request validation
- Response formatting

---

## Integration Tests

### Setup Test Database

```bash
# Create test database
DATABASE_URL="mysql://root:password@localhost:3306/elevator_test" npx prisma migrate deploy

# Seed test data
npm run seed:test
```

### Integration Test Pattern

```typescript
describe('Commission Integration Tests', () => {
  beforeAll(async () => {
    // Setup test database
    // Create test traders, orders, suborders
  });

  afterAll(async () => {
    // Cleanup test data
  });

  it('should accrue commission on SubOrder delivery', async () => {
    // 1. Create SubOrder
    // 2. Mark as DELIVERED
    // 3. Verify CommissionRecord created
    // 4. Verify TraderProfile balance updated
  });

  it('should generate monthly invoice', async () => {
    // 1. Create multiple delivered SubOrders in a month
    // 2. Trigger invoice generation
    // 3. Verify invoice created with correct total
    // 4. Verify commission records updated to INVOICED
  });

  it('should update ledger on payment', async () => {
    // 1. Generate invoice
    // 2. Mark invoice as paid
    // 3. Verify ledger updated
    // 4. Verify trader balance decreased
  });
});
```

---

## Manual Testing

### 1. Commission Accrual Flow

**Prerequisites**:
- Trader account
- SubOrder in ACCEPTED status

**Steps**:
1. Login as trader
2. Update SubOrder to DELIVERED
3. Verify commission record created:
   ```bash
   curl -X GET http://localhost:4422/admin/commissions/records \
     -H "Authorization: Bearer $ADMIN_TOKEN"
   ```
4. Check trader balance:
   ```bash
   curl -X GET http://localhost:4422/admin/commissions/traders/:traderId/balance \
     -H "Authorization: Bearer $ADMIN_TOKEN"
   ```

**Expected Result**:
- CommissionRecord with status ACCRUED
- Trader balance = commission amount

---

### 2. Invoice Generation Flow

**Steps**:
1. Accrue multiple commissions in a month
2. Trigger invoice generation (or wait for cron):
   ```bash
   curl -X POST http://localhost:4422/admin/commissions/invoices/generate \
     -H "Authorization: Bearer $ADMIN_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"year": 2026, "month": 0}'
   ```
3. Verify invoice created:
   ```bash
   curl -X GET http://localhost:4422/admin/commissions/invoices \
     -H "Authorization: Bearer $ADMIN_TOKEN"
   ```
4. Check commission records updated:
   ```bash
   curl -X GET "http://localhost:4422/admin/commissions/records?status=INVOICED" \
     -H "Authorization: Bearer $ADMIN_TOKEN"
   ```

**Expected Result**:
- Invoice with status ISSUED
- Commission records status changed to INVOICED
- Invoice totalCommission = sum of commission amounts

---

### 3. Payment Flow

**Steps**:
1. Get invoice ID from previous step
2. Mark invoice as paid:
   ```bash
   curl -X PATCH http://localhost:4422/admin/commissions/invoices/:id/mark-paid \
     -H "Authorization: Bearer $ADMIN_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"paymentDate": "2026-01-15T10:00:00Z"}'
   ```
3. Verify invoice status:
   ```bash
   curl -X GET http://localhost:4422/admin/commissions/invoices/:id \
     -H "Authorization: Bearer $ADMIN_TOKEN"
   ```
4. Check trader balance decreased:
   ```bash
   curl -X GET http://localhost:4422/admin/commissions/traders/:traderId/balance \
     -H "Authorization: Bearer $ADMIN_TOKEN"
   ```

**Expected Result**:
- Invoice status = PAID
- Commission records status = PAID
- Trader balance decreased by invoice amount

---

### 4. Ledger Calculation

**Steps**:
1. Generate ledger for trader:
   ```bash
   curl -X POST http://localhost:4422/admin/commissions/ledger/generate \
     -H "Authorization: Bearer $ADMIN_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"year": 2026, "month": 0}'
   ```
2. Get ledger:
   ```bash
   curl -X GET "http://localhost:4422/admin/commissions/traders/:traderId/ledger?year=2026&month=0" \
     -H "Authorization: Bearer $ADMIN_TOKEN"
   ```

**Expected Result**:
```json
{
  "periodLabel": "January 2026",
  "openingBalance": 0,
  "commissionAccrued": 1050,
  "commissionPaid": 800,
  "closingBalance": 250
}
```

---

## Test Scenarios

### Scenario 1: New Trader First Commission

1. Create trader with default rate 2.5%
2. Create and deliver SubOrder worth 10,000 EGP
3. Verify commission = 250 EGP
4. Verify trader balance = 250 EGP

### Scenario 2: VIP Trader Custom Rate

1. Set trader custom rate to 1.5%
2. Deliver SubOrder worth 100,000 EGP
3. Verify commission = 1,500 EGP (not 2,500 EGP)

### Scenario 3: Monthly Invoice Cycle

1. Deliver 5 SubOrders in January
2. On Feb 1, invoice generated automatically
3. Verify all 5 commissions in one invoice
4. Pay invoice on Feb 10
5. Verify Feb ledger shows payment

### Scenario 4: Commission Waiver

1. Accrue commission for SubOrder
2. Admin waives commission
3. Verify status = WAIVED
4. Verify trader balance decreased
5. Ensure no invoice generated for waived commission

### Scenario 5: Overdue Invoice

1. Generate invoice with dueDate in past
2. Wait for daily cron (or trigger manually)
3. Verify invoice status changed to OVERDUE
4. Verify notification sent to trader

---

## Performance Tests

### Load Test: Bulk Commission Accrual

```typescript
// Test accruing 1000 commissions concurrently
const promises = [];
for (let i = 0; i < 1000; i++) {
  promises.push(commissionService.accrueCommission(`suborder-${i}`));
}
await Promise.all(promises);

// Verify all commissions created correctly
// Verify no duplicate records
// Check execution time < 30 seconds
```

### Load Test: Monthly Invoice Generation

```typescript
// Test generating invoices for 500 traders
const results = await commissionInvoiceService.generateMonthlyInvoices(2026, 0);

// Verify all traders processed
// Check execution time
// Verify database consistency
```

---

## Test Data Setup

### Create Test Traders

```sql
INSERT INTO trader_profiles (id, userId, companyName, companySlug, defaultCommissionRate, customCommissionRate)
VALUES 
  ('trader-test-1', 'user-1', 'Test Trader 1', 'test-trader-1', 2.5, NULL),
  ('trader-test-2', 'user-2', 'VIP Trader', 'vip-trader', 2.5, 1.5),
  ('trader-test-3', 'user-3', 'Premium Trader', 'premium-trader', 3.0, NULL);
```

### Create Test SubOrders

```sql
INSERT INTO sub_orders (id, orderId, traderId, status, total, internalPrice, adminMargin)
VALUES 
  ('suborder-1', 'order-1', 'trader-test-1', 'DELIVERED', 10000, 9750, 250),
  ('suborder-2', 'order-2', 'trader-test-1', 'DELIVERED', 5000, 4875, 125),
  ('suborder-3', 'order-3', 'trader-test-2', 'DELIVERED', 100000, 98500, 1500);
```

---

## Debugging Tips

### Check Commission Logs

```bash
# Backend logs
tail -f backend/logs/commission.log | grep "Commission accrued"
```

### Verify Database State

```sql
-- Check commission records
SELECT * FROM commission_records WHERE traderId = 'trader-1';

-- Check trader balance
SELECT id, companyName, commissionBalance FROM trader_profiles WHERE id = 'trader-1';

-- Check invoices
SELECT * FROM commission_invoices WHERE traderId = 'trader-1';

-- Check ledgers
SELECT * FROM trader_ledgers WHERE traderId = 'trader-1' ORDER BY periodStart DESC;
```

### Common Issues

1. **Commission not accrued**:
   - Check SubOrder status (must be DELIVERED or CASH_RECEIVED)
   - Check SubOrder has trader assigned
   - Check logs for errors

2. **Invoice generation fails**:
   - Verify there are ACCRUED commissions in the period
   - Check cron job is running
   - Manually trigger generation

3. **Balance mismatch**:
   - Run ledger recalculation
   - Check for duplicate commission records
   - Verify all transactions completed

---

## Continuous Integration

### GitHub Actions Example

```yaml
name: Commission Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    
    services:
      mysql:
        image: mysql:8.0
        env:
          MYSQL_ROOT_PASSWORD: test
          MYSQL_DATABASE: elevator_test
        ports:
          - 3306:3306
    
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: '18'
      
      - name: Install dependencies
        run: cd backend && npm ci
      
      - name: Run migrations
        run: cd backend && npx prisma migrate deploy
        env:
          DATABASE_URL: mysql://root:test@localhost:3306/elevator_test
      
      - name: Run tests
        run: cd backend && npm test -- commissions/
        env:
          DATABASE_URL: mysql://root:test@localhost:3306/elevator_test
```

---

## Test Checklist

Before deploying to production:

- [ ] Unit tests pass (>80% coverage)
- [ ] Integration tests pass
- [ ] Manual commission accrual tested
- [ ] Invoice generation tested
- [ ] Payment marking tested
- [ ] Ledger calculation verified
- [ ] Cron jobs tested (run manually first)
- [ ] API endpoints tested with Postman/curl
- [ ] Error handling verified
- [ ] Performance tests pass
- [ ] Database migrations applied
- [ ] Rollback plan prepared

---

**Last Updated**: January 2026  
**Version**: 1.0.0
