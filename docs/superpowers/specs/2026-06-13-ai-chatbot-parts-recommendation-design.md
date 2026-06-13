# تصميم: شات بوت ذكاء اصطناعي لترشيح قطع غيار المصاعد

**التاريخ:** 2026-06-13
**الفرع:** `feature/ai-chatbot`
**الحالة:** معتمد — جاهز لخطة التنفيذ

---

## 1. الهدف (Overview)

شات بوت عربي داخل تطبيق العميل (Montra Marketplace) يساعد العملاء على إيجاد قطع غيار المصاعد المناسبة بطريقتين:

1. **تشخيص العطل → ترشيح قطعة:** العميل يصف العطل بكلامه العادي ("المصعد بيعمل صوت عالي وقت الوقوف")، والبوت يفهم العطل ويبحث في الكتالوج ويرشّح قطعاً متوفرة فعلاً.
2. **بحث بالصورة:** العميل يرفع صورة قطعة، والبوت يحلّلها ويلاقي الأقرب لها في الكتالوج.

البوت كمان **يتّخذ إجراءات**: يقترح إضافة القطعة للسلة، والعميل يؤكّد بزرّ.

**المزوّد والموديل:** Google Gemini 2.5 Flash (vision + function calling). تم اختياره لأفضل نسبة سعر/جودة لهذه الحالة. الكود معزول خلف `LlmService` لتسهيل تغيير المزوّد لاحقاً.

## 2. خارج النطاق (Non-goals)

- **واتساب** — مؤجّل لمرحلة لاحقة (نفس الـ backend، واجهة جديدة فقط).
- **بحث دلالي بـ embeddings / vector DB** — غير مطلوب الآن لأن الكتالوج صغير (~عشرات/مئات الأصناف)؛ بحث SQL + ذكاء الموديل كافٍ. يُضاف فقط لو كبر الكتالوج (YAGNI).
- **إنشاء طلب كامل + دفع داخل المحادثة** — البوت يضيف للسلة فقط، والعميل يكمل من شاشة الدفع العادية.
- **تشخيص فني عميق / إصلاح ذاتي** — البوت يرشّح قطعاً للشراء، لا يعطي إرشادات إصلاح خطيرة.

## 3. المعمارية (Architecture)

### تدفق النص (Text flow)
```
رسالة العميل
  → ChatController (POST /chat/message)
  → ChatService: يبني (system prompt + faults KB + tools + history)
  → LlmService (Gemini) ──[function call: search_parts]──> Prisma (items + supplierListings)
  → Gemini يصيغ الرد النهائي
  → رد نصّي + كروت قطع + إجراءات مقترحة
  → الواجهة
```

### تدفق الصورة (Image flow)
```
رفع صورة → POST /chat/image
  → تصغير الصورة (cost control)
  → Gemini vision: تحليل (نوع/ماركة/شكل/أبعاد تقريبية) → وصف منظّم
  → search_parts بالوصف
  → قطع مطابقة → رد + كروت
```

**القاعدة الذهبية:** البوت لا يرشّح أي قطعة لم ترجع فعلاً من `search_parts`/`get_part_details`. هذا يمنع التهيّؤات (hallucinations) ويضمن أن كل ترشيح قابل للشراء.

## 4. الباك إند — موديول `chat` (NestJS)

| المكوّن | المسؤولية |
|---|---|
| `ChatController` | نقاط النهاية؛ محمية بـ JWT العميل (لأن البوت يعمل على حسابه) |
| `ChatService` | حلقة التنسيق: بناء الـ prompt، استدعاء Gemini، تنفيذ الأدوات في حلقة حتى رد نهائي، إرجاع نتيجة منظّمة |
| `LlmService` (Gemini wrapper) | يغلّف `@google/genai`: توليد نصّي + function calling + vision. يركّز إعداد الموديل ومفتاح الـ API وإعادة المحاولة في مكان واحد |
| `tools/*.tool.ts` | تعريفات الأدوات (function declarations) + معالجاتها المرتبطة بـ Prisma |
| `knowledge/elevator-faults-kb.ts` | قاعدة معرفة الأعطال العربية (انظر §8) |
| `dto/*` | DTOs للطلبات/الردود |

### نقاط النهاية (API)

| Method | Path | الوصف | الحماية |
|---|---|---|---|
| `POST` | `/chat/message` | رسالة نصّية (+ `conversationId` اختياري) → رد + قطع + إجراءات | JWT عميل |
| `POST` | `/chat/image` | رفع صورة قطعة (multipart أو base64) → تحليل + قطع مطابقة | JWT عميل |
| `GET` | `/chat/conversations/:id` | تاريخ المحادثة | JWT عميل (صاحب المحادثة فقط) |

