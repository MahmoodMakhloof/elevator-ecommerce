# Admin Frontend - Commission Management Pages

This guide outlines the frontend pages needed for commission management in the admin dashboard.

---

## Pages to Build

### 1. Commission Records List (`/admin/commissions`)

**Path**: `app/(dashboard)/commissions/page.tsx`

**Features**:
- Table displaying all commission records
- Filters: Trader, Status, Date Range
- Pagination
- Actions: View Details, Waive Commission
- Export to CSV

**API Endpoint**: `GET /admin/commissions/records`

**Component Structure**:
```tsx
<PageLayout title="Commission Records">
  <FilterBar>
    <TraderSelect />
    <StatusFilter />
    <DateRangeFilter />
  </FilterBar>
  
  <DataTable columns={[
    'Invoice #',
    'Trader',
    'SubOrder',
    'Amount',
    'Rate',
    'Status',
    'Accrued Date',
    'Actions'
  ]} />
  
  <Pagination />
</PageLayout>
```

---

### 2. Commission Record Details (`/admin/commissions/:id`)

**Path**: `app/(dashboard)/commissions/[id]/page.tsx`

**Features**:
- Full commission record details
- Related SubOrder information
- Related Invoice (if invoiced)
- Timeline of status changes
- Waive commission button (if not paid)

**API Endpoint**: `GET /admin/commissions/records/:id`

---

### 3. Commission Invoices List (`/admin/commissions/invoices`)

**Path**: `app/(dashboard)/commissions/invoices/page.tsx`

**Features**:
- Table of all commission invoices
- Filters: Trader, Status, Period
- Actions: View, Mark Paid, Download PDF, Cancel
- Generate new invoices button

**API Endpoint**: `GET /admin/commissions/invoices`

**Component Structure**:
```tsx
<PageLayout title="Commission Invoices">
  <HeaderActions>
    <Button onClick={generateInvoices}>Generate Monthly Invoices</Button>
  </HeaderActions>
  
  <FilterBar>
    <TraderSelect />
    <StatusFilter options={['DRAFT', 'ISSUED', 'PAID', 'OVERDUE', 'CANCELLED']} />
    <PeriodFilter />
  </FilterBar>
  
  <DataTable columns={[
    'Invoice #',
    'Trader',
    'Period',
    'Total',
    'Status',
    'Due Date',
    'Actions'
  ]} />
</PageLayout>
```

---

### 4. Invoice Details (`/admin/commissions/invoices/:id`)

**Path**: `app/(dashboard)/commissions/invoices/[id]/page.tsx`

**Features**:
- Invoice header (number, trader, period, total)
- List of included SubOrders
- Payment status
- Actions: Mark as Paid, Cancel, Download PDF
- Payment recording form (date, receipt URL)

**API Endpoint**: `GET /admin/commissions/invoices/:id`

**Component Structure**:
```tsx
<PageLayout title={`Invoice ${invoiceNumber}`}>
  <InvoiceHeader 
    trader={trader}
    period={`${periodStart} - ${periodEnd}`}
    total={totalCommission}
    status={status}
  />
  
  <SubOrdersTable subOrders={subOrdersSummary} />
  
  <PaymentSection>
    {status === 'ISSUED' && (
      <MarkPaidForm onSubmit={markPaid} />
    )}
    <DownloadPDFButton />
  </PaymentSection>
</PageLayout>
```

---

### 5. Trader Ledger View (`/admin/traders/:traderId/ledger`)

**Path**: `app/(dashboard)/traders/[traderId]/ledger/page.tsx`

**Features**:
- Monthly ledger entries table
- Opening/Closing balances
- Accrued/Paid amounts per month
- Period selector
- Recalculate button
- Current balance card

**API Endpoint**: `GET /admin/commissions/traders/:traderId/ledger`

**Component Structure**:
```tsx
<PageLayout title={`Ledger - ${traderName}`}>
  <BalanceCard currentBalance={balance} unpaidInvoices={unpaidInvoices} />
  
  <LedgerTable data={[
    {
      period: 'January 2026',
      opening: 500,
      accrued: 1050,
      paid: 800,
      closing: 750
    }
  ]} />
  
  <Actions>
    <Button onClick={recalculate}>Recalculate All Ledgers</Button>
  </Actions>
</PageLayout>
```

---

### 6. Commission Reports Dashboard (`/admin/reports/commissions`)

**Path**: `app/(dashboard)/reports/commissions/page.tsx`

**Features**:
- Platform-wide commission summary
- Charts: Accrued vs Paid over time
- Top traders by commission
- Collection rate metrics
- Outstanding balance summary
- Export functionality

**API Endpoints**: 
- `GET /admin/commissions/reports/summary`
- `GET /admin/commissions/ledger/summary`

**Component Structure**:
```tsx
<PageLayout title="Commission Reports">
  <SummaryCards>
    <MetricCard title="Total Accrued" value={totalAccrued} />
    <MetricCard title="Total Paid" value={totalPaid} />
    <MetricCard title="Outstanding" value={outstanding} />
    <MetricCard title="Collection Rate" value={collectionRate} />
  </SummaryCards>
  
  <ChartsRow>
    <LineChart title="Commissions Over Time" data={timeSeriesData} />
    <PieChart title="By Status" data={statusBreakdown} />
  </ChartsRow>
  
  <TopTradersTable />
</PageLayout>
```

---

