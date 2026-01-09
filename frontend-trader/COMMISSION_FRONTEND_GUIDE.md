# Trader Frontend - Commission Viewing Pages

This guide outlines the frontend pages needed for traders to view their commissions and invoices.

---

## Pages to Build

### 1. My Commissions (`/trader/commissions`)

**Path**: `app/(dashboard)/commissions/page.tsx`

**Features**:
- Table of my commission records
- Filter by date range
- View details
- Summary cards (Total Accrued, Total Paid, Current Balance)

**API Endpoint**: `GET /trader/commissions/records`

**Component Structure**:
```tsx
<PageLayout title="My Commissions">
  <SummaryCards>
    <MetricCard 
      title="Total Accrued" 
      value={formatCurrency(totalAccrued)} 
      trend="+5.2% this month"
    />
    <MetricCard 
      title="Total Paid" 
      value={formatCurrency(totalPaid)} 
    />
    <MetricCard 
      title="Current Balance" 
      value={formatCurrency(currentBalance)} 
      highlighted
    />
  </SummaryCards>
  
  <FilterBar>
    <DateRangeFilter />
  </FilterBar>
  
  <DataTable columns={[
    'SubOrder',
    'Order',
    'Amount',
    'Commission Rate',
    'Commission',
    'Status',
    'Date',
  ]} />
</PageLayout>
```

---

### 2. Commission Record Details (`/trader/commissions/:id`)

**Path**: `app/(dashboard)/commissions/[id]/page.tsx`

**Features**:
- Full commission details
- Related SubOrder information
- Invoice information (if invoiced)
- Status timeline

**API Endpoint**: `GET /trader/commissions/records/:id`

**Component Structure**:
```tsx
<PageLayout title="Commission Details">
  <DetailCard>
    <Field label="Commission ID" value={id} />
    <Field label="SubOrder" value={subOrderId} />
    <Field label="Order" value={orderId} />
    <Field label="Base Amount" value={formatCurrency(baseAmount)} />
    <Field label="Commission Rate" value={`${commissionRate}%`} />
    <Field label="Commission Amount" value={formatCurrency(commissionAmount)} />
    <Field label="Status" value={<StatusBadge status={status} />} />
    <Field label="Accrued Date" value={formatDate(accruedAt)} />
  </DetailCard>
  
  {invoice && (
    <InvoiceCard invoice={invoice} />
  )}
</PageLayout>
```

---

### 3. My Invoices (`/trader/invoices`)

**Path**: `app/(dashboard)/invoices/page.tsx`

**Features**:
- List of all my invoices
- Filter by status
- View details
- Download PDF
- Payment status indicators

**API Endpoint**: `GET /trader/commissions/invoices`

**Component Structure**:
```tsx
<PageLayout title="Commission Invoices">
  <StatusFilter options={[
    'All',
    'Issued',
    'Paid',
    'Overdue'
  ]} />
  
  <InvoicesGrid>
    {invoices.map(invoice => (
      <InvoiceCard key={invoice.id}>
        <InvoiceNumber>{invoice.invoiceNumber}</InvoiceNumber>
        <Period>{formatPeriod(invoice.periodStart, invoice.periodEnd)}</Period>
        <Amount>{formatCurrency(invoice.totalCommission)}</Amount>
        <Status>
          <StatusBadge status={invoice.status} />
        </Status>
        <DueDate>
          Due: {formatDate(invoice.dueDate)}
          {isOverdue && <OverdueWarning />}
        </DueDate>
        <Actions>
          <Button onClick={() => viewInvoice(invoice.id)}>View</Button>
          <Button onClick={() => downloadPDF(invoice.id)}>
            <DownloadIcon /> PDF
          </Button>
        </Actions>
      </InvoiceCard>
    ))}
  </InvoicesGrid>
</PageLayout>
```

---

### 4. Invoice Details (`/trader/invoices/:id`)

**Path**: `app/(dashboard)/invoices/[id]/page.tsx`

**Features**:
- Full invoice details
- Period and total
- List of included commissions/SubOrders
- Payment instructions
- Download PDF button
- Payment status

**API Endpoint**: `GET /trader/commissions/invoices/:id`