**عقد رد `/chat/message` (مقترح):**
```jsonc
{
  "conversationId": "uuid",
  "reply": "نص رد البوت بالعربي",
  "parts": [
    { "itemId": "...", "listingId": "...", "name": "...", "nameAr": "...",
      "price": 0, "inStock": true, "image": "url", "category": "..." }
  ],
  "actions": [
    { "type": "add_to_cart", "itemId": "...", "listingId": "...", "quantity": 1 }
  ]
}
```
الإجراءات **مقترحة فقط**؛ الواجهة لا تنفّذها إلا بتأكيد العميل.

## 5. الأدوات (Tools / function declarations)

| الأداة | المدخلات | السلوك |
|---|---|---|
| `search_parts` | `{ query, category?, brand? }` | بحث في `items` على (`name`, `nameAr`, `description`, `descriptionAr`, `specifications`) مع فلترة بالفئة/الماركة، وربط بـ `SupplierListing` لأرخص سعر متوفّر ومستوى المخزون. يرجّع أعلى 5 نتائج مع `itemId, listingId (أرخص عرض متوفّر), name, nameAr, price, inStock, image, category` |
| `get_part_details` | `{ itemId }` | تفاصيل كاملة + قائمة الموردين/الأسعار/المخزون |
| `list_categories` | — | الفئات المتاحة (لتوجيه بحث البوت) |
| `add_to_cart` | `{ itemId, quantity }` | **يتحقق** أن الصنف موجود وله مخزون متاح، ويرجّع حمولة إجراء `add_to_cart` (مع `listingId` المختار). **لا يعدّل** أي حالة على الخادم — السلة client-side |

**الفئات الفعلية في الكتالوج:** محركات (بتروس/بدون تروس)، أبواب (أوتوماتيك/نص أوتوماتيك)، لوحات تحكم (PLC/ميكروبروسيسور)، كابلات، قضبان، معدات سلامة، إكسسوارات.

## 6. السلة (Cart) — التكامل

السلة **client-side** (لا يوجد جدول `Cart`؛ مخزّنة في `frontend-client/lib/store/cart.store.ts`، على الأرجح Zustand). لذلك:

- أداة `add_to_cart` في الـ backend دورها **التحقق فقط** (وجود الصنف + المخزون) وإرجاع حمولة الإجراء.
- **الواجهة** هي التي تطبّق الإجراء على `cart.store.ts` — وفقط **بعد ضغط العميل على زرّ تأكيد** في كرت القطعة. لا إضافة تلقائية.

## 7. تحليل الصور (Vision)

1. العميل يرفع صورة عبر `/chat/image`.
2. الـ backend **يصغّر** الصورة قبل الإرسال لـ Gemini (توفير توكنز).
3. Gemini vision يحلّل: نوع القطعة، علامات الماركة، الشكل المميّز، أبعاد تقريبية → وصف منظّم.
4. الوصف يُمرّر إلى `search_parts` → ترجع القطع الأقرب → رد + كروت.

## 8. قاعدة معرفة الأعطال (Faults KB)

ملف `elevator-faults-kb.ts` يُضمّن في الـ system prompt (مع prompt caching لتوفير التكلفة). يربط صياغة العميل العامية → فئة القطعة في الكتالوج. مبني من مصادر مُتحقَّق منها (انظر §13) وقابل للتوسعة بمراجعة فني المصاعد.

| العطل (صياغة العميل) | السبب المحتمل | الفئة المرشّحة |
|---|---|---|
| المصعد واقف مابيتحركش لما أضغط دور | لوحة تحكم، كونتاكتور/ريلاي، أو قفل باب أمان | لوحات تحكم، معدات سلامة |
| صوت عالي/صرير/طقطقة وقت الحركة | محامل أو عجلات توجيه تالفة، تروس المحرك | محركات، قضبان، إكسسوارات |
| المصعد بيقف فوق/تحت مستوى الدور | إنكودر/حساس موضع، أو VFD باللوحة | لوحات تحكم، معدات سلامة |
| الباب مابيقفلش أو بيتأخر | حساس باب، موتور باب، أو قفل/PCB الباب | أبواب، لوحات تحكم |
| اهتزاز وعدم استقرار وقت الصعود/الهبوط | كابلات غير متوازنة، عجلات/محامل، نظام التوجيه | كابلات، قضبان، إكسسوارات |
| السرعة متقطعة أو بيقف فجأة في النص | VFD/لوحة، ملفات المحرك، أو التروس | محركات، لوحات تحكم |
| مابيستجبش للأزرار أو بيروح دور غلط | لوحة تحكم، حساسات الطوابق، توصيلات | لوحات تحكم، معدات سلامة |
| الإضاءة بتطفي والمصعد بيفصل | UPS/بطاريات طوارئ | إكسسوارات، معدات سلامة |

