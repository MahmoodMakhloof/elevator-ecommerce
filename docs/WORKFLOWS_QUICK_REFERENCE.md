# 🔄 WORKFLOWS QUICK REFERENCE

> **Reorg phase 1 (2026-12):** Montra-managed project awarding (supplier offers, Montra quotations, project orders), manual quote requests, the per-item supplier assignment (`OrderAssignment`), pricing rules and the Paymob card gateway were removed; their tables are archived as `archive_*` (see [ARCHIVE.md](ARCHIVE.md)). Passages below about those systems are historical.
## MONTRA Lifts Platform

**Quick access to all system workflows and processes**

---

## 📋 TABLE OF CONTENTS

1. [Order Creation & Payment](#1-order-creation--payment)
2. [SubOrder Assignment](#2-suborder-assignment)
3. [Trader Response (Accept/Reject)](#3-trader-response)
4. [Rejection & Reassignment](#4-rejection--reassignment)
5. [Order Fulfillment](#5-order-fulfillment)
6. [Financial Flow](#6-financial-flow)
7. [Returns & Exchanges](#7-returns--exchanges)
8. [Trader Payout](#8-trader-payout)

---

## 1. ORDER CREATION & PAYMENT

### Flow
```
Customer → Browse Items → Add to Cart → Checkout
    ↓
Enter Shipping Address
    ↓
Calculate Payment (Check Deposit Requirement)
    ├─→ Order > 100k: 20% deposit
    ├─→ Order 20k-100k: 15% (new users)
    └─→ Order < 20k: No deposit
    ↓
Redirect to Paymob Payment Gateway
    ↓
Customer Pays (Card/Wallet/Kiosk)
    ↓
Webhook Received (HMAC Validated)
    ↓
Order Status: PENDING → CONFIRMED
    ↓
Create Ledger Entry + Invoice
    ↓
Trigger SubOrder Assignment
```

### Key Points
- ✅ Deposit rules based on order value and user trust level
- ✅ Trusted users (>6 months) bypass small/medium deposits
- ✅ Payment via Paymob (card, wallet, Fawry, etc.)
- ✅ HMAC SHA512 webhook validation
- ✅ Auto-generate invoice after payment
- ✅ 48-hour deposit expiry (auto-cancel if unpaid)

### Statuses
- **Order**: `PENDING` → `CONFIRMED` → `PROCESSING` → `SHIPPED` → `DELIVERED`
- **Payment**: `PENDING` → `DEPOSIT_PAID` or `PAID` → `COMPLETED`

---

## 2. SUBORDER ASSIGNMENT

### Assignment Strategies

#### **Best Per Item** (Quality-First)
```
For each item → Find best trader (highest supplierScore)
Group items by trader
Create SubOrder per trader
```
- **Result**: 4-6 SubOrders, highest quality
- **Best For**: Premium orders

#### **Most Availability** (Speed-First)
```
Find trader with most items available
Score = (itemCount × 0.6) + (avgQuality × 0.4)
Create SubOrder with all available items
Repeat for remaining items
```
- **Result**: 2-3 SubOrders, faster delivery
- **Best For**: Urgent orders

#### **Hybrid** ⭐ (Balanced - RECOMMENDED)
```
1st SubOrder: Use Most Availability
Remaining Items: Use Best Per Item
```
- **Result**: 3-4 SubOrders, balanced quality + speed
- **Best For**: Most orders (default)

### Assignment Flow (Sequential Creation) 🔄
```
Order Confirmed (Payment Received)
    ↓
Select Strategy (Best Per Item | Most Availability | Hybrid)
    ↓
[WORKFLOW] Create ONLY FIRST SubOrder (not all at once)
    ↓
Check Assignment Mode
    ├─→ Automatic: Assign to trader immediately
    └─→ Manual: Wait for admin approval
    ↓
Notify Trader
    ↓
Wait for Trader Response (Accept/Reject)
    ↓
    ├─→ ACCEPTED: Create NEXT SubOrder for remaining items
    │       ↓
    │   Repeat process for next SubOrder
    │
    └─→ REJECTED: Create NEXT SubOrder with different trader
            ↓
        Repeat process for next SubOrder

📌 **KEY CHANGE**: SubOrders are created SEQUENTIALLY, not all at once.
   Each SubOrder must be accepted/rejected before the next one is created.
```

### SubOrder Statuses
1. `PENDING_PAYMENT` - Waiting for deposit
2. `CONFIRMED` - Payment received
3. `ASSIGNED` - Assigned to trader
4. `ACCEPTED` - Trader accepted
5. `SHIPPED` - Items shipped
6. `DELIVERED` - Delivered to customer
7. `CASH_RECEIVED` - Cash payment confirmed (COD)
8. `REJECTED` - Trader rejected
9. `CANCELLED` - Cancelled

---

## 3. TRADER RESPONSE

### Accept Flow
```
Trader Receives Notification
    ↓
Trader Reviews SubOrder (items, quantities, prices)
    ↓
Trader Clicks "Accept"
    ↓
SubOrder Status: ASSIGNED → ACCEPTED
    ↓
Stock Reserved in SupplierListing
    ↓
Trader Prepares Items for Shipment
```

### Reject Flow 🔄
```
Trader Receives Notification
    ↓
Trader Reviews SubOrder
    ↓
Trader Clicks "Reject" (enter reason)
    ↓
SubOrder Status: ASSIGNED → REJECTED
    ↓
Log Rejection (rejectionCount++, rejectionReason)
    ↓
[WORKFLOW] Create NEXT SubOrder for remaining items
    ↓
Assign to different trader (exclude rejected traders)
    ↓
Notify new trader
    ↓
Continue sequential assignment process
```

📌 **Sequential Creation**: After rejection, a new SubOrder is created for the next trader.

### Rejection Reasons (Common)
- Out of stock
- Price changed
- Cannot deliver to location
- Capacity issues
- Quality concerns

---

## 4. REJECTION & SEQUENTIAL REASSIGNMENT 🔄

**Visual Reference**: See `/workflows/rejection_orders_workflow.png`

### Flow (Updated for Sequential Creation)
```
Trader Rejects SubOrder
    ↓
Mark SubOrder as REJECTED
    ↓
[WORKFLOW] Trigger createNextSubOrder()
    ↓
Get All Unassigned Items from Order
    ↓
Any Unassigned Items? ───┐
    │                     │
   NO                    YES
    │                     │
    ↓                     ↓
  END               Find Next Best Trader
                    (Exclude rejected traders)
                         ↓
                    Trader Found? ───┐
                         │           │
                        YES         NO
                         │           │
                         ↓           ↓
                  Create Next    Admin Must
                   SubOrder      Assign Manually
                  (CONFIRMED)
                         ↓
                  Automatic Mode? ───┐
                         │           │
                        YES         NO
                         │           │
                         ↓           ↓
                   Assign Now    Wait for Admin
                         ↓
                  Notify Trader
                         ↓
                  Wait for Accept/Reject
                         ↓
                  Repeat Process Sequentially
```

### Key Features 🔄
- ✅ **Sequential Creation**: Only ONE SubOrder active at a time
- ✅ Automatically excludes rejected traders
- ✅ Uses same strategy for next SubOrder
- ✅ Next SubOrder created AFTER Accept/Reject (not all at once)
- ✅ Supports manual override by admin
- ✅ Tracks rejection count per SubOrder
- ✅ Logs rejection reasons for analytics

📌 **Important**: SubOrders are now created **one at a time**, not all at once after order confirmation.

---

## 5. ORDER FULFILLMENT

### Flow
```
Trader Accepts SubOrder
    ↓
Trader Prepares Items
    ↓
Trader Clicks "Mark as Shipped"
    ├─→ Enter tracking number (optional)
    └─→ Enter estimated delivery date
    ↓
SubOrder Status: ACCEPTED → SHIPPED
    ↓
Customer Notified (email/SMS)
    ↓
Items Delivered to Customer
    ↓
Trader Clicks "Mark as Delivered"
    ↓
SubOrder Status: SHIPPED → DELIVERED
    ↓
IF Cash on Delivery (COD):
    ↓
    Trader Collects Cash
    ↓
    Trader Clicks "Confirm Cash Received"
    ├─→ Upload receipt photo (optional)
    └─→ Enter amount received
    ↓
    SubOrder Status: DELIVERED → CASH_RECEIVED
    ↓
    Create Ledger Entry (PAYMENT_RECEIVED)
    ↓
    Update Trader Balance
    ↓
ELSE (Online Payment):
    ↓
    Payment Already Processed
    ↓
    Update Trader Balance for Payout
```

### Status Updates

| Status | Triggered By | Action |
|--------|-------------|--------|
| ASSIGNED | System | Auto-assign to trader |
| ACCEPTED | Trader | Accept SubOrder |
| SHIPPED | Trader | Mark as shipped |
| DELIVERED | Trader | Mark as delivered |
| CASH_RECEIVED | Trader | Confirm COD payment |

---

## 6. FINANCIAL FLOW

**Visual Reference**: See `/workflows/leadger.png`

### Ledger Entry Types

```
┌─────────────────────────────────────────┐
│         PLATFORM BALANCE                 │
└────────┬────────────────────┬───────────┘
         │                    │
    [CREDIT]              [DEBIT]
    Money IN              Money OUT
         │                    │
   ┌─────┴─────┐        ┌─────┴─────┐
   │           │        │           │
PAYMENT   DEPOSIT    COMMISSION  TRADER
RECEIVED   PAID      DEDUCTED    PAYOUT
   │           │        │           │
   ↓           ↓        ↓           ↓
Platform    Platform  Deducted   Paid to
Revenue     Revenue   from Total  Trader
```

### Entry Types

1. **PAYMENT_RECEIVED** (CREDIT)
   - When: Customer pays for order
   - Amount: Order total (or deposit)
   - Effect: Platform balance increases

2. **DEPOSIT_PAID** (CREDIT)
   - When: Customer pays deposit
   - Amount: Deposit amount (15-20%)
   - Effect: Platform balance increases

3. **COMMISSION_DEDUCTED** (DEBIT)
   - When: Order delivered
   - Amount: 3% of subtotal (max 1000 EGP)
   - Effect: Platform keeps commission

4. **TRADER_PAYOUT** (DEBIT)
   - When: Admin processes payout
   - Amount: Trader's earnings - commission
   - Effect: Platform balance decreases

5. **REFUND** (DEBIT)
   - When: Return approved
   - Amount: Refund amount
   - Effect: Platform balance decreases

### Commission Calculation
```
Platform Fee = min(subtotal × 0.03, 1000)
Trader Earnings = total - platform fee - shipping
```

### Security Features
- ✅ SHA256 checksum per entry (tamper-proof)
- ✅ Running balance tracking
- ✅ Audit trail with timestamps
- ✅ Integrity verification

---

## 7. RETURNS & EXCHANGES

### Flow
```
Customer Requests Return
    ↓
Select Items + Reason + Evidence (photos)
    ↓
System Creates ReturnRequest (Status: REQUESTED)
    ↓
Notify Trader
    ↓
Trader Reviews Request
    ├─→ Check photos/evidence
    ├─→ Verify order details
    └─→ Assess validity
    ↓
Trader Decision ────┐
    │               │
  APPROVE        REJECT
    │               │
    ↓               ↓
Exchange?         END
    │           (Customer notified)
  ┌─┴─┐
 YES NO
  │   │
  ↓   ↓
EXCHANGE  REFUND
  ITEM    ONLY
  │       │
  ↓       ↓
Create   Process
Exchange Refund
Order    Payment
  │       │
  ↓       ↓
Send     Create
New      Ledger
Item     Entry
  │       │
  ↓       ↓
Status: COMPLETED
```

### Return Types

1. **EXCHANGE** (Default)
   - Customer gets replacement item
   - Original order remains
   - New order created for exchange
   - No refund issued

2. **REFUND_ONLY** (Wrong Shipment)
   - Customer gets money back
   - Only for shipping errors
   - Ledger entry created (REFUND)
   - Payment reversed

### Return Statuses

| Status | Description | Who Acts |
|--------|-------------|----------|
| REQUESTED | Customer submitted | Customer |
| UNDER_REVIEW | Trader reviewing | Trader |
| APPROVED | Trader approved | Trader |
| REJECTED | Trader rejected | Trader |
| PROCESSING | Item being collected | System |
| COMPLETED | Exchange/refund done | System |
| CANCELLED | Cancelled by customer | Customer/Admin |

### Eligibility Rules
- ✅ Defective items
- ✅ Wrong items shipped
- ✅ Damaged during shipping
- ❌ Change of mind (not allowed)
- ❌ Used items (not eligible)

---

## 8. TRADER PAYOUT & SETTLEMENT

### Settlement Flow (NEW - Automated)
```
Start Settlement (Trader or Admin initiates)
    ↓
Calculate Trader Balance from Last Settlement
    ├─→ Payable (ليه): Sum of deposits allocated
    ├─→ Receivable (عليه): Sum of commission from CASH_RECEIVED SubOrders
    └─→ Net Balance: Payable - Receivable
    ↓
Decision Tree ────┐
    │             │
Is Balance > 0?  Is Balance < 0?
    │             │
   YES           YES
    │             │
    ↓             ↓
Platform      Trader Owes
Owes Trader   Platform
    │             │
    ↓             ↓
Create        Create
PAYOUT        PAYIN
Transfer      Transfer
    │             │
    ↓             ↓
Trader Must   Admin Must
Confirm       Confirm
Receipt       Receipt
    │             │
    └─────┬───────┘
          │
    Is Confirmed?
          │
         YES
          ↓
Create Invoice Automatically
    ├─→ PAYOUT: Invoice Type = TRADER_PAYOUT
    └─→ PAYIN: Invoice Type = TRADER_TO_PLATFORM
    ↓
Store Ledger Entry (OUT direction)
    ├─→ PAYOUT: Platform balance decreases
    └─→ PAYIN: Platform balance increases
    ↓
Settlement Complete
```

### Legacy Payout Flow (Manual)
```
Trader Earnings Accumulated
    ↓
Trader Requests Payout (via dashboard)
    ├─→ Enter bank details
    └─→ Specify amount
    ↓
System Calculates Available Balance
    ├─→ Total earnings
    ├─→ Minus: Platform commission
    ├─→ Minus: Pending SubOrders
    └─→ Result: Available for payout
    ↓
Admin Reviews Request
    ├─→ Verify bank details
    ├─→ Confirm amount
    └─→ Check fraud indicators
    ↓
Admin Approves ────┐
    │              │
  APPROVE       REJECT
    │              │
    ↓              ↓
Process         Notify
Bank           Trader
Transfer       (Reason)
    │
    ↓
Upload Receipt/Proof
    ↓
Create Payment Record
    ├─→ isTraderPayout: true
    ├─→ payoutDirection: PLATFORM_TO_TRADER
    └─→ status: COMPLETED
    ↓
Create Ledger Entry (TRADER_PAYOUT - DEBIT)
    ↓
Update Trader Balance
    ↓
Notify Trader (Payout Complete)
```

### Payout Methods
1. **Bank Transfer** (Primary)
   - Direct deposit to trader's account
   - 1-3 business days
   - Receipt uploaded

2. **Mobile Wallet** (Alternative)
   - Vodafone Cash, Orange Money
   - Instant transfer
   - Screenshot uploaded

3. **Cash** (On Request)
   - Physical collection
   - Receipt signature required
   - Admin photo evidence

### Settlement Balance Calculation (NEW)
```
Payable (ليه) = Sum of deposits from SubOrders with hasDepositAllocated=true
Receivable (عليه) = Sum of adminMargin from CASH_RECEIVED SubOrders
Net Balance = Payable - Receivable

If Net Balance > 0: Platform owes trader → PAYOUT transfer
If Net Balance < 0: Trader owes platform → PAYIN transfer
If Net Balance = 0: No settlement needed
```

### Legacy Payout Calculation
```
Gross Earnings = Sum of all DELIVERED SubOrders
Platform Commission = Gross × 0.03 (max 1000 per order)
Net Earnings = Gross - Commission
Available for Payout = Net - Pending SubOrders
```

---

## 🔄 QUICK ACTION REFERENCE

### For Customers
- **Place Order**: Browse → Cart → Checkout → Pay
- **Track Order**: Dashboard → Orders → View Details
- **Request Return**: Order Details → Request Return → Fill Form

### For Traders
- **Create Listing**: Dashboard → Listings → Add New
- **Accept SubOrder**: Dashboard → SubOrders → Accept
- **Mark Shipped**: SubOrder Details → Mark as Shipped
- **Confirm Cash**: SubOrder Details → Confirm Cash Received
- **Initiate Settlement**: Dashboard → Earnings → Initiate Settlement (NEW)
- **Confirm Payout**: Dashboard → Settlements → Confirm Receipt (NEW)
- **Request Payout**: Dashboard → Earnings → Request Payout (Legacy)

### For Admins
- **Create Item**: Items → Add New → Fill Details
- **View Orders**: Orders → Filter by Status
- **Process Return**: Returns → Review → Approve/Reject
- **Configure Strategy**: Orders → Assignment Strategy → Toggle
- **Initiate Settlement**: Admin → Settlements → Select Trader → Initiate (NEW)
- **Confirm Commission Payment**: Admin → Settlements → Confirm PAYIN (NEW)
- **View Pending Settlements**: Admin → Settlements → Pending (NEW)
- **Process Payout**: Payouts → Review → Approve → Upload Receipt (Legacy)

---

## 🎯 WORKFLOW DECISION TREES

### When to Use Each Assignment Strategy?

```
┌─────────────────────────────────────┐
│    What's Your Priority?            │
└──────────┬──────────────────────────┘
           │
    ┌──────┴──────┐
    │             │
 QUALITY       SPEED
    │             │
    ↓             ↓
BEST PER     MOST AVAILABILITY
  ITEM
    │             │
4-6 Orders    2-3 Orders
High Quality  Fast Delivery
    │             │
    └─────┬───────┘
          │
      BALANCED?
          │
          ↓
       HYBRID ⭐
          │
      3-4 Orders
   Quality + Speed
```

### When to Approve Return?

```
┌─────────────────────────────────────┐
│    Return Request Received          │
└──────────┬──────────────────────────┘
           │
    ┌──────┴──────┐
    │             │
DEFECTIVE    WRONG ITEM
    │             │
    ↓             ↓
 APPROVE      APPROVE
(Exchange)   (Exchange or Refund)
    │             │
    └─────┬───────┘
          │
   CHANGE OF MIND?
          │
          ↓
       REJECT
    (Not Eligible)
```

---

## 📊 STATUS TRANSITIONS

### Order Status
```
PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED → COMPLETED
         ↓
      CANCELLED (any time before SHIPPED)
```

### SubOrder Status
```
PENDING_PAYMENT → CONFIRMED → ASSIGNED → ACCEPTED → SHIPPED → DELIVERED
                                ↓
                            REJECTED → REASSIGN
                                ↓
                            CANCELLED
```

### Payment Status
```
PENDING → DEPOSIT_PAID → PAID → COMPLETED
         ↓
       FAILED → RETRY
         ↓
      REFUNDED
```

### Return Status
```
REQUESTED → UNDER_REVIEW → APPROVED → PROCESSING → COMPLETED
                          ↓
                       REJECTED → END
                          ↓
                      CANCELLED
```

---

## 🔔 NOTIFICATIONS

### Customer Notifications
- ✅ Order confirmed
- ✅ Payment successful
- ✅ SubOrder accepted by trader
- ✅ Items shipped (with tracking)
- ✅ Items delivered
- ✅ Return approved/rejected

### Trader Notifications
- ✅ New SubOrder assigned
- ✅ Customer requested return
- ✅ Payout approved
- ✅ Low stock alert
- ✅ New review received

### Admin Notifications
- ✅ New order placed
- ✅ SubOrder rejected
- ✅ Return requested
- ✅ Payout requested
- ✅ Payment failed
- ✅ System errors

---

## 📝 NOTES

### Best Practices
1. Always use **Hybrid strategy** as default
2. Enable **automatic assignment** for efficiency
3. Monitor **rejection rates** per trader
4. Track **deposit payment success** rates
5. Review **ledger integrity** monthly
6. Process **payouts weekly** or bi-weekly
7. Approve **returns within 24 hours**

### Common Pitfalls
- ❌ Don't manually override assignments frequently
- ❌ Don't skip HMAC validation on webhooks
- ❌ Don't process payouts without receipt upload
- ❌ Don't approve returns without evidence review
- ❌ Don't change assignment strategy mid-order

---

## 🆕 NEW FEATURES - SETTLEMENT SYSTEM

### Settlement API Endpoints

#### Trader Endpoints
```
POST   /api/traders/me/settlements
       - Initiate settlement for my account
       - Body: { notes?: string, attachmentUrl?: string }
       - Returns: Settlement details with transfer ID

GET    /api/traders/me/settlements/history
       - Get my settlement history
       - Returns: List of all settlements (PAYOUT and PAYIN)

GET    /api/traders/me/balance
       - Get my current balance
       - Returns: { payable, receivable, netBalance }

GET    /api/traders/me/balance/breakdown
       - Get balance breakdown by SubOrder
       - Returns: Detailed list of SubOrders with amounts
```

#### Admin Endpoints
```
POST   /api/admin/settlements/traders/:traderId
       - Initiate settlement for a trader
       - Body: { notes?: string, attachmentUrl?: string }
       - Returns: Settlement details with transfer ID

GET    /api/admin/settlements/pending
       - Get all pending settlements
       - Returns: List of transfers awaiting confirmation

GET    /api/admin/settlements/traders/:traderId/history
       - Get settlement history for a trader
       - Returns: List of all settlements for the trader

GET    /api/admin/financial/traders
       - Get all traders balances
       - Returns: List of all traders with their balances

GET    /api/admin/financial/traders/:traderId
       - Get trader balance details
       - Returns: { payable, receivable, netBalance }
```

### Settlement Workflow States

#### Transfer Statuses
- `PENDING_CONFIRMATION`: Transfer created, awaiting confirmation
- `CONFIRMED`: Transfer confirmed, invoice created, ledger updated
- `REJECTED`: Transfer rejected by receiver

#### Who Confirms What?
- **PAYOUT** (Platform → Trader): **Trader confirms** receipt
- **PAYIN** (Trader → Platform): **Admin confirms** receipt

### Settlement Best Practices

1. **When to Initiate Settlement**
   - After multiple SubOrders reach CASH_RECEIVED status
   - Before end of month for accounting purposes
   - When trader requests payout
   - When admin needs to collect commission

2. **Balance Monitoring**
   - Check trader balance regularly via API
   - Monitor pending settlements dashboard
   - Review settlement history for audit trail

3. **Invoice Generation**
   - Invoices are auto-generated on confirmation
   - PAYOUT invoices: `PAYOUT-YYYY-NNNNNN`
   - PAYIN invoices: `COMM-YYYY-NNNNNN`

4. **Ledger Entries**
   - All settlements create ledger entries automatically
   - Direction: OUT (money leaving the account)
   - Platform balance updated in real-time

---

**For detailed information, refer to**: `/docs/COMPLETE_SYSTEM_DOCUMENTATION.md`

**Visual References**: `/workflows/*.png`

---

*Last Updated: January 4, 2026*

