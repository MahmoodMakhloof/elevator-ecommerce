# Webhook Events - شرح وسبب الاستخدام

## 📋 ما هي Webhook Events؟

`webhook_events` جدول في قاعدة البيانات لحفظ **جميع** webhooks المستلمة من Paymob (أو أي payment gateway آخر).

---

## 🎯 الفائدة (Why We Need It)

### 1. **Audit Trail (سجل المراجعة)**
- حفظ جميع webhooks المستلمة (حتى الفاشلة أو غير الصحيحة)
- رجوع تاريخي كامل لجميع عمليات الدفع
- مفيد للمحاسبة والتدقيق

### 2. **Debugging (التصحيح)**
- عند حدوث مشكلة في payment، يمكن رؤية payload الكامل الذي أرسله Paymob
- رؤية headers وtimestamps الدقيقة
- تتبع الأخطاء بسهولة

### 3. **Monitoring (المراقبة)**
- معرفة كم webhook تم استلامه
- معرفة webhooks الفاشلة
- تتبع health of webhook integration

### 4. **Dispute Resolution (حل النزاعات)**
- عند نزاع مع Paymob، لديك سجل كامل
- يمكن إثبات ما تم استلامه من Paymob
- مفيد للـ compliance والتدقيق

---

## ❌ المشكلة السابقة

**لماذا كان الجدول فاضي؟**

الكود **لم يكن يحفظ** webhook events في الجدول! 

- كان webhook handler يستقبل webhooks ويحفظ البيانات في `Payment.webhookData`
- لكن لم يكن يحفظها في `webhook_events` table
- النتيجة: الجدول فاضي رغم وجود عمليات دفع

---

## ✅ الحل المطبق

تم إضافة الكود لحفظ webhook events:

### 1. في بداية Webhook Handler
```typescript
// Save webhook event to database for audit trail
await prisma.webhookEvent.create({
  data: {
    provider: "PAYMOB",
    eventType: payload?.type || "PAYMENT_CALLBACK",
    orderId: extractedOrderId,
    payload: payload, // Full payload from Paymob
    headers: {
      "user-agent": req.headers["user-agent"],
      "content-type": req.headers["content-type"],
      "x-forwarded-for": req.headers["x-forwarded-for"],
    },
  },
});
```

### 2. في حالة الأخطاء
```typescript
// Save failed webhook event for debugging
await prisma.webhookEvent.create({
  data: {
    provider: "PAYMOB",
    eventType: "ERROR",
    orderId: extractedOrderId,
    payload: {
      ...payload,
      error: String(error),
      errorStack: error.stack,
    },
  },
});
```

---

## 📊 مثال على البيانات المحفوظة

```json
{
  "id": "uuid-here",
  "provider": "PAYMOB",
  "eventType": "PAYMENT_CALLBACK",
  "orderId": "12345678",
  "payload": {
    "type": "TRANSACTION",
    "obj": {
      "id": 12345678,
      "amount_cents": 1500000,
      "success": true,
      "is_auth": false,
      "is_capture": true,
      "is_3d_secure": true,
      "order": {
        "id": 12345678,
        "merchant_order_id": "ORD-12345"
      },
      // ... rest of Paymob payload
    }
  },
  "headers": {
    "user-agent": "Paymob/1.0",
    "content-type": "application/json",
    "x-forwarded-for": "123.45.67.89"
  },
  "receivedAt": "2025-01-15T10:30:00Z"
}
```

---

## 🔍 استخدام في Admin Panel

في صفحة Admin → Webhook Events يمكنك:

1. **عرض جميع Webhooks**
   - تصفية حسب provider (PAYMOB)
   - تصفية حسب orderId
   - ترتيب حسب التاريخ

2. **عرض تفاصيل Webhook**
   - رؤية payload الكامل
   - رؤية headers
   - رؤية timestamp

3. **Debugging**
   - عند مشكلة payment، ابحث عن webhook
   - راجع payload وheaders
   - قارن مع Payment record

---

## 🆚 الفرق بين WebhookEvent و Payment.webhookData

| WebhookEvent | Payment.webhookData |
|-------------|---------------------|
| ✅ جميع webhooks (حتى الفاشلة) | ✅ webhooks المرتبطة بـ payment |
| ✅ حفظ فوري عند الاستلام | ✅ حفظ بعد processing |
| ✅ سجل تاريخي كامل | ✅ مرتبط بـ payment واحد |
| ✅ مفيد للـ audit trail | ✅ مفيد للـ payment details |
| ✅ حفظ حتى لو فشل processing | ❌ لا يُحفظ إذا فشل |

**كلاهما مهم!** لكن `webhook_events` أعم وأشمل.

---

## 📝 الخلاصة

- **قبل**: جدول فاضي (الكود لم يكن يحفظ)
- **بعد**: سيتم حفظ جميع webhooks تلقائياً
- **الفائدة**: Audit trail كامل + Debugging أسهل + Monitoring أفضل

**الآن كل webhook جديد سيتم حفظه تلقائياً في الجدول!** 🎉

