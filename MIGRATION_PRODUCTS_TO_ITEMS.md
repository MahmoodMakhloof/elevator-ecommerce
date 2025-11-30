# Migration Plan: Products → Items + Supplier Listings

## Overview

Remove the legacy **Products** system and fully transition to **Items + Supplier Listings** model with smart commission-based pricing.

## Business Model

- **Admin** manages the catalog (Items) - standardized product database
- **Traders/Suppliers** create listings for items with price ranges (min/max) and stock
- **Platform** earns commission: **3% of supplier price, capped at 1000 EGP per unit** (configurable)
- **Clients** see aggregated pricing from all suppliers (best price + total stock)

## Commission Formula (Smart Pricing)

```
Commission per unit = min(supplier_price * 0.03, max_commission_cap)
Final Display Price = supplier_price + commission
Admin Margin = commission * quantity
```

Where:

- Default commission rate: **3%**
- Default max commission cap: **1000 EGP** per unit
- Both values configurable by admin via PricingRule

Example:

- Supplier price: 5,000 EGP → Commission: 150 EGP (3%)
- Supplier price: 50,000 EGP → Commission: 1,000 EGP (capped, not 1,500)

---

## Phase 1: Database Schema Updates ✓ (Already Complete)

- ✅ Item model exists
- ✅ SupplierListing model exists
- ✅ PricingRule model exists for configuration
- ✅ OrderItem supports both productId and itemId

---

## Phase 2: Add Commission Configuration

### 2.1 Create System Settings Model

Add to `schema.prisma`:

```prisma
model SystemSetting {
  id        String   @id @default(uuid())
  key       String   @unique
  value     String   @db.Text // JSON string
  category  String   // e.g., "pricing", "general", "payment"
  updatedBy String?  // Admin user ID
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([category])
  @@map("system_settings")
}
```

Default settings to seed:

```json
{
  "key": "commission_rate",
  "value": "0.03",
  "category": "pricing"
}
{
  "key": "commission_max_cap_egp",
  "value": "1000",
  "category": "pricing"
}
```

---

## Phase 3: Update Pricing Engine

### 3.1 New Commission-Based Pricing Algorithm

Update `pricing-engine.service.ts`:

```typescript
private async getCommissionConfig(): Promise<{rate: number, maxCap: number}> {
  const rateConfig = await this.prisma.systemSetting.findUnique({
    where: { key: 'commission_rate' }
  });
  const capConfig = await this.prisma.systemSetting.findUnique({
    where: { key: 'commission_max_cap_egp' }
  });

  return {
    rate: rateConfig ? parseFloat(rateConfig.value) : 0.03,
    maxCap: capConfig ? parseFloat(capConfig.value) : 1000
  };
}

private async applyCommissionPricing(
  supplierPrice: number,
  context: PricingContext
): Promise<{finalPrice: number, commission: number}> {
  const config = await this.getCommissionConfig();

  // Calculate commission: min(price * rate, max_cap)
  const commission = Math.min(
    supplierPrice * config.rate,
    config.maxCap
  );

  const finalPrice = supplierPrice + commission;

  return {
    finalPrice: Math.round(finalPrice * 100) / 100,
    commission: Math.round(commission * 100) / 100
  };
}
```

---

## Phase 4: Remove Products Module

### 4.1 Backend Files to Remove/Update

- ❌ DELETE: `src/products/` (entire folder)
- ❌ REMOVE from `app.module.ts`: ProductsModule import
- ✅ UPDATE: `src/orders/orders.service.ts` - remove productId logic, keep only itemId
- ✅ UPDATE: `src/reviews/reviews.service.ts` - remove productId, use itemId
- ✅ UPDATE: `src/favorites/favorites.service.ts` - remove productId support
- ✅ UPDATE: `src/activity-logs/` - remove PRODUCT\_\* activity types

### 4.2 Database Migration

```sql
-- After ensuring all orders reference items, not products:
ALTER TABLE products ADD COLUMN deprecated BOOLEAN DEFAULT false;
UPDATE products SET deprecated = true;
-- Do NOT drop immediately - keep for historical reference
-- DROP TABLE product_images;
-- DROP TABLE products;
```

### 4.3 Frontend Files to Remove

**frontend-client:**

- ❌ Remove `/products/[id]` route (replace with `/items/[id]`)
- ✅ Update cart to use itemId only
- ✅ Update favorites to use itemId

**frontend-trader:**

- ❌ DELETE: `/dashboard/products/` routes
- ✅ Keep only: `/dashboard/listings/` (supplier listings)

**frontend-admin:**

- ❌ DELETE: `/dashboard/products/` routes
- ✅ Keep only: `/dashboard/items/` (catalog management)

---

## Phase 5: Frontend-Client Display Logic

### 5.1 Items Listing Page

Show items with aggregated data:

```typescript
interface ItemDisplay {
  id: string;
  name: string;
  nameAr?: string;
  category: Category;
  images: string[];
  finalPrice: number; // From pricing engine
  originalPrice?: number; // Optional: show supplier min for comparison
  totalStock: number; // Sum of all supplier stocks
  lowestLeadTime: number; // Best delivery time
  isAvailable: boolean; // totalStock > 0
}
```

API endpoint: `GET /api/v1/items?available=true`

- Calls pricing engine for each item
- Returns aggregated view

---

## Phase 6: Admin Dashboard Updates

### 6.1 Commission Settings Page

`/dashboard/settings/pricing`

Features:

- Edit commission rate (%)
- Edit max commission cap (EGP)
- View calculated examples
- History of changes

---

## Implementation Order

1. ✅ Phase 1: Already complete
2. ⚙️ Phase 2: Add SystemSetting model + seed defaults
3. ⚙️ Phase 3: Update pricing engine with commission logic
4. ⚙️ Phase 4: Remove products module (backend first)
5. ⚙️ Phase 5: Update frontend-client to show items
6. ⚙️ Phase 6: Add admin commission config UI

---

## Testing Checklist

- [ ] Pricing engine calculates commission correctly
- [ ] Commission caps at max limit
- [ ] Admin can update commission settings
- [ ] Items display with aggregated stock
- [ ] Orders work with itemId only
- [ ] Cart/checkout uses items
- [ ] Trader listings work correctly
- [ ] No product references remain in code

---

## Rollback Plan

If issues occur:

1. Keep products table deprecated but not dropped
2. Pricing engine can fall back to old logic
3. OrderItems still support both productId and itemId
