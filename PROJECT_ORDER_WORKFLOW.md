# Project Order Workflow Implementation Plan

## Overview
Complete the project-to-order workflow with offer acceptance, trader assignment, and dashboards.

## Workflow Steps

```
1. Customer Creates Project
   ↓
2. Customer Adds BOM Items
   ↓
3. Customer Confirms BOM
   ↓
4. System Generates Supplier Offers
   ↓
5. Customer Reviews Offers
   ↓
6. Customer Accepts Offer (تأكيد الطلب) ← NEW
   ↓
7. System Creates Order & Assigns Trader ← NEW
   ↓
8. Trader Sees Project in Dashboard ← NEW
   ↓
9. Admin Sees All Projects ← NEW
   ↓
10. Order Processing Continues...
```

## Features to Implement

### 1. Accept Offer (Customer Side)
**Location**: `frontend-client/components/projects/OfferList.tsx`

**UI Changes:**
- Add "Accept Offer" button to each offer
- Show confirmation dialog
- Display success message
- Redirect to order details

**API Endpoint:**
```typescript
POST /api/v1/projects/:projectId/accept-offer
Body: { offerId: string }
Response: { order: Order, message: string }
```

**Backend Logic:**
1. Validate offer belongs to project
2. Create order from offer items
3. Assign trader (supplier) to project
4. Update project status to "ORDERED"
5. Create order items from offer items
6. Return order details

### 2. Trader Dashboard
**Location**: `frontend-trader/app/dashboard/projects/page.tsx`

**Features:**
- List all projects assigned to trader
- Show project details (BOM, specs, customer)
- Filter by status
- Search projects
- View order details

**API Endpoint:**
```typescript
GET /api/v1/traders/my-projects
Response: { projects: Project[] }
```

### 3. Admin Dashboard - Projects
**Location**: `frontend-admin/app/dashboard/projects/page.tsx`

**Features:**
- List all projects (all customers)
- Show project status
- View BOM and offers
- See assigned trader
- Filter and search
- Export data

**API Endpoint:**
```typescript
GET /api/v1/admin/projects
Query: { status?, customerId?, traderId?, page, limit }
Response: { projects: Project[], total: number }
```

### 4. Project Details Page
**Location**: `frontend-admin/app/dashboard/projects/[id]/page.tsx`

**Features:**
- Complete project information
- Customer details
- BOM items list
- Generated offers
- Assigned trader
- Order details (if accepted)
- Timeline/history

## Database Schema Updates

### Project Model
```prisma
model Project {
  // ... existing fields
  assignedTraderId String?
  orderId          String?  @unique
  
  assignedTrader   TraderProfile? @relation(fields: [assignedTraderId], references: [id])
  order            Order?         @relation(fields: [orderId], references: [id])
}
```

### Order Model
```prisma
model Order {
  // ... existing fields
  projectId String? @unique
  project   Project?
}
```

## Implementation Steps

### Phase 1: Backend API
1. ✅ Create `acceptOffer` endpoint in projects controller
2. ✅ Implement order creation from offer
3. ✅ Add trader assignment logic
4. ✅ Create trader projects endpoint
5. ✅ Create admin projects endpoint

### Phase 2: Customer Frontend
1. ✅ Add "Accept Offer" button to OfferList
2. ✅ Create confirmation dialog
3. ✅ Handle API call and success
4. ✅ Show order details after acceptance

### Phase 3: Trader Dashboard
1. ✅ Create projects list page
2. ✅ Add project details view
3. ✅ Implement filters and search
4. ✅ Show BOM and order info

### Phase 4: Admin Dashboard
1. ✅ Create projects management page
2. ✅ Add project details view
3. ✅ Implement filters and search
4. ✅ Add export functionality

## API Specifications

### 1. Accept Offer
```typescript
POST /api/v1/projects/:projectId/accept-offer
Authorization: Bearer {customer_token}

Request:
{
  "offerId": "uuid"
}

Response:
{
  "success": true,
  "order": {
    "id": "order-uuid",
    "orderNumber": "ORD-2026-001",
    "total": 45000,
    "status": "PENDING",
    "items": [...]
  },
  "project": {
    "id": "project-uuid",
    "status": "ORDERED",
    "assignedTraderId": "trader-uuid"
  },
  "message": "Order created successfully"
}

Errors:
- 404: Project or offer not found
- 400: BOM not confirmed
- 400: Offer already accepted
- 403: Not project owner
```

### 2. Get Trader Projects
```typescript
GET /api/v1/traders/my-projects
Authorization: Bearer {trader_token}

Query Parameters:
- status?: ProjectStatus
- page?: number (default: 1)
- limit?: number (default: 20)

Response:
{
  "projects": [
    {
      "id": "uuid",
      "name": "Building A Elevators",
      "status": "ORDERED",
      "customer": {
        "name": "John Doe",
        "email": "john@example.com"
      },
      "bomItems": [...],
      "order": {
        "id": "order-uuid",
        "total": 45000,
        "status": "PENDING"
      },
      "createdAt": "2026-01-19T10:00:00Z"
    }
  ],
  "total": 10,
  "page": 1,
  "totalPages": 1
}
```

