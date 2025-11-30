# Paymob "Declined" Error Troubleshooting Guide

## Current Status

- ✅ **FIXED**: Billing data was incomplete - missing apartment, floor, building, postal_code fields
- ✅ All required Paymob fields now included in checkout flow

## Most Likely Causes

### 1. Integration ID / Iframe ID Mismatch ⭐ **CHECK THIS FIRST**

**Current Config:**

- `PAYMOB_INTEGRATION_ID=3231923`
- `PAYMOB_IFRAME_ID=715474`

**Verify in Paymob Dashboard:**

1. Login to https://accept.paymob.com/portal2/en/login
2. Go to **Settings → Integrations**
3. Find integration with ID `3231923`
4. Verify this integration has iframe `715474` listed
5. **Critical**: Both IDs must belong to the same integration

**Fix if mismatch:**

```bash
# Update .env with matching IDs
PAYMOB_INTEGRATION_ID=<your-integration-id>
PAYMOB_IFRAME_ID=<iframe-id-from-same-integration>
```

### 2. Wrong Integration Type

**Required for card payments:** Integration must be type **"Card (Visa/MasterCard)"**

**Check in Paymob Dashboard:**

1. Settings → Integrations
2. Integration ID `3231923` should show type: `Card`
3. NOT `Wallet`, `Kiosk`, or `Cash Collection`

**If wrong type:**

- Create new Card integration in Paymob dashboard
- Use its Integration ID and Iframe ID in `.env`

### 3. Test Mode Not Activated

**Verify test mode status:**

1. Paymob Dashboard → Settings → Account Settings
2. Check if **"Test Mode"** is enabled
3. Ensure integration `3231923` is visible in test mode

## Diagnostic Steps

### Step 1: Run Backend Diagnostic

This will test the full Paymob flow and show exact errors:

```bash
# Start backend if not running
cd /Users/mahmood/Projects/elevator-ecommerce/backend
npm run start:dev

# In another terminal, run diagnostic (replace <token> with admin JWT token)
curl -H 'Authorization: Bearer <admin-token>' \
  http://localhost:4422/api/v1/payments/paymob-diagnose | jq
```

**Expected success response:**

```json
{
  "success": true,
  "config": {
    "integrationId": "3231923",
    "iframeId": "715474"
  },
  "authToken": "eyJ...",
  "orderId": 123456,
  "paymentKey": "ZXlK..."
}
```

**Error response will show:**

```json
{
  "success": false,
  "error": {
    "message": "...",
    "response": {
      "status": 400,
      "data": {
        // Paymob's exact error details
      }
    }
  }
}
```

### Step 2: Check Health Endpoint

Quick sanity check:

```bash
curl -H 'Authorization: Bearer <token>' \
  http://localhost:4422/api/v1/payments/paymob-health | jq
```

Should return `{ "status": "ok", "message": "Paymob credentials configured" }`

### Step 3: Test with Official Paymob Test Card

Use exactly these details:

```
Card Number: 5123 4567 8901 2346
Expiry: 12/26
CVV: 123
Cardholder Name: Test User
```

**Billing data (minimal required):**

```json
{
  "first_name": "Test",
  "last_name": "User",
  "email": "test@example.com",
  "phone_number": "01012345678", // Must be 01XXXXXXXXX format
  "city": "Cairo",
  "country": "EG",
  "street": "Test Street",
  "building": "1",
  "floor": "1",
  "apartment": "1"
}
```

### Step 4: Check Backend Logs

When payment fails, backend now logs detailed error:

```bash
# Watch backend logs
cd /Users/mahmood/Projects/elevator-ecommerce/backend
npm run start:dev

# Look for this structure in error logs:
Error generating Paymob payment key: {
  status: 400,
  data: { /* exact error from Paymob */ },
  message: "...",
  integrationId: "3231923",
  amountCents: 10000
}
```

## Common Error Codes

| Error                   | Cause                                    | Solution                                 |
| ----------------------- | ---------------------------------------- | ---------------------------------------- |
| `Integration not found` | Integration ID wrong or not in test mode | Verify ID in dashboard, enable test mode |
| `Invalid integration`   | Integration ID doesn't match Iframe ID   | Use IDs from same integration            |
| `Declined` (no details) | Wrong integration type (Wallet vs Card)  | Create Card integration                  |
| `Invalid billing data`  | Missing required fields                  | Ensure all billing fields present        |
| `Invalid phone number`  | Wrong format                             | Must be `01XXXXXXXXX` (now auto-fixed)   |
| `Unauthorized`          | API key expired/wrong                    | Check `PAYMOB_API_KEY` in .env           |

## Quick Fixes

### Fix 1: Update Integration IDs

If diagnostic shows integration error:

```bash
# Edit backend/.env
PAYMOB_INTEGRATION_ID=<correct-id>
PAYMOB_IFRAME_ID=<matching-iframe-id>

# Restart backend
cd backend && npm run start:dev
```

### Fix 2: Get Admin Token for Diagnostics

```bash
# Login as admin to get token
curl -X POST http://localhost:4422/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@elevator.com","password":"admin123"}' | jq -r '.token'

# Use returned token in diagnostic calls
```

### Fix 3: Verify Phone Format

Phone normalization is now automatic, but verify in logs:

```typescript
// Backend now converts:
"+201012345678" → "01012345678" ✅
"201012345678"  → "01012345678" ✅
"1012345678"    → "01012345678" ✅
```

## Next Steps

1. **Run diagnostic endpoint** - Get exact Paymob error
2. **Verify IDs match** - Check Paymob dashboard Settings → Integrations
3. **Confirm integration type** - Must be "Card" not "Wallet"
4. **Share diagnostic output** - If still failing, share the JSON response

## Contact Points

- Paymob Support: support@paymob.com
- Paymob Docs: https://docs.paymob.com/
- Test Cards: https://docs.paymob.com/docs/card-payments#testing

---

**Status**: Ready for testing. Run diagnostic endpoint first to identify exact issue.
