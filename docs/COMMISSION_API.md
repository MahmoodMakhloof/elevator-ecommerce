# Commission System API Documentation

Complete API reference for the Commission System endpoints.

---

## Base URLs
- **Admin**: `/admin/commissions`
- **Trader**: `/trader/commissions`

## Authentication
All endpoints require JWT authentication via `Authorization: Bearer <token>` header.

---

## Admin Endpoints

### Commission Records

#### List All Commission Records
```
GET /admin/commissions/records
```

**Query Parameters**:
- `traderId` (UUID, optional): Filter by trader
- `status` (enum, optional): ACCRUED | INVOICED | PAID | WAIVED
- `startDate` (ISO8601, optional): Filter by accrual date >= startDate
- `endDate` (ISO8601, optional): Filter by accrual date <= endDate
- `page` (number, optional, default: 1): Page number
- `limit` (number, optional, default: 50): Results per page

**Response**:
```json
{
  "records": [
    {
      "id": "uuid",
      "subOrderId": "uuid",
      "traderId": "uuid",
      "orderId": "uuid",
      "commissionRate": 2.5,
      "baseAmount": 10000,
      "commissionAmount": 250,
      "status": "ACCRUED",
      "accruedAt": "2026-01-15T10:00:00Z",
      "invoicedAt": null,
      "paidAt": null,
      "notes": null,
      "trader": {
        "id": "uuid",
        "companyName": "ABC Traders",
        "companySlug": "abc-traders"
      },
      "subOrder": {
        "id": "uuid",
        "orderId": "uuid",
        "total": 10000,
        "deliveredAt": "2026-01-15T10:00:00Z"
      }
    }
  ],
  "total": 150,
  "page": 1,
  "limit": 50,
  "totalPages": 3
}
```

#### Get Commission Record
```
GET /admin/commissions/records/:id
```

**Response**: Single commission record object

#### Waive Commission
```
PATCH /admin/commissions/records/:id/waive
```

**Body**:
```json
{
  "reason": "Customer dispute resolved"
}
```

**Response**: Updated commission record

#### Get Trader Summary
```
GET /admin/commissions/traders/:traderId/summary
```

**Query Parameters**:
- `startDate` (ISO8601, optional)
- `endDate` (ISO8601, optional)

**Response**:
```json
{
  "totalAccrued": 5000,
  "totalInvoiced": 3000,
  "totalPaid": 2000,
  "totalWaived": 500,
  "countAccrued": 10,
  "countInvoiced": 6,
  "countPaid": 4,
  "countWaived": 1,
  "records": [...]
}
```

---

### Commission Invoices

#### List All Invoices
```
GET /admin/commissions/invoices
```

**Query Parameters**:
- `traderId` (UUID, optional)
- `status` (enum, optional): DRAFT | ISSUED | PAID | OVERDUE | CANCELLED
- `startDate` (ISO8601, optional)
- `endDate` (ISO8601, optional)
- `page` (number, optional)
- `limit` (number, optional)

**Response**:
```json
{
  "invoices": [
    {
      "id": "uuid",
      "invoiceNumber": "COMM-2026-0001",
      "traderId": "uuid",
      "periodStart": "2026-01-01T00:00:00Z",
      "periodEnd": "2026-01-31T23:59:59Z",
      "totalCommission": 1050,
      "status": "ISSUED",
      "issuedAt": "2026-02-01T00:00:00Z",
      "dueDate": "2026-03-03T00:00:00Z",
      "paidAt": null,
      "trader": {
        "id": "uuid",
        "companyName": "ABC Traders",
        "companySlug": "abc-traders"
      },
      "_count": {
        "commissionRecords": 5
      }
    }
  ],
  "total": 50,
  "page": 1,
  "limit": 50,
  "totalPages": 1
}
```

#### Get Invoice Details
```
GET /admin/commissions/invoices/:id
```

