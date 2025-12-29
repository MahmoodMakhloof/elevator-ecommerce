# System Settings Analysis & Cleanup Plan

## 📊 Current Settings Status

### ✅ Settings Currently USED in Code:
1. **commission_rate** - Used in `PricingEngineService.getCommissionConfig()`
2. **commission_max_cap_egp** - Used in `PricingEngineService.getCommissionConfig()`
3. **supplier_accept_timeout_minutes** - Used in `SupplierAssignService.assignSupplier()` and `OrdersService.createAssignmentsForOrder()`
4. **order_assignment_mode** - Used in `OrdersService.create()` and `OrdersService.createAssignmentsForOrder()`

### ❌ Settings NOT USED (Hardcoded values instead):
1. **min_order_amount** - Not validated anywhere, orders can be any amount
2. **deposit_percentage** - Not used, deposit calculation is hardcoded in `DepositService.calculateDepositRequirement()` (20% for large, 15% for medium, 0% for small)
3. **tax_rate** - Not applied to orders or invoices
4. **shipping_fee_default** - Shipping cost comes from DTO, not from settings
5. **free_shipping_threshold** - Not implemented, free shipping logic missing
6. **platform_name** - Not used in invoices, emails, or frontend
7. **support_email** - Not used anywhere
8. **support_phone** - Not used anywhere
9. **max_listings_per_trader** - Not validated when traders create listings

### 🔍 Missing Critical Settings:
1. **deposit_expiry_hours** - Hardcoded to 48 hours in `DepositService.createDeposit()`
2. **deposit_large_order_threshold** - Hardcoded to 100,000 EGP
3. **deposit_large_order_percentage** - Hardcoded to 20%
4. **deposit_medium_order_threshold_min** - Hardcoded to 20,000 EGP
5. **deposit_medium_order_threshold_max** - Hardcoded to 100,000 EGP
6. **deposit_medium_order_percentage** - Hardcoded to 15%
7. **trusted_user_months** - Hardcoded to 6 months for trusted users

## 🎯 Recommendations

### Option 1: Remove Unused Settings (Recommended for MVP)
Remove settings that aren't needed for current business logic:
- min_order_amount (unless we want to enforce minimum)
- deposit_percentage (deposit logic is more complex, uses thresholds)
- tax_rate (if not implementing VAT/tax)
- shipping_fee_default (shipping comes from supplier or manual entry)
- free_shipping_threshold (if not implementing)
- platform_name, support_email, support_phone (if not using in UI)
- max_listings_per_trader (if not enforcing limits)

### Option 2: Implement Missing Critical Settings
Make deposit configuration configurable:
- deposit_expiry_hours (currently 48)
- deposit_large_order_threshold (currently 100,000)
- deposit_large_order_percentage (currently 20%)
- deposit_medium_order_threshold_min (currently 20,000)
- deposit_medium_order_threshold_max (currently 100,000)
- deposit_medium_order_percentage (currently 15%)
- trusted_user_months (currently 6)

### Option 3: Hybrid Approach (Recommended)
1. **Remove** truly unused settings (platform_name, support_email, support_phone if not in UI)
2. **Implement** critical deposit settings (make deposit logic configurable)
3. **Keep** settings that might be used soon (min_order_amount, max_listings_per_trader, tax_rate)

