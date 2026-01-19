# Project Order System Implementation

## Overview
تم إنشاء نظام `ProjectOrder` منفصل عن الـ `Order` العادي للتعامل مع طلبات المشاريع (Projects).

## الفرق بين Order و ProjectOrder

### Order (الطلبات العادية)
- للعملاء العاديين في الـ marketplace
- يحتوي على SubOrders (تقسيم الطلب على موردين متعددين)
- نظام معقد للشحن والتوزيع
- يستخدم في الـ marketplace العادي

### ProjectOrder (طلبات المشاريع)
- خاص بالمشاريع (Projects) فقط
- **لا يحتوي على SubOrders**
- طلب واحد لتاجر واحد (مورد واحد)
- معزول تماماً عن نظام الطلبات العادية
- يظهر في dashboard الـ trader والـ admin

## Database Schema

### Project Model
```prisma
model Project {
  id                String        @id @default(uuid())
  installerId       String
  assignedTraderId  String?       // التاجر المعين
  projectOrderId    String?       @unique // الطلب المرتبط
  status            ProjectStatus
  bomConfirmedAt    DateTime?
  
  projectOrder      ProjectOrder? @relation("ProjectToOrder")
  assignedTrader    TraderProfile? @relation("ProjectAssignments")
}
```

### ProjectOrder Model
```prisma
model ProjectOrder {
  id              String         @id @default(uuid())
  orderNumber     String         @unique // PRJ-2026-000001
  projectId       String         @unique
  userId          String         // العميل
  traderId        String         // التاجر/المورد
  status          OrderStatus
  paymentStatus   PaymentStatus
  total           Float
  currency        String
  
  project         Project        @relation("ProjectToOrder")
  user            User           @relation("ProjectOrders")
  trader          TraderProfile  @relation("TraderProjectOrders")
  items           ProjectOrderItem[]
}
```

### ProjectOrderItem Model
```prisma
model ProjectOrderItem {
  id              String       @id @default(uuid())
  projectOrderId  String
  itemId          String
  bomItemId       String?      // مرجع للـ BOM item الأصلي
  quantity        Int
  unitPrice       Float
  totalPrice      Float
  
  projectOrder    ProjectOrder
  item            Item
}
```

## API Endpoints

### Customer (Client)
```
POST /api/v1/projects/:projectId/accept-offer
Body: { offerId: string }
Response: {
  success: true,
  message: "Project order created successfully",
  order: { id, orderNumber, total, status, items },
  project: { id, status, assignedTraderId }
}
```

### Trader
```
GET /api/v1/traders/projects/my-projects
Query: status?, page?, limit?
Response: {
  projects: [...],
  total: number,
  page: number,
  totalPages: number
}

GET /api/v1/traders/projects/my-projects/:id
Response: {
  project details with order and BOM
}
```

### Admin
```
GET /api/v1/admin/projects
Query: status?, customerId?, traderId?, search?, page?, limit?
Response: {
  projects: [...],
  total: number
}

GET /api/v1/admin/projects/stats
Response: {
  total: number,
  byStatus: { draft, pendingQuotes, quoted, ordered, cancelled }
}

GET /api/v1/admin/projects/:id
Response: {
  complete project details with order, offers, BOM
}
```

## Workflow

### 1. إنشاء المشروع
```
Customer → Create Project → Add BOM Items → Confirm BOM
```

### 2. توليد العروض
```
System → Generate Offers → Filter suppliers with ALL items in stock
```

### 3. قبول العرض (تأكيد الطلب)
```
Customer → Accept Offer → Create ProjectOrder → Assign Trader
```

### 4. معالجة الطلب
```
Trader → View in Dashboard → Process Order → Update Status
Admin → Monitor All Projects → View Details
```

## Order Number Format
- Regular Orders: `ORD-2026-000001`
- Project Orders: `PRJ-2026-000001`

## Frontend Components

### Customer
- `OfferList.tsx`: عرض العروض مع زر "Accept Offer"
- Confirmation Dialog: تأكيد قبول العرض
- Redirect to order details after acceptance

### Trader Dashboard
- `/dashboard/projects`: قائمة المشاريع المعينة
- Project details with BOM and order info
- Filters and search

### Admin Dashboard
- `/dashboard/projects`: جميع المشاريع
- Project statistics
- Complete project details
- Filters, search, and export

## Key Features

### 1. معزول عن Orders العادية
- جداول منفصلة في قاعدة البيانات
- لا تداخل مع نظام SubOrders
- API endpoints منفصلة

### 2. مورد واحد فقط
- كل ProjectOrder لتاجر واحد
- لا يوجد تقسيم على موردين متعددين
- تبسيط عملية الشحن والتسليم

### 3. مرتبط بالـ BOM
- كل ProjectOrderItem مرتبط بـ BOM item
- تتبع المواد المطلوبة
- التحقق من توفر المخزون

### 4. Dashboard منفصل
- Trader يرى مشاريعه فقط
- Admin يرى جميع المشاريع
- إحصائيات وتقارير

## Files Modified

### Backend
- `backend/prisma/schema.prisma` - Added ProjectOrder models
- `backend/src/projects/projects.service.ts` - Accept offer logic
- `backend/src/traders/traders-projects.controller.ts` - NEW
- `backend/src/traders/traders-projects.service.ts` - NEW
- `backend/src/admin/admin-projects.controller.ts` - NEW
- `backend/src/admin/admin-projects.service.ts` - NEW

### Frontend
- `frontend-client/components/projects/OfferList.tsx` - Accept button
- `frontend-client/components/ui/dialog.tsx` - NEW
- `frontend-client/lib/api/client.ts` - acceptOffer method
- `frontend-client/package.json` - Added @radix-ui/react-dialog

### Migrations
- `20260119120000_add_project_order_relationship` - Initial (rolled back)
- `20260119130000_add_project_order_model` - Final implementation

## Next Steps

1. ✅ Install `@radix-ui/react-dialog` in frontend-client
2. ✅ Test accept offer functionality
3. 🔲 Create trader dashboard pages
4. 🔲 Create admin dashboard pages
5. 🔲 Add order status updates
6. 🔲 Add payment integration
7. 🔲 Add notifications

## Testing

### Test Accept Offer
1. Create a project
2. Add BOM items
3. Confirm BOM
4. Generate offers
5. Accept an offer
6. Verify ProjectOrder created
7. Check trader assignment

### Test Trader Dashboard
1. Login as trader
2. View assigned projects
3. Check project details
4. Verify order information

### Test Admin Dashboard
1. Login as admin
2. View all projects
3. Filter by status
4. View project details
5. Check statistics

---

**Status**: ✅ Backend Complete | 🔄 Frontend In Progress
**Date**: 2026-01-19