**Response**:
```json
{
  "id": "uuid",
  "invoiceNumber": "COMM-2026-0001",
  "traderId": "uuid",
  "periodStart": "2026-01-01T00:00:00Z",
  "periodEnd": "2026-01-31T23:59:59Z",
  "totalCommission": 1050,
  "subOrdersSummary": [
    {
      "subOrderId": "uuid",
      "orderId": "uuid",
      "baseAmount": 10000,
      "commissionRate": 2.5,
      "commissionAmount": 250,
      "deliveredAt": "2026-01-15T10:00:00Z"
    }
  ],
  "status": "ISSUED",
  "issuedAt": "2026-02-01T00:00:00Z",
  "dueDate": "2026-03-03T00:00:00Z",
  "paidAt": null,
  "pdfUrl": null,
  "notes": null,
  "trader": {
    "id": "uuid",
    "companyName": "ABC Traders",
    "companySlug": "abc-traders",
    "phone": "+20 123 456 7890",
    "address": "123 Street",
    "city": "Cairo"
  },
  "commissionRecords": [...]
}
```

#### Generate Invoices for Period
```
POST /admin/commissions/invoices/generate
```

**Body**:
```json
{
  "year": 2026,
  "month": 0
}
```
Note: `month` is 0-indexed (0 = January, 11 = December)

**Response**:
```json
[
  {
    "traderId": "uuid",
    "success": true,
    "invoiceId": "uuid"
  },
  {
    "traderId": "uuid",
    "success": false,
    "error": "No accrued commissions found"
  }
]
```

#### Mark Invoice Paid
```
PATCH /admin/commissions/invoices/:id/mark-paid
```

**Body**:
```json
{
  "paymentDate": "2026-02-10T10:00:00Z",
  "receiptUrl": "https://example.com/receipt.pdf"
}
```
Both fields are optional. If not provided, current timestamp is used.

**Response**: Updated invoice object

#### Cancel Invoice
```
PATCH /admin/commissions/invoices/:id/cancel
```

**Body**:
```json
{
  "reason": "Generated incorrectly"
}
```

**Response**: Updated invoice object

#### Export Invoice PDF
```
GET /admin/commissions/invoices/:id/pdf
```

**Response**:
```json
{
  "pdfUrl": "/api/invoices/:id/pdf"
}
```
Note: PDF generation is a placeholder. Implement using puppeteer or similar.

---

### Trader Ledgers

#### Get Trader Ledger
```
GET /admin/commissions/traders/:traderId/ledger
```

**Query Parameters**:
- `year` (number, optional): Specific year
- `month` (number, optional): Specific month (0-11)

If year/month provided: returns single ledger for that period.  
Otherwise: returns ledger history (last 12 months).

**Response (single)**:
```json
{
  "id": "uuid",
  "traderId": "uuid",
  "periodStart": "2026-01-01T00:00:00Z",
  "periodEnd": "2026-01-31T23:59:59Z",
  "periodLabel": "January 2026",
  "openingBalance": 500,
  "commissionAccrued": 1050,
  "commissionPaid": 800,
  "closingBalance": 750,
  "details": {
    "subOrderCount": 5,
    "invoiceIds": ["uuid"],
    "invoiceNumbers": ["COMM-2026-0001"],
    "calculatedAt": "2026-02-01T01:00:00Z"
  },
  "trader": {...}
}
```

**Response (history)**:
```json
[
  {ledger for month 1},
  {ledger for month 2},
  ...
]
```

#### Get Trader Balance
```
GET /admin/commissions/traders/:traderId/balance
```

**Response**:
```json
{
  "trader": {
    "id": "uuid",
    "companyName": "ABC Traders",
    "commissionBalance": 750
  },
  "currentBalance": 750,
  "lastLedgerPeriod": "January 2026",
  "lastLedgerClosingBalance": 750,
  "unpaidInvoices": [
    {
      "id": "uuid",
      "invoiceNumber": "COMM-2026-0001",
      "totalCommission": 750,
      "dueDate": "2026-03-03T00:00:00Z",
      "status": "ISSUED"
    }
  ],
  "totalUnpaid": 750
}
```

#### Recalculate All Ledgers for Trader
```
POST /admin/commissions/traders/:traderId/ledger/recalculate
```

Useful for fixing discrepancies. Recalculates all historical ledgers.

**Response**:
```json
[
  {
    "period": "January 2026",
    "success": true
  },
  {
    "period": "December 2025",
    "success": true
  }
]
```

