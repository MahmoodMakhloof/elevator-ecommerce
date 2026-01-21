# Project Offer Commission - Quick Guide

## What It Does

Automatically adds a configurable commission percentage to supplier prices when generating project offers. The commission is hidden from traders and transparent to clients.

## Default Settings

- **Commission Rate**: 2.5% (0.025)
- **Applied To**: All project offers (RFQ/BOM system)
- **Visibility**: Hidden from traders, shown to clients

## Example

### Supplier Lists Item
- **Item**: Landing Door
- **Supplier Price**: 10,000 EGP
- **Stock**: 5 units

### Client Generates Offers
- **BOM Quantity**: 2 units
- **Platform Commission**: 2.5%
- **Unit Price (Client Sees)**: 10,250 EGP
- **Total Price (Client Sees)**: 20,500 EGP

### Breakdown
- Supplier receives: 20,000 EGP
- Platform commission: 500 EGP (hidden)
- Client pays: 20,500 EGP

## Admin Configuration

### View Current Settings

```bash
GET /api/v1/admin/settings/pricing
```

**Response:**
```json
{
  "platformCommissionRate": 0.025,
  "platformCommissionRatePercent": 2.5,
  "commissionRate": 0.03,
  "commissionMaxCap": 1000,
  "minimumMarginRate": 0.01
}
```

### Update Commission Rate

```bash
PATCH /api/v1/admin/settings/pricing
Content-Type: application/json

{
  "platformCommissionRate": 0.03
}
```

**Response:**
```json
{
  "platformCommissionRate": 0.03,
  "platformCommissionRatePercent": 3.0,
  "message": "Settings updated successfully"
}
```

### Validation Rules

- Rate must be between 0 and 1 (0% to 100%)
- Examples:
  - `0.025` = 2.5%
  - `0.03` = 3%
  - `0.05` = 5%

## How It Works

### 1. Client Creates Project
```
Client → Create Project → Add BOM Items → Confirm BOM
```

### 2. Generate Offers
```
Client → Click "Generate Offers"
↓
System fetches commission rate from settings
↓
For each supplier:
  - Fetch supplier price
  - Calculate: marked_up_price = supplier_price × (1 + commission_rate)
  - Store both prices internally
  - Show only marked-up price to client
↓
Rank offers by marked-up price
↓
Return offers to client
```

### 3. Client Views Offers
```
Offer #1: Supplier A - 20,500 EGP ✓ (Client sees this)
Offer #2: Supplier B - 25,600 EGP
Offer #3: Supplier C - 30,750 EGP
```

### 4. Supplier View (Trader Dashboard)
```
Supplier sees their original prices only:
- Landing Door: 10,000 EGP
- Machine: 50,000 EGP
(No markup visible)
```

## Key Features

✅ **Automatic**: Applied during offer generation
✅ **Configurable**: Admins can change rate anytime
✅ **Hidden**: Traders never see the markup
✅ **Fair**: Offers ranked by supplier prices for fair competition
✅ **Tracked**: Both prices stored for accounting

## Important Notes

1. **Not Retroactive**: Changing the rate doesn't affect existing offers
2. **Separate from Delivery Commission**: This is a pricing markup, not the commission accrued on delivery
3. **Per-Offer**: Applied when offers are generated, not when orders are created
4. **No Trader Impact**: Traders receive their original listed prices

## Testing Checklist

- [ ] Admin can view current commission rate
- [ ] Admin can update commission rate
- [ ] Offers show marked-up prices to clients
- [ ] Traders see only their original prices
- [ ] Offers are ranked correctly
- [ ] Commission is calculated accurately
- [ ] Both prices are stored in database

## API Endpoints

| Method | Endpoint | Description | Role |
|--------|----------|-------------|------|
| GET | `/api/v1/admin/settings/pricing` | Get pricing settings | Admin |
| PATCH | `/api/v1/admin/settings/pricing` | Update pricing settings | Admin |
| POST | `/api/v1/projects/:id/generate-offers` | Generate offers with commission | Client |
| GET | `/api/v1/projects/:id/offers` | View offers | Client |

## Database

**System Setting:**
```sql
SELECT * FROM system_settings 
WHERE key = 'platform_commission_rate';
```

**Result:**
```
key: platform_commission_rate
value: 0.025
category: pricing
label: Platform Commission Rate (Project Offers)
description: Commission percentage added to supplier prices...
```

## Troubleshooting

### Commission not applied?
- Check system setting exists: `SELECT * FROM system_settings WHERE key = 'platform_commission_rate'`
- Verify value is valid: between 0 and 1
- Regenerate offers after changing rate

### Wrong commission amount?
- Verify calculation: `marked_up = supplier_price × (1 + rate)`
- Example: 10,000 × 1.025 = 10,250
- Check if rate is in decimal form (0.025, not 2.5)

### Traders see markup?
- This is a bug - traders should only see their original prices
- Check API responses to trader endpoints
- Verify frontend doesn't display marked-up prices to traders

## Related Documentation

- [Full Implementation Guide](./PROJECT_OFFER_COMMISSION_IMPLEMENTATION.md)
- [Project Order Workflow](./PROJECT_ORDER_WORKFLOW.md)
- [Commission System](./docs/COMMISSION_SYSTEM.md)