**Component Structure**:
```tsx
<PageLayout title={`Invoice ${invoiceNumber}`}>
  <InvoiceHeader>
    <CompanyInfo name={companyName} />
    <InvoiceInfo 
      number={invoiceNumber}
      period={`${periodStart} - ${periodEnd}`}
      issued={issuedAt}
      due={dueDate}
    />
    <TotalAmount>{formatCurrency(totalCommission)}</TotalAmount>
    <StatusBadge status={status} />
  </InvoiceHeader>
  
  <CommissionsTable data={subOrdersSummary} columns={[
    'SubOrder',
    'Order',
    'Base Amount',
    'Rate',
    'Commission',
    'Delivered Date'
  ]} />
  
  <PaymentSection>
    {status === 'ISSUED' && (
      <Alert variant="info">
        <AlertTitle>Payment Required</AlertTitle>
        <AlertDescription>
          Please transfer {formatCurrency(totalCommission)} to the platform account 
          by {formatDate(dueDate)}.
        </AlertDescription>
        <PaymentInstructions />
      </Alert>
    )}
    
    {status === 'PAID' && (
      <Alert variant="success">
        <AlertTitle>Payment Received</AlertTitle>
        <AlertDescription>
          Thank you! Payment was confirmed on {formatDate(paidAt)}.
        </AlertDescription>
      </Alert>
    )}
    
    {status === 'OVERDUE' && (
      <Alert variant="error">
        <AlertTitle>Payment Overdue</AlertTitle>
        <AlertDescription>
          This invoice is overdue. Please make payment immediately.
        </AlertDescription>
      </Alert>
    )}
  </PaymentSection>
  
  <Actions>
    <DownloadPDFButton invoiceId={id} />
  </Actions>
</PageLayout>
```

---

### 5. My Financial Overview (`/trader/financial`)

**Path**: `app/(dashboard)/financial/page.tsx`

**Features**:
- Current balance overview
- Ledger history table
- Monthly trends chart
- Unpaid invoices list
- Commission rate info

**API Endpoints**:
- `GET /trader/commissions/balance`
- `GET /trader/commissions/ledger`

**Component Structure**:
```tsx
<PageLayout title="Financial Overview">
  <BalanceSection>
    <CurrentBalanceCard balance={currentBalance} />
    <UnpaidInvoicesCard invoices={unpaidInvoices} totalUnpaid={totalUnpaid} />
    <CommissionRateCard 
      defaultRate={defaultCommissionRate}
      customRate={customCommissionRate}
    />
  </BalanceSection>
  
  <ChartSection>
    <LineChart 
      title="Commission Trends"
      data={ledgerHistory}
      xAxis="period"
      yAxis={['accrued', 'paid']}
    />
  </ChartSection>
  
  <LedgerHistory>
    <Table data={ledgerHistory} columns={[
      'Period',
      'Opening Balance',
      'Accrued',
      'Paid',
      'Closing Balance'
    ]} />
  </LedgerHistory>
</PageLayout>
```

---

### 6. Payment Instructions Page (`/trader/payment-instructions`)

**Path**: `app/(dashboard)/payment-instructions/page.tsx`

**Features**:
- Platform bank account details
- Payment reference format
- Step-by-step instructions
- Contact information
- FAQ

**Component Structure**:
```tsx
<PageLayout title="Payment Instructions">
  <Card>
    <CardHeader>How to Pay Your Commission Invoices</CardHeader>
    <CardContent>
      <Steps>
        <Step number={1}>
          <StepTitle>Download Invoice PDF</StepTitle>
          <StepDescription>
            Go to your invoices page and download the invoice you want to pay.
          </StepDescription>
        </Step>
        
        <Step number={2}>
          <StepTitle>Make Bank Transfer</StepTitle>
          <StepDescription>
            Transfer the exact invoice amount to our bank account:
          </StepDescription>
          <BankDetails>
            <Detail label="Bank Name" value="Example Bank" />
            <Detail label="Account Name" value="Elevator Platform" />
            <Detail label="Account Number" value="1234567890" />
            <Detail label="IBAN" value="EG12..." />
          </BankDetails>
        </Step>
        
        <Step number={3}>
          <StepTitle>Add Payment Reference</StepTitle>
          <StepDescription>
            Include your invoice number (e.g., COMM-2026-0001) in the transfer notes.
          </StepDescription>
        </Step>
        
        <Step number={4}>
          <StepTitle>Confirm Payment</StepTitle>
          <StepDescription>
            Our team will verify your payment and update the invoice status within 24 hours.
          </StepDescription>
        </Step>
      </Steps>
    </CardContent>
  </Card>
  
  <FAQSection>
    <FAQ question="How long does payment verification take?">
      Usually within 24 hours during business days.
    </FAQ>
    <FAQ question="Can I pay multiple invoices at once?">
      Yes, include all invoice numbers in the payment reference.
    </FAQ>
  </FAQSection>
</PageLayout>
```

---

## Shared Components

### 1. `CommissionStatusBadge.tsx`
```tsx
export function CommissionStatusBadge({ status }) {
  const variants = {
    ACCRUED: { color: 'yellow', label: 'Accrued' },
    INVOICED: { color: 'blue', label: 'Invoiced' },
    PAID: { color: 'green', label: 'Paid' },
    WAIVED: { color: 'gray', label: 'Waived' },
  };
  
  const variant = variants[status];
  
  return (
    <Badge variant={variant.color}>
      {variant.label}
    </Badge>
  );
}
```