#### Get Ledger Summary (All Traders)
```
GET /admin/commissions/ledger/summary?year=2026&month=0
```

**Response**:
```json
{
  "period": "January 2026",
  "periodStart": "2026-01-01T00:00:00Z",
  "periodEnd": "2026-01-31T23:59:59Z",
  "traderCount": 25,
  "totalCommissionAccrued": 50000,
  "totalCommissionPaid": 30000,
  "outstandingBalance": 20000,
  "ledgers": [
    {trader ledger 1},
    {trader ledger 2},
    ...
  ]
}
```

#### Generate All Ledgers for Month
```
POST /admin/commissions/ledger/generate
```

**Body**:
```json
{
  "year": 2026,
  "month": 0
}
```

**Response**: Array of generation results per trader

---

### Reports

#### Platform Commission Summary
```
GET /admin/commissions/reports/summary
```

**Query Parameters**:
- `startDate` (ISO8601, optional)
- `endDate` (ISO8601, optional)

**Response**:
```json
{
  "totalCommissions": 100000,
  "totalAccrued": 30000,
  "totalInvoiced": 40000,
  "totalPaid": 25000,
  "totalWaived": 5000,
  "recordCount": 500
}
```

---

## Trader Endpoints

### Commission Records

#### Get My Commission Records
```
GET /trader/commissions/records
```

**Query Parameters**:
- `startDate` (ISO8601, optional)
- `endDate` (ISO8601, optional)

**Response**: Same format as admin trader summary

#### Get Commission Record
```
GET /trader/commissions/records/:id
```

**Response**: Single commission record (only if owned by this trader)

---

### Commission Invoices

#### Get My Invoices
```
GET /trader/commissions/invoices
```

**Query Parameters**:
- `status` (enum, optional): DRAFT | ISSUED | PAID | OVERDUE | CANCELLED

**Response**: Array of invoices

#### Get Invoice Details
```
GET /trader/commissions/invoices/:id
```

**Response**: Full invoice details (only if owned by this trader)

#### Download Invoice PDF
```
GET /trader/commissions/invoices/:id/pdf
```

**Response**: PDF URL

---

### Ledger

#### Get My Ledger
```
GET /trader/commissions/ledger
```

**Query Parameters**:
- `year` (number, optional)
- `month` (number, optional, 0-11)
- `limit` (number, optional, default: 12)

**Response**: Ledger array or single ledger

#### Get My Balance
```
GET /trader/commissions/balance
```

**Response**: Same as admin balance endpoint but for authenticated trader

---

## Error Responses

### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": "Cannot transition from PENDING to DELIVERED",
  "error": "Bad Request"
}
```

### 401 Unauthorized
```json
{
  "statusCode": 401,
  "message": "Unauthorized"
}
```

### 403 Forbidden
```json
{
  "statusCode": 403,
  "message": "Forbidden resource",
  "error": "Forbidden"
}
```

### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "Commission record uuid not found",
  "error": "Not Found"
}
```

---

## Example Usage

### Admin: Generate Monthly Invoices

```bash
curl -X POST http://localhost:4422/admin/commissions/invoices/generate \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "year": 2026,
    "month": 0
  }'
```

### Admin: Mark Invoice Paid

```bash
curl -X PATCH http://localhost:4422/admin/commissions/invoices/:id/mark-paid \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "paymentDate": "2026-02-10T10:00:00Z",
    "receiptUrl": "https://example.com/receipt.pdf"
  }'
```

### Trader: View My Balance

```bash
curl -X GET http://localhost:4422/trader/commissions/balance \
  -H "Authorization: Bearer $TRADER_TOKEN"
```

### Trader: Get My Invoices

```bash
curl -X GET "http://localhost:4422/trader/commissions/invoices?status=ISSUED" \
  -H "Authorization: Bearer $TRADER_TOKEN"
```

---

## Rate Limiting

No rate limiting currently implemented. Consider adding for production:
- 100 requests per minute per IP
- 1000 requests per hour per authenticated user

---

## Changelog

### Version 1.0.0 (January 2026)
- Initial API release
- Admin and trader endpoints
- Commission tracking and invoicing
- Ledger system

---

**Last Updated**: January 2026  
**Version**: 1.0.0
