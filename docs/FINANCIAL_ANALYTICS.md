# Payment Analytics Dashboard - Implementation Guide

> **Reorg phase 1 (2026-12):** Montra-managed project awarding (supplier offers, Montra quotations, project orders), manual quote requests, the per-item supplier assignment (`OrderAssignment`), pricing rules and the Paymob card gateway were removed; their tables are archived as `archive_*` (see [ARCHIVE.md](ARCHIVE.md)). Passages below about those systems are historical.

## Overview

A comprehensive payment analytics dashboard for the admin panel that provides real-time insights into:

- Payment performance metrics
- Deposit conversion rates
- Payment retry statistics
- Revenue trends
- Payment method performance
- Recent payment failures

## Features

### 📊 Key Metrics

#### 1. **Overview Metrics**

- Total Revenue (from successful payments)
- Overall Success Rate
- Deposit Conversion Rate
- Retry Success Rate

#### 2. **Deposit Analytics**

- Total deposits required vs. paid
- Deposit expiry tracking
- Average deposit amount
- Total deposit revenue
- Pending deposits count

#### 3. **Retry Analytics**

- Total retry attempts
- Successful vs. failed retries
- Average retries per order
- Orders requiring retry
- Retry conversion rates

#### 4. **Trend Analysis**

- Daily payment trends (line chart)
- Success vs. failure trends (bar chart)
- Revenue progression over time
- Configurable time ranges (7, 14, 30, 60, 90 days)

#### 5. **Payment Methods**

- Performance by payment method
- Success rates per method
- Total revenue per method
- Transaction counts

#### 6. **Recent Failures**

- Last 10 failed payments
- Error messages
- Customer information
- Order numbers
- Failure timestamps

---

## Implementation Details

### Backend

#### API Endpoint

```
GET /api/v1/payments/analytics?days=30
```

**Query Parameters:**

- `days` (optional): Number of days to analyze (default: 30)

**Response Structure:**

```typescript
{
  overview: {
    totalPayments: number;
    successfulPayments: number;
    failedPayments: number;
    pendingPayments: number;
    totalRevenue: number;
    successRate: number; // percentage
  },
  deposits: {
    totalDepositsRequired: number;
    depositsPaid: number;
    depositsExpired: number;
    depositsPending: number;
    depositConversionRate: number; // percentage
    averageDepositAmount: number;
    totalDepositRevenue: number;
  },
  retries: {
    totalRetries: number;
    successfulRetries: number;
    failedRetries: number;
    retrySuccessRate: number; // percentage
    averageRetriesPerOrder: number;
    ordersRequiringRetry: number;
  },
  trends: [{
    date: string; // ISO date
    payments: number;
    successfulPayments: number;
    failedPayments: number;
    revenue: number;
  }],
  paymentMethods: [{
    method: string;
    count: number;
    successRate: number; // percentage
    totalAmount: number;
  }],
  recentFailures: [{
    id: string;
    orderId: string;
    amount: number;
    errorMessage: string;
    createdAt: string; // ISO date
    orderNumber: string;
    customerEmail: string;
  }]
}
```

#### Service Method

**File:** `backend/src/payments/payments.service.ts`

```typescript
async getPaymentAnalytics(params?: {
  startDate?: Date;
  endDate?: Date;
  days?: number;
})
```

**Logic:**

1. Fetches all payments and deposits in date range
2. Calculates success rates and conversion metrics
3. Groups payments by order to identify retries
4. Aggregates daily trends
5. Analyzes payment method performance
6. Collects recent failures with customer details

#### Controller Method

**File:** `backend/src/payments/payments.controller.ts`

```typescript
@Get("analytics")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
async getAnalytics(@Query() query: { days?: string })
```

**Security:** Requires JWT authentication (admin only recommended)

---

### Frontend

#### Page Location

```
/dashboard/payments/analytics
```

**File:** `frontend-admin/app/dashboard/payments/analytics/page.tsx`

#### Components Used

- **shadcn/ui:** Card, Badge, Select
- **recharts:** LineChart, BarChart for visualizations
- **lucide-react:** Icons for visual indicators

