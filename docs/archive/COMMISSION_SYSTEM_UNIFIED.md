# Commission System - Unified for SubOrders and ProjectOrders ✅

## Overview

The commission system now properly handles both regular catalog orders (SubOrders) and project-based orders (ProjectOrders) with a unified approach.

## Architecture

### Database Schema

```prisma
model CommissionRecord {
  id String @id @default(uuid())

  // Either subOrderId OR projectOrderId (mutually exclusive)
  subOrderId     String?   // For regular catalog orders
  projectOrderId String?   // For project-based orders
  
  // Relations
  subOrder       SubOrder?       @relation(...)
  projectOrder   ProjectOrder?   @relation(...)
  
  // Common fields
  traderId       String
  supplierPrice  Float
  sellingPrice   Float
  margin         Float
  status         CommissionStatus
  accruedAt      DateTime
  // ... other fields
}
```

### Key Design Decisions

1. **Nullable Foreign Keys**: Both `subOrderId` and `projectOrderId` are nullable
2. **One-to-Many Relations**: Changed from one-to-one to support commission history
3. **No Unique Constraints**: Removed to avoid MySQL NULL handling issues
4. **Application-Level Uniqueness**: Enforced via `findFirst` checks in code

## Implementation

### Backend

#### Commission Accrual

**For SubOrders:**
```typescript
await commissionService.accrueCommission(subOrderId);
// Creates record with subOrderId, projectOrderId = null
```

**For ProjectOrders:**
```typescript
await commissionService.accrueProjectOrderCommission(projectOrderId);
// Creates record with projectOrderId, subOrderId = null
```

#### Common Logic

Both methods follow the same pattern:
1. Validate order is DELIVERED
2. Check if commission already accrued (idempotent)
3. Calculate margin = sellingPrice - supplierPrice
4. Create CommissionRecord in transaction:
   - Create record
   - Update order (commissionAccrued = true)
   - Update trader balance
   - Create ledger entry

### Frontend

#### Reusable Component

Created `CommissionOrderReference` component to handle display logic:

```typescript
<CommissionOrderReference 
  commissionRecord={record}
  showFullDetails={true}
/>
```

**Features:**
- Automatically detects SubOrder vs ProjectOrder
- Shows appropriate labels ("SubOrder:" or "Project:")
- Displays related order information
- Handles null/missing data gracefully

**Two Variants:**
1. `CommissionOrderReference` - Full display with multiple lines
2. `CommissionOrderReferenceInline` - Compact inline display

#### Usage

**Commissions Page:**
```tsx
import { CommissionOrderReference } from "@/components/commissions/CommissionOrderReference";

<TableCell>
  <CommissionOrderReference 
    commissionRecord={record}
    showFullDetails={true}
  />
</TableCell>
```

**Ledger Page:**
```tsx
import { CommissionOrderReferenceInline } from "@/components/commissions/CommissionOrderReference";

<p className="text-xs text-muted-foreground">
  <CommissionOrderReferenceInline commissionRecord={entry.commissionRecord} />
</p>
```

## Display Logic

### SubOrder Commission
```
SubOrder: abc12345...
Order: xyz67890...
```

### ProjectOrder Commission
```
Project: def34567...
PRJ-2026-000002
```

## Files Modified

### Backend
1. `backend/prisma/schema.prisma`
   - Made `subOrderId` nullable
   - Removed `@unique` constraints
   - Changed to one-to-many relations

2. `backend/src/projects/project-orders.service.ts`
   - Updated to use `commissionRecords` array
   - Added backward compatibility layer

3. `backend/src/commissions/commission.service.ts`
   - Already had both methods implemented
   - No changes needed

### Frontend
1. `frontend-admin/components/commissions/CommissionOrderReference.tsx` ✨ NEW
   - Reusable component for displaying order references
   - Handles both SubOrder and ProjectOrder
   - Two variants: full and inline

2. `frontend-admin/app/dashboard/commissions/page.tsx`
   - Replaced inline logic with component
   - Cleaner, more maintainable code

3. `frontend-admin/app/dashboard/commissions/ledger/page.tsx`
   - Replaced inline logic with component
   - Uses inline variant for compact display

### Database
1. `backend/scripts/fix-suborder-nullable.ts`
   - Made `subOrderId` column nullable
   - Fixed constraint issues

## Testing

### Verification Script
```bash
npx ts-node backend/scripts/check-commission-records.ts
```

**Output:**
```
Order: PRJ-2026-000002
  ✅ Commission Record EXISTS
     - Margin: 0 EGP
     - Status: ACCRUED
  Ledger Entries: 1
```

### Manual Testing

1. **SubOrder Commission:**
   - Create regular order
   - Mark as DELIVERED
   - ✅ Commission created with `subOrderId`
   - ✅ Displays as "SubOrder: xxx"

2. **ProjectOrder Commission:**
   - Create project order
   - Mark as DELIVERED
   - ✅ Commission created with `projectOrderId`
   - ✅ Displays as "Project: xxx"

3. **Admin Panel:**
   - ✅ Commissions page shows both types
   - ✅ Ledger page shows both types
   - ✅ No null reference errors
   - ✅ Proper labels for each type

## Benefits

### 1. Unified Approach
- Single component handles both order types
- Consistent display logic across the app
- Easy to maintain and extend

### 2. Type Safety
- TypeScript ensures proper handling
- Null checks prevent runtime errors
- Clear interfaces for data structures

### 3. Scalability
- Easy to add new order types in future
- Component can be reused anywhere
- Centralized logic for changes

### 4. User Experience
- Clear distinction between order types
- Consistent labeling throughout UI
- Proper information hierarchy

## Future Enhancements

### 1. Order Type Badge
Add visual indicator for order type:
```tsx
<Badge variant={record.subOrderId ? "default" : "secondary"}>
  {record.subOrderId ? "Catalog" : "Project"}
</Badge>
```

### 2. Click-through Navigation
Make order references clickable:
```tsx
<Link href={`/dashboard/orders/${orderId}`}>
  SubOrder: {subOrderId.slice(0, 8)}...
</Link>
```

### 3. Detailed Tooltips
Show full order information on hover:
```tsx
<Tooltip>
  <TooltipTrigger>SubOrder: xxx...</TooltipTrigger>
  <TooltipContent>
    Full Order ID: {subOrderId}
    Order Number: {orderNumber}
    Status: {status}
  </TooltipContent>
</Tooltip>
```

### 4. Export Functionality
Include order type in CSV/Excel exports:
```typescript
{
  orderType: record.subOrderId ? 'Catalog' : 'Project',
  orderId: record.subOrderId || record.projectOrderId,
  // ... other fields
}
```

## Conclusion

✅ **Commission system now fully supports both SubOrders and ProjectOrders**

The unified approach provides:
- Consistent handling across the entire system
- Reusable components for maintainability
- Proper null safety and error handling
- Clear user interface with appropriate labels
- Scalable architecture for future enhancements

Both order types are treated as first-class citizens in the commission system, with proper database schema, backend logic, and frontend display components.
