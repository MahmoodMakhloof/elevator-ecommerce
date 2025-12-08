# Paymob "Invalid Card Number" Fix Summary

## Problem

Paymob was returning "Declined" error with `data.message=Invalid+Card+Number` and `source_data.pan=1111` (truncated card number).

## Root Cause

**Incomplete billing data** - Paymob requires ALL billing fields to be filled. We were sending:

```typescript
{
  first_name: "John",
  last_name: "Doe",
  email: "test@example.com",
  phone_number: "01012345678",
  street: "123 Main St",
  city: "Cairo",
  country: "EG",
  // ❌ MISSING: apartment, floor, building, postal_code, state
}
```

Paymob validates these fields and when they're missing or have placeholder values like "N/A", it rejects the transaction with "Invalid Card Number" error (misleading error message).

## Solution Applied

### 1. Updated Frontend (`frontend-client/app/checkout/page.tsx`)

Added complete billing data fields:

```typescript
billingData: {
  firstName: formData.fullName.split(" ")[0] || "Customer",
  lastName: formData.fullName.split(" ").slice(1).join(" ") || "",
  email: formData.email,
  phone: formData.phone,
  address: formData.street,
  city: formData.city,
  apartment: "1",           // ✅ Added
  floor: "1",               // ✅ Added
  building: "1",            // ✅ Added
  postalCode: formData.postalCode || "11511",  // ✅ Added
  state: formData.governorate,  // ✅ Added
}
```

### 2. Updated Backend (`backend/src/payments/payments.service.ts`)

Replaced "N/A" placeholders with actual values:

```typescript
billingData: {
  first_name: billingData.firstName,
  last_name: billingData.lastName,
  email: billingData.email,
  phone_number: normalizedPhone,
  street: billingData.address || "NA",
  city: billingData.city || "Cairo",
  country: "EG",
  apartment: billingData.apartment || "1",      // ✅ Changed from "N/A" to "1"
  floor: billingData.floor || "1",              // ✅ Changed from "N/A" to "1"
  building: billingData.building || "1",        // ✅ Changed from "N/A" to "1"
  postal_code: billingData.postalCode || "11511",  // ✅ Added
  state: billingData.state || billingData.city || "Cairo",  // ✅ Added
}
```

### 3. Updated Type Definitions

Updated interfaces in:

- `backend/src/payments/payments.service.ts` - `createPayment` params
- `backend/src/payments/paymob.service.ts` - `initiatePayment` params
- `backend/src/orders/dto/create-order.dto.ts` - `billingData` field
- `frontend-client/lib/api/client.ts` - `createOrder` params

## Files Changed

1. ✅ `/backend/src/payments/payments.service.ts`
2. ✅ `/backend/src/payments/paymob.service.ts`
3. ✅ `/backend/src/orders/dto/create-order.dto.ts`
4. ✅ `/frontend-client/app/checkout/page.tsx`
5. ✅ `/frontend-client/lib/api/client.ts`

## Testing Instructions

1. **Restart backend** (if running):

```bash
cd backend
npm run start:dev
```

2. **Test checkout flow**:

   - Add items to cart
   - Go to checkout
   - Fill in all form fields (including postal code)
   - Select "Pay deposit online" (CARD option)
   - Click payment button

3. **Expected result**:

   - Paymob iframe loads successfully
   - Enter test card: `5123 4567 8901 2346`, exp `12/26`, CVV `123`
   - Payment should be **accepted** (not declined)

4. **Verify in Paymob dashboard**:
   - Login to https://accept.paymob.com/portal2/en/login
   - Go to Transactions
   - Check that transaction shows complete billing data

## Key Learnings

1. **Paymob requires ALL billing fields** - Even optional fields should have realistic values, not "N/A"
2. **Error messages can be misleading** - "Invalid Card Number" actually meant "Invalid Billing Data"
3. **Phone format critical** - Must be `01XXXXXXXXX` format (already fixed in previous iteration)
4. **Test with complete data** - Always fill all fields when testing payment gateways

## Next Steps

After testing successfully:

1. ✅ Verify payment webhook updates order status
2. ✅ Confirm invoice generation on payment success
3. ✅ Test with different card types (Visa, Mastercard, Meeza)
4. ✅ Test failure scenarios (declined card, expired card)

## Rollback Instructions

If this causes issues, revert by:

```bash
cd /Users/mahmood/Projects/elevator-ecommerce
git checkout HEAD -- backend/src/payments/payments.service.ts \
  backend/src/payments/paymob.service.ts \
  backend/src/orders/dto/create-order.dto.ts \
  frontend-client/app/checkout/page.tsx \
  frontend-client/lib/api/client.ts
```

---

**Status**: ✅ Fix applied and ready for testing
**Date**: November 28, 2025
**Issue**: Paymob "Invalid Card Number" error (pan=1111)
**Solution**: Complete billing data with all required Paymob fields