### 2. `InvoiceStatusBadge.tsx`
```tsx
export function InvoiceStatusBadge({ status }) {
  const variants = {
    DRAFT: { color: 'gray', label: 'Draft' },
    ISSUED: { color: 'blue', label: 'Issued' },
    PAID: { color: 'green', label: 'Paid' },
    OVERDUE: { color: 'red', label: 'Overdue' },
    CANCELLED: { color: 'gray', label: 'Cancelled' },
  };
  
  return <Badge variant={variants[status].color}>{variants[status].label}</Badge>;
}
```

### 3. `DownloadPDFButton.tsx`
```tsx
export function DownloadPDFButton({ invoiceId }) {
  const handleDownload = async () => {
    const { pdfUrl } = await commissionsApi.downloadPDF(invoiceId);
    window.open(pdfUrl, '_blank');
  };
  
  return (
    <Button onClick={handleDownload}>
      <DownloadIcon />
      Download PDF
    </Button>
  );
}
```

---

## API Integration

**File**: `lib/api/commissions.ts`

```typescript
export const commissionsApi = {
  // Trader endpoints
  getMyCommissions: (params) => apiClient.get('/trader/commissions/records', { params }),
  getMyCommission: (id) => apiClient.get(`/trader/commissions/records/${id}`),
  getMyInvoices: (params) => apiClient.get('/trader/commissions/invoices', { params }),
  getMyInvoice: (id) => apiClient.get(`/trader/commissions/invoices/${id}`),
  downloadInvoicePDF: (id) => apiClient.get(`/trader/commissions/invoices/${id}/pdf`),
  getMyLedger: (params) => apiClient.get('/trader/commissions/ledger', { params }),
  getMyBalance: () => apiClient.get('/trader/commissions/balance'),
};
```

---

## Navigation Updates

Add to trader sidebar:

```tsx
<NavGroup title="Financial">
  <NavItem href="/trader/commissions" icon={<DollarIcon />}>
    My Commissions
  </NavItem>
  <NavItem href="/trader/invoices" icon={<InvoiceIcon />}>
    Invoices
  </NavItem>
  <NavItem href="/trader/financial" icon={<ChartIcon />}>
    Financial Overview
  </NavItem>
</NavGroup>
```

---

## Notifications Integration

Add commission-related notifications:

```tsx
// When new invoice is issued
<Notification type="info">
  New commission invoice issued: {invoiceNumber}
  <Link href={`/trader/invoices/${invoiceId}`}>View Invoice</Link>
</Notification>

// When invoice becomes overdue
<Notification type="warning">
  Invoice {invoiceNumber} is now overdue. Please make payment.
  <Link href={`/trader/invoices/${invoiceId}`}>View Invoice</Link>
</Notification>

// When payment is confirmed
<Notification type="success">
  Payment confirmed for invoice {invoiceNumber}. Thank you!
</Notification>
```

---

## State Management

```tsx
// hooks/use-trader-commissions.ts
export function useMyCommissions(params) {
  return useQuery({
    queryKey: ['trader', 'commissions', params],
    queryFn: () => commissionsApi.getMyCommissions(params),
  });
}

export function useMyBalance() {
  return useQuery({
    queryKey: ['trader', 'balance'],
    queryFn: () => commissionsApi.getMyBalance(),
    refetchInterval: 60000, // Refresh every minute
  });
}

export function useMyInvoices(status) {
  return useQuery({
    queryKey: ['trader', 'invoices', status],
    queryFn: () => commissionsApi.getMyInvoices({ status }),
  });
}
```

---

## Mobile Responsive Design

Ensure all pages work well on mobile:
- Use responsive tables (stack on mobile)
- Touch-friendly buttons
- Simplified layouts for small screens
- Mobile-optimized charts

---

## Implementation Priority

1. **Phase 1 (Essential)**:
   - My Commissions page
   - My Invoices list
   - Invoice details with PDF download

2. **Phase 2 (Enhanced)**:
   - Financial Overview dashboard
   - Payment instructions page
   - Notifications integration

3. **Phase 3 (Polish)**:
   - Charts and analytics
   - Advanced filtering
   - Export functionality

---

## Additional Features (Future)

- Push notifications for new invoices
- In-app payment integration (optional)
- Commission calculator tool
- Export statements
- Multi-language support
- WhatsApp/SMS notifications

---

**Next Steps**:
1. Set up API client
2. Create reusable components (badges, cards)
3. Build pages in priority order
4. Test with real API
5. Deploy to production

---

**Last Updated**: January 2026  
**Version**: 1.0.0
