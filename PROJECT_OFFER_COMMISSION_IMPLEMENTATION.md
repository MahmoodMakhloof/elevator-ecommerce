# Project Offer Commission Implementation

## Overview
Added hidden platform commission markup to project offers. The commission is added to supplier prices before showing them to clients, while keeping the original supplier prices for internal tracking.

## Changes Made

### 1. Database Migration
**File**: `backend/prisma/migrations/20260121183548_add_platform_commission_rate_setting/migration.sql`

Added new system setting:
- **Key**: `platform_commission_rate`
- **Default Value**: `0.025` (2.5%)
- **Category**: `pricing`
- **Description**: Commission percentage added to supplier prices in project offers

### 2. Backend - Offers Service
**File**: `backend/src/projects/offers.service.ts`

Modified `generateOffers()` method to:
- Fetch platform commission rate from system settings (default 2.5%)
- Calculate marked-up prices: `markedUpPrice = supplierPrice * (1 + commissionRate)`
- Store both supplier price and marked-up price internally
- Show only marked-up prices to clients
- Compare supplier prices (not marked-up) when selecting cheapest option

**Key Changes**:
```typescript
// Fetch commission rate
const platformCommissionRate = commissionRateSetting 
  ? parseFloat(commissionRateSetting.value) 
  : 0.025; // Default 2.5%

// Calculate marked-up prices
const supplierUnitPrice = listing.supplierPrice;
const markedUpUnitPrice = supplierUnitPrice * (1 + platformCommissionRate);

// Store both prices
{
  unitPrice: markedUpUnitPrice,        // Shown to client
  supplierUnitPrice: supplierUnitPrice, // Internal tracking
  totalPrice: markedUpUnitPrice * quantity,
  supplierTotalPrice: supplierUnitPrice * quantity
}
```

### 3. Backend - Admin Service
**File**: `backend/src/admin/admin.service.ts`

Updated pricing settings endpoints:
- `getPricingSettings()`: Returns `platformCommissionRate` and `platformCommissionRatePercent`
- `updatePricingSettings()`: Accepts `platformCommissionRate` parameter with validation (0-1 range)

### 4. Backend - Admin Controller
**File**: `backend/src/admin/admin.controller.ts`

Updated DTO to accept `platformCommissionRate` parameter:
```typescript
@Body() dto: { 
  commissionRate?: number; 
  commissionMaxCap?: number; 
  minimumMarginRate?: number; 
  platformCommissionRate?: number 
}
```

### 5. Frontend - Admin API Client
**File**: `frontend-admin/lib/api/client.ts`

Updated `updateAdminPricingSettings()` to accept `platformCommissionRate` parameter.

### 6. Seed Data
**File**: `backend/prisma/seed.ts`

Added platform commission rate to system settings seed data.

## How It Works

### Offer Generation Flow

1. **Client confirms BOM** → Triggers offer generation
2. **System fetches commission rate** from `system_settings` table
3. **For each supplier listing**:
   - Original supplier price: `1000 EGP`
   - Platform commission (2.5%): `25 EGP`
   - Price shown to client: `1025 EGP`
4. **Offers are ranked** by marked-up total price (client-facing)
5. **Client sees only marked-up prices** in offers
6. **Supplier sees only their original prices** (no markup visible)

### Example Calculation

**Supplier Listing**:
- Item: Landing Door
- Supplier Price: `10,000 EGP`
- Quantity: 2

**With 2.5% Commission**:
- Unit Price (Client): `10,000 * 1.025 = 10,250 EGP`
- Total Price (Client): `10,250 * 2 = 20,500 EGP`
- Supplier receives: `10,000 * 2 = 20,000 EGP`
- Platform commission: `500 EGP` (hidden)

## Admin Configuration

Admins can configure the commission rate via:

**GET** `/api/v1/admin/settings/pricing`
```json
{
  "platformCommissionRate": 0.025,
  "platformCommissionRatePercent": 2.5
}
```

**PATCH** `/api/v1/admin/settings/pricing`
```json
{
  "platformCommissionRate": 0.03  // 3%
}
```

**Validation**: Rate must be between 0 and 1 (0% to 100%)

## Key Features

✅ **Hidden from Traders**: Suppliers never see the markup, only their original prices
✅ **Transparent to Clients**: Clients see final prices including commission
✅ **Configurable**: Admins can adjust the rate via system settings
✅ **Accurate Tracking**: Both prices stored for internal accounting
✅ **Fair Ranking**: Offers ranked by supplier prices to ensure fair competition

## Database Schema

No schema changes required. Uses existing `system_settings` table:

```sql
INSERT INTO system_settings (key, value, category, label, description)
VALUES (
  'platform_commission_rate',
  '0.025',
  'pricing',
  'Platform Commission Rate (Project Offers)',
  'Commission percentage added to supplier prices in project offers'
);
```

## Testing

To test the implementation:

1. **Set commission rate** (Admin):
   ```bash
   PATCH /api/v1/admin/settings/pricing
   { "platformCommissionRate": 0.025 }
   ```

2. **Create project with BOM** (Client)
3. **Confirm BOM** (Client)
4. **Generate offers** (Client):
   ```bash
   POST /api/v1/projects/{id}/generate-offers
   ```

5. **Verify prices**:
   - Client sees marked-up prices
   - Supplier prices stored internally
   - Commission = (Client Price - Supplier Price)

## Notes

- Commission is applied at offer generation time
- Changing the rate doesn't affect existing offers
- Commission is separate from delivery commission (which is tracked in `CommissionRecord`)
- This is a pricing markup, not the final commission accrued on delivery

## Related Files

- `backend/src/projects/offers.service.ts` - Offer generation logic
- `backend/src/admin/admin.service.ts` - Admin settings management
- `backend/prisma/seed.ts` - Default system settings
- `frontend-admin/lib/api/client.ts` - Admin API client

## Future Enhancements

- [ ] Add commission breakdown in admin offer view
- [ ] Track commission separately in ProjectOrder model
- [ ] Add commission reporting for project orders
- [ ] Allow per-trader commission rates for project offers