#### Features

##### 1. **Time Range Selector**

```tsx
<Select value={timeRange} onValueChange={setTimeRange}>
  <SelectItem value="7">Last 7 days</SelectItem>
  <SelectItem value="14">Last 14 days</SelectItem>
  <SelectItem value="30">Last 30 days</SelectItem>
  <SelectItem value="60">Last 60 days</SelectItem>
  <SelectItem value="90">Last 90 days</SelectItem>
</Select>
```

##### 2. **Metric Cards**

- Large, prominent display
- Color-coded icons
- Trend indicators (up/down arrows)
- Contextual information

##### 3. **Interactive Charts**

- Responsive design (adapts to screen size)
- Tooltips on hover
- Legend for clarity
- Date formatting

##### 4. **Status Breakdown**

- Color-coded badges:
  - Green: Successful
  - Red: Failed
  - Yellow: Pending

##### 5. **Payment Methods Table**

- Visual indicators (colored dots)
- Success rate per method
- Total revenue per method

##### 6. **Failure Alerts**

- Red-bordered cards for visibility
- Full error messages
- Customer contact information
- Quick access to order details

---

## Usage Guide

### Accessing the Dashboard

1. **Login as Admin**

   ```
   Navigate to: http://localhost:3002/login
   Use admin credentials
   ```

2. **Go to Payment Analytics**

   ```
   Sidebar → Payments → Analytics
   Or direct URL: /dashboard/payments/analytics
   ```

3. **Select Time Range**
   - Default: Last 30 days
   - Change dropdown to view different periods

### Interpreting Metrics

#### Success Rate

- **80%+**: Excellent performance
- **60-79%**: Good, monitor for issues
- **Below 60%**: Investigation needed

#### Deposit Conversion

- **90%+**: Excellent (most customers completing deposits)
- **70-89%**: Good
- **Below 70%**: Review deposit amounts/expiry times

#### Retry Success Rate

- **70%+**: Customers successfully recovering from failed payments
- **Below 70%**: May indicate payment gateway issues

#### Average Retries per Order

- **1-2**: Normal (some payment friction)
- **3+**: High friction, investigate payment flow

---

## Monitoring & Alerts

### Key Indicators to Watch

#### 1. **Sudden Success Rate Drop**

- **Alert if:** Success rate drops >10% compared to previous period
- **Possible causes:**
  - Payment gateway issues
  - Invalid billing data requirements
  - Network connectivity problems
- **Action:** Check Paymob dashboard, review error logs

#### 2. **High Retry Rates**

- **Alert if:** Average retries > 2.5 per order
- **Possible causes:**
  - Confusing checkout flow
  - Payment form errors
  - Card validation issues
- **Action:** Review user journey, test payment flow

#### 3. **Low Deposit Conversion**

- **Alert if:** Conversion < 75%
- **Possible causes:**
  - Deposit amount too high
  - Expiry period too short
  - Lack of payment reminders
- **Action:** Adjust deposit rules, implement reminders

#### 4. **Increasing Failure Patterns**

- **Alert if:** Same error repeats >5 times
- **Possible causes:**
  - Specific payment method issues
  - Integration configuration error
- **Action:** Check "Recent Failures" section, contact Paymob support

---

## Database Queries

### Custom Analytics Queries

#### Payment Success Rate (Last 30 Days)

```sql
SELECT
  COUNT(CASE WHEN status = 'SUCCESS' THEN 1 END) * 100.0 / COUNT(*) as success_rate,
  COUNT(*) as total_payments,
  SUM(CASE WHEN status = 'SUCCESS' THEN amount ELSE 0 END) as total_revenue
FROM payments
WHERE createdAt > DATE_SUB(NOW(), INTERVAL 30 DAY);
```

#### Deposit Conversion by Customer Segment

```sql
SELECT
  CASE
    WHEN u.createdAt > DATE_SUB(NOW(), INTERVAL 6 MONTH) THEN 'New Customer'
    ELSE 'Trusted Customer'
  END as segment,
  COUNT(CASE WHEN d.status = 'PAID' THEN 1 END) * 100.0 / COUNT(*) as conversion_rate,
  AVG(d.amount) as avg_deposit
FROM deposits d
JOIN orders o ON d.orderId = o.id
JOIN users u ON o.userId = u.id
WHERE d.createdAt > DATE_SUB(NOW(), INTERVAL 30 DAY)
GROUP BY segment;
```