## 9. تخزين المحادثات (Persistence)

جدولان جديدان في Prisma:

- `ChatConversation` — `id`, `userId`, `createdAt`, `updatedAt`.
- `ChatMessage` — `id`, `conversationId`, `role` (`user`/`assistant`), `content`, `toolCalls` (Json?), `imageUrl` (String?), `createdAt`.

**الفائدة:** سجل تدقيق لإجراءات البوت على حساب العميل + تحليلات (أكثر الأعطال المسؤول عنها = إشارة طلب على قطع). migration واحد جديد.

## 10. الواجهة — تطبيق Montra (Next.js)

- **فقاعة شات عائمة** (RTL، بتصميم Montra «Premium Industrial» الموجود).
- قائمة رسائل + خانة كتابة + زرّ رفع صورة.
- القطع المرشّحة تظهر **ككروت** `PartCard` (صورة، اسم عربي، سعر، توفّر، زرّ «أضف للسلة»).
- زرّ «أضف للسلة» يطبّق الإجراء على `cart.store.ts` (تأكيد صريح).

**ملفات الواجهة:**
```
frontend-client/components/chat/ChatWidget.tsx
frontend-client/components/chat/PartCard.tsx
frontend-client/lib/api/chat.ts
```

## 11. الأمان والتكلفة

- **تأكيد قبل أي إجراء** — الإضافة للسلة بزرّ صريح، لا تلقائية.
- **Rate limiting** على نقاط الشات (استخدام بنية الـ throttling الموجودة).
- **حصر النطاق** — system prompt يقصر البوت على مجال قطع المصاعد.
- **منع التهيّؤ** — الترشيح حصراً مما يرجع من أدوات البحث.
- **توفير التكلفة:** prompt caching للـ (system prompt + faults KB)، تصغير الصور، حد أقصى لطول المحادثة المُرسلة.
- **مفتاح API** عبر متغيّر بيئة (`GEMINI_API_KEY`)، لا يُكتب في الكود.

## 12. الملفات الجديدة (تقريباً)

```
backend/src/chat/
  chat.module.ts
  chat.controller.ts
  chat.service.ts
  llm/gemini.service.ts          # LlmService
  tools/search-parts.tool.ts
  tools/part-details.tool.ts
  tools/add-to-cart.tool.ts
  tools/list-categories.tool.ts
  knowledge/elevator-faults-kb.ts
  dto/chat-message.dto.ts, dto/chat-image.dto.ts
backend/prisma/schema.prisma     # +ChatConversation, +ChatMessage
backend/prisma/migrations/...    # migration جديد
frontend-client/components/chat/ChatWidget.tsx
frontend-client/components/chat/PartCard.tsx
frontend-client/lib/api/chat.ts
```

## 13. المراحل (Phases)

1. **MVP:** بحث نصّي بالعطل + ترشيح + كروت قطع + إضافة للسلة (تطبيق Montra) + faults KB + الأدوات.
2. **الصور:** تحليل صورة القطعة → مطابقة.
3. **التخزين والتحليلات:** `ChatConversation`/`ChatMessage` + لوحة تحليلات بسيطة للأدمن (اختياري).
4. **واتساب** (لاحقاً) — نفس الـ backend، واجهة جديدة.
5. **بحث دلالي** (لو كبر الكتالوج) — embeddings + تشابه.

## 14. المخاطر / أسئلة مفتوحة

- **دقة الفئات في `search_parts`:** لو وصف العميل غامض، قد يبحث البوت في فئة خاطئة. التخفيف: `list_categories` + توجيه في الـ system prompt + إرجاع نتائج من أكثر من فئة عند الشك.
- **آلية رفع الصورة:** يُحدَّد أثناء التنفيذ (multipart مع `FileInterceptor` أم base64 مباشرة) بما يتوافق مع بنية الرفع الحالية.
- **حدود معدّل Gemini والتكلفة الفعلية:** تُراقَب بعد الإطلاق وتُضبط (تصغير الصور، طول المحادثة، caching).
- **جودة التشخيص في الأعطال المعقّدة:** إن لزم، توجيه ذكي (hybrid) — موديل أقوى للحالات الصعبة فقط.

**المصادر المرجعية لقاعدة الأعطال:**
- Potensilift — 6 Common Elevator Faults: https://potensilift.com/6-common-elevator-problems-and-how-to-solve-them/
- متجر السقاف — أشهر 5 أعطال تصيب المصاعد: https://alsaggaf.sa/ar/blog/أعطال-تصيب-المصاعد/a-1517658094
- Elevator World — Motor & VFD Diagnosis: https://elevatorworld.com/article/elevator-motor-and-vfd-diagnosis/