## Shared Components to Build

### 1. `CommissionStatusBadge.tsx`
```tsx
<Badge variant={getVariant(status)}>
  {status}
</Badge>

// ACCRUED: yellow
// INVOICED: blue
// PAID: green
// WAIVED: gray
// OVERDUE: red
```

### 2. `WaiveCommissionModal.tsx`
```tsx
<Modal title="Waive Commission">
  <Form onSubmit={handleWaive}>
    <TextArea label="Reason" required />
    <Button type="submit">Confirm Waive</Button>
  </Form>
</Modal>
```

### 3. `GenerateInvoicesModal.tsx`
```tsx
<Modal title="Generate Monthly Invoices">
  <Form onSubmit={handleGenerate}>
    <Select label="Year" options={years} />
    <Select label="Month" options={months} />
    <Alert>This will generate invoices for all traders with accrued commissions in the selected period.</Alert>
    <Button type="submit">Generate Invoices</Button>
  </Form>
</Modal>
```

### 4. `MarkInvoicePaidModal.tsx`
```tsx
<Modal title="Mark Invoice as Paid">
  <Form onSubmit={handleMarkPaid}>
    <DatePicker label="Payment Date" />
    <Input label="Receipt URL (optional)" />
    <Button type="submit">Mark as Paid</Button>
  </Form>
</Modal>
```

---

## API Integration

### Setup API Client

**File**: `lib/api/commissions.ts`

```typescript
import { apiClient } from './client';

export const commissionsApi = {
  // Records
  getRecords: (params) => apiClient.get('/admin/commissions/records', { params }),
  getRecord: (id) => apiClient.get(`/admin/commissions/records/${id}`),
  waiveCommission: (id, reason) => 
    apiClient.patch(`/admin/commissions/records/${id}/waive`, { reason }),
  
  // Invoices
  getInvoices: (params) => apiClient.get('/admin/commissions/invoices', { params }),
  getInvoice: (id) => apiClient.get(`/admin/commissions/invoices/${id}`),
  generateInvoices: (year, month) => 
    apiClient.post('/admin/commissions/invoices/generate', { year, month }),
  markInvoicePaid: (id, data) => 
    apiClient.patch(`/admin/commissions/invoices/${id}/mark-paid`, data),
  cancelInvoice: (id, reason) => 
    apiClient.patch(`/admin/commissions/invoices/${id}/cancel`, { reason }),
  downloadPDF: (id) => apiClient.get(`/admin/commissions/invoices/${id}/pdf`),
  
  // Ledger
  getTraderLedger: (traderId, params) => 
    apiClient.get(`/admin/commissions/traders/${traderId}/ledger`, { params }),
  getTraderBalance: (traderId) => 
    apiClient.get(`/admin/commissions/traders/${traderId}/balance`),
  recalculateLedgers: (traderId) => 
    apiClient.post(`/admin/commissions/traders/${traderId}/ledger/recalculate`),
  
  // Reports
  getSummary: (params) => 
    apiClient.get('/admin/commissions/reports/summary', { params }),
};
```

---

## Navigation Updates

Add to admin sidebar:

```tsx
<NavGroup title="Finance">
  <NavItem href="/admin/commissions" icon={<DollarIcon />}>
    Commissions
  </NavItem>
  <NavItem href="/admin/commissions/invoices" icon={<InvoiceIcon />}>
    Invoices
  </NavItem>
  <NavItem href="/admin/reports/commissions" icon={<ChartIcon />}>
    Commission Reports
  </NavItem>
</NavGroup>
```

---

## State Management

### Using React Query (Recommended)

```tsx
// hooks/use-commissions.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { commissionsApi } from '@/lib/api/commissions';

export function useCommissionRecords(params) {
  return useQuery({
    queryKey: ['commissions', 'records', params],
    queryFn: () => commissionsApi.getRecords(params),
  });
}

export function useWaiveCommission() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: ({ id, reason }) => commissionsApi.waiveCommission(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries(['commissions']);
    },
  });
}
```

---

## Styling

Use existing admin UI components and Tailwind CSS:
- shadcn/ui components (Table, Badge, Button, Modal, Form, etc.)
- Consistent with existing admin pages
- Responsive design
- Dark mode support

---

## Testing

1. **Component Tests**:
   ```tsx
   describe('CommissionRecordsPage', () => {
     it('renders commission records table', () => {
       // Test
     });
     
     it('filters by status', () => {
       // Test
     });
   });
   ```

2. **Integration Tests**:
   - Test full user flows
   - Test API error handling
   - Test loading states

---

## Implementation Priority

1. **Phase 1 (Core)**:
   - Commission Records List
   - Commission Invoices List
   - Invoice Details with Mark Paid action

2. **Phase 2 (Extended)**:
   - Trader Ledger View
   - Waive Commission functionality
   - Generate Invoices action

3. **Phase 3 (Analytics)**:
   - Commission Reports Dashboard
   - Charts and metrics
   - Export functionality

---

## Additional Features (Future)

- Real-time notifications when invoices are paid
- Bulk invoice generation
- Automated email reminders
- Commission rate management UI
- Audit trail viewer
- Advanced filtering and search
- Customizable table columns

---

**Next Steps**:
1. Set up API client
2. Create reusable components
3. Build pages in priority order
4. Test with real API
5. Deploy to production

---

**Last Updated**: January 2026  
**Version**: 1.0.0