#### Orders Requiring Multiple Retries

```sql
SELECT
  o.id,
  o.orderNumber,
  u.email,
  COUNT(p.id) as retry_count,
  MAX(p.status) as final_status
FROM orders o
JOIN payments p ON p.orderId = o.id
JOIN users u ON o.userId = u.id
WHERE p.createdAt > DATE_SUB(NOW(), INTERVAL 30 DAY)
GROUP BY o.id, o.orderNumber, u.email
HAVING COUNT(p.id) > 2
ORDER BY retry_count DESC;
```

---

## Performance Optimization

### Backend Optimizations

1. **Database Indexing**

   ```sql
   CREATE INDEX idx_payments_created_status ON payments(createdAt, status);
   CREATE INDEX idx_deposits_created_status ON deposits(createdAt, status);
   CREATE INDEX idx_payments_order_created ON payments(orderId, createdAt);
   ```

2. **Query Optimization**

   - Use date range filters effectively
   - Limit result sets (e.g., top 10 failures)
   - Aggregate in database rather than application

3. **Caching** (Future Enhancement)
   ```typescript
   // Cache analytics for 5 minutes
   @CacheKey('payment-analytics')
   @CacheTTL(300)
   async getPaymentAnalytics()
   ```

### Frontend Optimizations

1. **Data Loading**

   - Show skeleton loaders during fetch
   - Debounce time range changes
   - Lazy load charts

2. **Chart Rendering**
   - Use ResponsiveContainer for adaptability
   - Limit data points (max 90 days)
   - Memoize chart data transformations

---

## Future Enhancements

### Short-term (1-2 weeks)

1. **Export Functionality**

   - CSV export of analytics data
   - PDF report generation
   - Email scheduled reports

2. **Comparison Views**

   - Compare current period vs. previous period
   - Year-over-year comparisons
   - Benchmark against targets

3. **Drill-down Capabilities**
   - Click on chart to see detailed transactions
   - Filter by payment method
   - Filter by customer segment

### Medium-term (1-2 months)

1. **Real-time Alerts**

   - Email notifications for critical metrics
   - Slack/Discord integration
   - SMS alerts for payment gateway downtime

2. **Predictive Analytics**

   - Forecast revenue based on trends
   - Predict deposit conversion rates
   - Identify at-risk payments

3. **Customer Insights**
   - Payment behavior analysis
   - Customer lifetime value
   - Cohort analysis

### Long-term (3+ months)

1. **Advanced Reporting**

   - Custom report builder
   - Scheduled automated reports
   - Multi-currency support

2. **AI-Powered Insights**

   - Anomaly detection
   - Root cause analysis
   - Automated recommendations

3. **Integration**
   - Connect to BI tools (Tableau, PowerBI)
   - API for third-party analytics
   - Webhook notifications

---

## Testing

### Manual Testing Checklist

- [ ] Dashboard loads without errors
- [ ] All metric cards display correct values
- [ ] Time range selector updates data
- [ ] Charts render properly
- [ ] Recent failures section shows actual failures
- [ ] Payment methods section appears (if data exists)
- [ ] No console errors
- [ ] Responsive design works on mobile
- [ ] Loading states appear during data fetch

### Test Data Generation

```bash
# Backend test to verify analytics calculation
cd backend
npm run test -- payments.service.spec.ts

# Generate sample payment data
npm run seed:payments  # (if seed script exists)
```

### API Testing

```bash
# Test analytics endpoint
curl -H "Authorization: Bearer <admin_token>" \
  "http://localhost:4422/api/v1/payments/analytics?days=30" | jq

# Expected output:
# {
#   "overview": { ... },
#   "deposits": { ... },
#   "retries": { ... },
#   "trends": [ ... ],
#   "paymentMethods": [ ... ],
#   "recentFailures": [ ... ]
# }
```