### 3. Get All Projects (Admin)
```typescript
GET /api/v1/admin/projects
Authorization: Bearer {admin_token}

Query Parameters:
- status?: ProjectStatus
- customerId?: string
- traderId?: string
- search?: string
- page?: number
- limit?: number

Response:
{
  "projects": [
    {
      "id": "uuid",
      "name": "Building A",
      "status": "ORDERED",
      "customer": {...},
      "assignedTrader": {...},
      "bomItems": [...],
      "offers": [...],
      "order": {...},
      "createdAt": "2026-01-19T10:00:00Z"
    }
  ],
  "total": 50,
  "page": 1,
  "totalPages": 3
}
```

## UI Components

### Accept Offer Button
```tsx
<Button
  onClick={() => handleAcceptOffer(offer.id)}
  variant="default"
  className="bg-green-600 hover:bg-green-700"
>
  <CheckCircle className="mr-2 h-4 w-4" />
  Accept Offer (تأكيد الطلب)
</Button>
```

### Confirmation Dialog
```tsx
<Dialog>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Confirm Order</DialogTitle>
      <DialogDescription>
        Accept this offer from {supplier.name}?
        Total: {offer.totalPrice} EGP
      </DialogDescription>
    </DialogHeader>
    <DialogFooter>
      <Button variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      <Button onClick={onConfirm}>
        Confirm Order
      </Button>
    </DialogFooter>
  </Dialog>
</Dialog>
```

### Trader Projects List
```tsx
<Card>
  <CardHeader>
    <CardTitle>My Projects</CardTitle>
  </CardHeader>
  <CardContent>
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Project</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Total</TableHead>
          <TableHead>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {projects.map(project => (
          <TableRow key={project.id}>
            <TableCell>{project.name}</TableCell>
            <TableCell>{project.customer.name}</TableCell>
            <TableCell>
              <Badge>{project.status}</Badge>
            </TableCell>
            <TableCell>{project.order?.total} EGP</TableCell>
            <TableCell>
              <Button size="sm">View Details</Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </CardContent>
</Card>
```

### Admin Projects Dashboard
```tsx
<div className="space-y-6">
  <div className="flex justify-between">
    <h1>Projects Management</h1>
    <Button>Export</Button>
  </div>
  
  <div className="grid grid-cols-4 gap-4">
    <StatsCard title="Total Projects" value={stats.total} />
    <StatsCard title="Pending" value={stats.pending} />
    <StatsCard title="Ordered" value={stats.ordered} />
    <StatsCard title="Completed" value={stats.completed} />
  </div>
  
  <Card>
    <CardContent>
      <DataTable
        columns={projectColumns}
        data={projects}
        filters={filters}
        onFilterChange={setFilters}
      />
    </CardContent>
  </Card>
</div>
```

## Status Flow

```
DRAFT → PENDING_QUOTES → QUOTED → ORDERED → COMPLETED
  ↓          ↓              ↓         ↓          ↓
Create    Confirm      Generate   Accept    Fulfill
Project     BOM         Offers     Offer     Order
```

## Notifications

### Customer
- ✅ Offer accepted successfully
- ✅ Order created: ORD-2026-001
- ✅ Trader assigned: Supplier A

### Trader
- 🔔 New project assigned
- 🔔 Customer: John Doe
- 🔔 Total: 45,000 EGP

### Admin
- 📊 New order created
- 📊 Project status updated
- 📊 Trader assigned

## Security & Permissions

### Customer
- ✅ Can view own projects
- ✅ Can accept offers for own projects
- ❌ Cannot view other customers' projects

### Trader
- ✅ Can view assigned projects
- ✅ Can view project BOM and order
- ❌ Cannot view unassigned projects
- ❌ Cannot modify project

### Admin
- ✅ Can view all projects
- ✅ Can view all details
- ✅ Can export data
- ✅ Can manually assign traders

## Testing Checklist

### Accept Offer
- [ ] Customer can accept offer
- [ ] Order is created correctly
- [ ] Trader is assigned
- [ ] Project status updates
- [ ] Cannot accept twice
- [ ] Cannot accept without BOM confirmation

### Trader Dashboard
- [ ] Trader sees assigned projects
- [ ] Trader sees project details
- [ ] Trader sees BOM items
- [ ] Trader sees order info
- [ ] Filters work correctly

### Admin Dashboard
- [ ] Admin sees all projects
- [ ] Admin sees all details
- [ ] Filters work correctly
- [ ] Search works correctly
- [ ] Export works correctly

## Next Steps After Implementation

1. **Order Processing**: Trader confirms order
2. **Inventory Management**: Reserve stock
3. **Shipping**: Create delivery notes
4. **Payment**: Process payments
5. **Completion**: Mark project complete

---

**Priority**: High  
**Complexity**: Medium  
**Estimated Time**: 4-6 hours  
**Dependencies**: Current BOM system
