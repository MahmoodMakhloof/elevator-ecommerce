# نظام تقييم الطلبات - Order Review System

## نظرة عامة

تم إضافة نظام تقييم شامل يسمح للعملاء بتقييم التجار بعد اكتمال الطلبات.

## الميزات الرئيسية

### 1. Backend API

#### Endpoints الجديدة:
- `POST /api/v1/reviews` - إنشاء تقييم جديد
- `GET /api/v1/reviews/reviewable-orders` - الحصول على الطلبات القابلة للتقييم
- `GET /api/v1/reviews/order/:orderId` - الحصول على تقييمات طلب معين

#### التحقق من الصلاحيات:
- يمكن فقط تقييم الطلبات المكتملة (DELIVERED)
- يمكن للعميل تقييم طلباته فقط
- لا يمكن تقييم نفس التاجر مرتين لنفس الطلب

#### حقول التقييم:
```typescript
{
  orderId: string;      // معرف الطلب
  traderId: string;     // معرف التاجر
  rating: number;       // التقييم من 1 إلى 5
  comment?: string;     // تعليق اختياري
}
```

### 2. Database Schema

تم تحديث جدول `reviews`:
```sql
ALTER TABLE reviews ADD COLUMN orderId VARCHAR(191) NULL;
CREATE INDEX reviews_orderId_idx ON reviews(orderId);
ALTER TABLE reviews ADD CONSTRAINT reviews_orderId_fkey 
  FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE;
```

### 3. Frontend Components

#### صفحة التقييم (`/orders/[id]/review`)
- واجهة سهلة لتقييم التجار
- نظام نجوم تفاعلي (1-5 نجوم)
- حقل تعليق اختياري
- اختيار التاجر (في حالة وجود أكثر من تاجر في الطلب)

#### تحديثات صفحة تفاصيل الطلب
- زر "تقييم التاجر" يظهر فقط للطلبات المكتملة (DELIVERED)
- يظهر في قسم منفصل بعد قسم المرتجعات

## كيفية الاستخدام

### للعميل:
1. انتقل إلى صفحة تفاصيل الطلب المكتمل
2. اضغط على زر "تقييم التاجر"
3. اختر عدد النجوم (1-5)
4. أضف تعليق (اختياري)
5. اضغط "إرسال التقييم"

### للمطور:

#### إضافة تقييم من الكود:
```typescript
import { apiClient } from '@/lib/api/client';

await apiClient.createReview({
  orderId: 'order-id',
  traderId: 'trader-id',
  rating: 5,
  comment: 'خدمة ممتازة'
});
```

#### الحصول على الطلبات القابلة للتقييم:
```typescript
const reviewableOrders = await apiClient.getReviewableOrders();
```

## تحديث تقييم التاجر

عند إضافة تقييم جديد:
1. يتم حساب متوسط التقييمات للتاجر تلقائياً
2. يتم تحديث حقل `rating` في جدول `trader_profiles`
3. يظهر التقييم الجديد في ملف التاجر

## الملفات المعدلة

### Backend:
- `backend/src/reviews/dto/create-review.dto.ts` - إضافة orderId
- `backend/src/reviews/reviews.service.ts` - إضافة validation و methods جديدة
- `backend/src/reviews/reviews.controller.ts` - إضافة endpoints جديدة
- `backend/prisma/schema.prisma` - تحديث Review model

### Frontend:
- `frontend-client/lib/api/client.ts` - إضافة review methods
- `frontend-client/app/orders/[id]/review/page.tsx` - صفحة التقييم الجديدة
- `frontend-client/app/orders/[id]/page.tsx` - إضافة زر التقييم

### Database:
- `backend/prisma/migrations/20260121220420_add_order_reviews/migration.sql`

## الخطوات التالية (اختياري)

1. إضافة صفحة لعرض جميع تقييمات التاجر
2. إضافة إشعارات للتجار عند استلام تقييم جديد
3. إضافة إمكانية الرد على التقييمات
4. إضافة تصفية وترتيب التقييمات
5. إضافة تقييمات للمنتجات (items) بالإضافة للتجار

## ملاحظات

- التقييمات مرتبطة بالطلبات المكتملة فقط
- يمكن للعميل تقييم كل تاجر في الطلب مرة واحدة
- التقييمات تؤثر على ترتيب التجار في نتائج البحث
- يتم حذف التقييمات تلقائياً عند حذف الطلب (CASCADE)