---

## Troubleshooting

### Issue: No data showing

**Check:**

1. Are there payments in the selected time range?
2. Is the API endpoint returning data? (check Network tab)
3. Are there any console errors?

**Solution:**

```typescript
// Add logging to frontend
console.log("Analytics data:", analytics);

// Add logging to backend
this.logger.log(`Analytics query: ${JSON.stringify(params)}`);
```

### Issue: Charts not rendering

**Check:**

1. Is recharts installed? `npm list recharts`
2. Are chart dimensions correct?
3. Is data in the correct format?

**Solution:**

```bash
# Install recharts if missing
cd frontend-admin
npm install recharts
```

### Issue: Slow loading

**Check:**

1. Date range (larger ranges = slower)
2. Number of payments in database
3. Database indexes

**Solution:**

```sql
-- Add indexes (if missing)
CREATE INDEX idx_payments_analytics ON payments(createdAt, status, paymentType);
```

---

## Security Considerations

1. **Authorization**

   - Only admin users should access analytics
   - Implement role-based access control
   - Log analytics access for audit

2. **Data Privacy**

   - Mask sensitive customer data
   - Aggregate personal information
   - Comply with data protection regulations

3. **Rate Limiting**
   - Limit analytics API calls
   - Prevent abuse
   - Cache results

---

## Deployment

### Backend Deployment

1. **Ensure environment variables are set**

   ```bash
   DATABASE_URL=mysql://...
   JWT_SECRET=your_secret
   ```

2. **Deploy updated service**

   ```bash
   cd backend
   npm run build
   npm run start:prod
   ```

3. **Verify endpoint**
   ```bash
   curl -H "Authorization: Bearer <token>" \
     https://your-api.com/api/v1/payments/analytics
   ```

### Frontend Deployment

1. **Build optimized version**

   ```bash
   cd frontend-admin
   npm run build
   ```

2. **Deploy to hosting**

   ```bash
   # Vercel, Netlify, or your hosting platform
   npm run deploy
   ```

3. **Verify page loads**
   ```
   Visit: https://your-admin.com/dashboard/payments/analytics
   ```

---

## API Reference

### GET /api/v1/payments/analytics

**Headers:**

```
Authorization: Bearer <jwt_token>
```

**Query Parameters:**
| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| days | number | No | 30 | Number of days to analyze |

**Response:** 200 OK

```json
{
  "overview": {
    "totalPayments": 156,
    "successfulPayments": 132,
    "failedPayments": 18,
    "pendingPayments": 6,
    "totalRevenue": 458000,
    "successRate": 84.6
  },
  "deposits": {
    "totalDepositsRequired": 45,
    "depositsPaid": 38,
    "depositsExpired": 3,
    "depositsPending": 4,
    "depositConversionRate": 84.4,
    "averageDepositAmount": 3200,
    "totalDepositRevenue": 121600
  },
  "retries": {
    "totalRetries": 24,
    "successfulRetries": 18,
    "failedRetries": 6,
    "retrySuccessRate": 75.0,
    "averageRetriesPerOrder": 1.5,
    "ordersRequiringRetry": 16
  },
  "trends": [...],
  "paymentMethods": [...],
  "recentFailures": [...]
}
```

**Error Responses:**

- `401 Unauthorized`: Missing or invalid token
- `500 Internal Server Error`: Database error

---

## Changelog

### Version 1.0 (November 29, 2025)

- ✅ Initial implementation
- ✅ Overview metrics (revenue, success rate, conversions)
- ✅ Deposit analytics
- ✅ Retry analytics
- ✅ Trend charts (revenue, status)
- ✅ Payment method performance
- ✅ Recent failures tracking
- ✅ Time range selector (7-90 days)
- ✅ Responsive design
- ✅ Loading states

### Planned for Version 1.1

- [ ] Export to CSV/PDF
- [ ] Period comparisons
- [ ] Drill-down capabilities
- [ ] Email alerts for critical metrics

---

**Implementation Date:** November 29, 2025  
**Status:** ✅ Complete & Ready for Use  
**Next Review:** After 1 week of production use
