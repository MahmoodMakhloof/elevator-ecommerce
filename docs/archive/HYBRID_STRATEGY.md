# Hybrid Assignment Strategy (استراتيجية التعيين الهجينة)

## Overview (نظرة عامة)

The Hybrid Assignment Strategy combines the best of both worlds: **Most Availability** for the first SubOrder and **Best Per Item** for remaining items.

تجمع الاستراتيجية الهجينة بين أفضل ما في الاستراتيجيتين: **الأكثر توفراً** للطلب الفرعي الأول و **الأفضل لكل منتج** للمنتجات المتبقية.

---

## How It Works (كيف تعمل)

### Step 1: First SubOrder - Most Availability
**الخطوة الأولى: الطلب الفرعي الأول - الأكثر توفراً**

When an order is created, the system:
1. Finds the trader with the **most items available** (highest combined score of availability + quality)
2. Creates a SubOrder with all items that trader can fulfill
3. Assigns it to that trader (automatically or manually based on assignment mode)

عند إنشاء طلب، يقوم النظام بـ:
1. إيجاد التاجر الذي لديه **أكبر عدد من المنتجات المتوفرة** (أعلى نقاط مجمعة من التوفر + الجودة)
2. إنشاء طلب فرعي بكل المنتجات التي يمكن للتاجر توفيرها
3. تعيينه لذلك التاجر (تلقائياً أو يدوياً حسب وضع التعيين)

**Example (مثال):**
```
Order Items: A, B, C, D, E, F

Traders:
- Trader #1: has [A, B, C] (avg score: 85)
- Trader #2: has [A, B] (avg score: 90)
- Trader #3: has [C, D, E] (avg score: 80)
- Trader #4: has [F] (avg score: 95)

Combined Scores (60% availability + 40% quality):
- Trader #1: (3 × 0.6) + (85 × 0.4) = 1.8 + 34 = 35.8 ✅ BEST
- Trader #2: (2 × 0.6) + (90 × 0.4) = 1.2 + 36 = 37.2
- Trader #3: (3 × 0.6) + (80 × 0.4) = 1.8 + 32 = 33.8

Result: SubOrder #1 → Trader #1 with [A, B, C]
Remaining: [D, E, F]
```

---

### Step 2: Remaining Items - Best Per Item
**الخطوة الثانية: المنتجات المتبقية - الأفضل لكل منتج**

After the first SubOrder is **accepted**, the system:
1. Finds the **best trader for each remaining item** (highest supplierScore)
2. Groups items by trader
3. Creates SubOrders for each trader group
4. Assigns them **sequentially** (one at a time)

بعد **قبول** الطلب الفرعي الأول، يقوم النظام بـ:
1. إيجاد **أفضل تاجر لكل منتج متبقي** (أعلى نقاط supplierScore)
2. تجميع المنتجات حسب التاجر
3. إنشاء طلبات فرعية لكل مجموعة تاجر
4. تعيينها **بالتسلسل** (واحد تلو الآخر)

**Continuing Example (متابعة المثال):**
```
Remaining Items: [D, E, F]

Best Trader Per Item:
- D → Trader #3 (score: 88)
- E → Trader #3 (score: 87)
- F → Trader #4 (score: 95)

Grouped by Trader:
- Trader #3: [D, E] (avg score: 87.5)
- Trader #4: [F] (avg score: 95)

Result:
- SubOrder #2 → Trader #3 with [D, E] (assigned first, higher avg score)
- SubOrder #3 → Trader #4 with [F] (assigned after #2 is accepted)
```

---

## Rejection Handling (معالجة الرفض)

When a trader **rejects** a SubOrder in hybrid mode:
1. That trader is **excluded** from future assignments for this order
2. System uses **Best Per Item** strategy to reassign unassigned items
3. Finds best trader for each item (excluding rejected traders)
4. Creates new SubOrders and assigns sequentially

عندما **يرفض** تاجر طلب فرعي في الوضع الهجين:
1. يتم **استبعاد** ذلك التاجر من التعيينات المستقبلية لهذا الطلب
2. يستخدم النظام استراتيجية **الأفضل لكل منتج** لإعادة تعيين المنتجات غير المعينة
3. يجد أفضل تاجر لكل منتج (باستثناء التجار المرفوضين)
4. ينشئ طلبات فرعية جديدة ويعينها بالتسلسل

**Example (مثال):**
```
If Trader #1 rejects SubOrder #1 [A, B, C]:

1. Exclude Trader #1 from future assignments
2. Find best trader for each item (excluding #1):
   - A → Trader #2 (score: 90)
   - B → Trader #2 (score: 88)
   - C → Trader #3 (score: 85)
   - D → Trader #3 (score: 88)
   - E → Trader #3 (score: 87)
   - F → Trader #4 (score: 95)

3. Group by trader:
   - Trader #2: [A, B] (avg: 89)
   - Trader #3: [C, D, E] (avg: 86.67)
   - Trader #4: [F] (avg: 95)

4. Create SubOrders sequentially:
   - SubOrder #2 → Trader #2 [A, B]
   - SubOrder #3 → Trader #3 [C, D, E] (after #2 accepted)
   - SubOrder #4 → Trader #4 [F] (after #3 accepted)
```

---

## Benefits (المميزات)

### ✅ Combines Best of Both Strategies
**يجمع أفضل ما في الاستراتيجيتين**

- **First SubOrder**: Reduces number of shipments by assigning most items to one trader
  - **الطلب الأول**: يقلل عدد الشحنات بتعيين أكبر عدد من المنتجات لتاجر واحد
  
- **Remaining Items**: Ensures best quality/price for each remaining item
  - **المنتجات المتبقية**: يضمن أفضل جودة/سعر لكل منتج متبقي

### ✅ Flexible Rejection Handling
**معالجة مرنة للرفض**

- Automatically switches to Best Per Item after rejection
  - يتحول تلقائياً إلى الأفضل لكل منتج بعد الرفض
  
- Excludes rejected traders from future assignments
  - يستبعد التجار المرفوضين من التعيينات المستقبلية

### ✅ Sequential Assignment
**التعيين التسلسلي**

- Creates SubOrders one at a time
  - ينشئ الطلبات الفرعية واحداً تلو الآخر
  
- Next SubOrder is created only after previous one is accepted
  - الطلب الفرعي التالي يُنشأ فقط بعد قبول السابق

---

## Configuration (الإعدادات)

### System Settings (إعدادات النظام)

```typescript
{
  // Assignment Strategy
  assignment_strategy: "hybrid",
  
  // Assignment Mode (automatic or manual)
  order_assignment_mode: "automatic",
  
  // Scoring Weights for First SubOrder (Most Availability)
  assignment_availability_weight: 0.6,  // 60% weight for item count
  assignment_quality_weight: 0.4,       // 40% weight for quality score
}
```

### Frontend Toggle (التبديل في الواجهة)

In Admin Dashboard → Orders page:
- Click "Next: Hybrid" button to switch to Hybrid strategy
- Cycles through: Best Per Item → Most Availability → Hybrid → Best Per Item

في لوحة الإدارة → صفحة الطلبات:
- اضغط على زر "Next: Hybrid" للتبديل إلى الاستراتيجية الهجينة
- يتنقل بين: الأفضل لكل منتج → الأكثر توفراً → هجين → الأفضل لكل منتج

---

## Workflow Diagram (مخطط سير العمل)

```
Order Created
     ↓
[Hybrid Strategy]
     ↓
┌─────────────────────────────────────┐
│ Step 1: Most Availability           │
│ - Find trader with most items       │
│ - Create SubOrder #1                │
│ - Assign to best trader             │
└─────────────────────────────────────┘
     ↓
  Accepted?
     ↓ YES
┌─────────────────────────────────────┐
│ Step 2: Best Per Item               │
│ - Find best trader for each item    │
│ - Group items by trader             │
│ - Create SubOrder #2 (best quality) │
│ - Assign sequentially               │
└─────────────────────────────────────┘
     ↓
  Accepted?
     ↓ YES
┌─────────────────────────────────────┐
│ Step 3: Continue Best Per Item      │
│ - Create SubOrder #3                │
│ - Assign next trader group          │
└─────────────────────────────────────┘
     ↓
  All Items Assigned ✅


If Rejected at Any Step:
     ↓
┌─────────────────────────────────────┐
│ Rejection Handling                  │
│ - Exclude rejected trader           │
│ - Use Best Per Item for remaining   │
│ - Create new SubOrders              │
│ - Assign sequentially               │
└─────────────────────────────────────┘
```

---

## Code Implementation (تنفيذ الكود)

### Backend Files Modified:
1. **`backend/src/sub-orders/sub-orders.service.ts`**
   - Added `findTradersForItemsUsingBestPerItem()` method
   - Updated `assignRemainingItems()` to support hybrid mode
   - Added `assignRemainingItemsUsingBestPerItem()` method
   - Updated `processUnassignedItemsAfterRejection()` to support hybrid mode
   - Added `processUnassignedItemsUsingBestPerItem()` method
   - Updated `rejectSubOrder()` to handle hybrid strategy

### Frontend Files Modified:
1. **`frontend-admin/app/dashboard/orders/page.tsx`**
   - Added "hybrid" to assignment strategy type
   - Updated toggle button to cycle through 3 strategies
   - Added description for hybrid strategy
   - Updated UI to show strategy details

---

## Testing (الاختبار)

### Test Scenario 1: Normal Flow
1. Create order with items A, B, C, D, E, F
2. Set strategy to "hybrid"
3. Verify first SubOrder uses Most Availability
4. Accept first SubOrder
5. Verify remaining SubOrders use Best Per Item
6. Accept all SubOrders
7. Verify all items assigned

### Test Scenario 2: Rejection Flow
1. Create order with items A, B, C, D, E, F
2. Set strategy to "hybrid"
3. First SubOrder assigned to Trader #1
4. Trader #1 rejects
5. Verify Trader #1 excluded from future assignments
6. Verify new SubOrders created using Best Per Item
7. Verify items reassigned to other traders

---

## Comparison with Other Strategies (مقارنة مع الاستراتيجيات الأخرى)

| Feature | Best Per Item | Most Availability | **Hybrid** |
|---------|--------------|-------------------|-----------|
| First SubOrder | Best trader per item | Most items trader | **Most items trader** ✅ |
| Remaining Items | Best trader per item | Most items trader | **Best trader per item** ✅ |
| Number of SubOrders | Many (one per trader) | Few (grouped by availability) | **Balanced** ✅ |
| Quality | Highest | Good | **High** ✅ |
| Shipment Cost | Higher (many shipments) | Lower (few shipments) | **Balanced** ✅ |
| Rejection Handling | Reassign same SubOrder | Create new with subset | **Best Per Item for remaining** ✅ |

---

## Summary (الملخص)

The Hybrid Strategy provides the **best balance** between:
- **Efficiency** (fewer SubOrders initially)
- **Quality** (best traders for remaining items)
- **Flexibility** (smart rejection handling)

الاستراتيجية الهجينة توفر **أفضل توازن** بين:
- **الكفاءة** (عدد أقل من الطلبات الفرعية في البداية)
- **الجودة** (أفضل التجار للمنتجات المتبقية)
- **المرونة** (معالجة ذكية للرفض)

**Use Hybrid when you want:**
- To minimize initial shipments
- To ensure best quality for all items
- Smart rejection handling with excluded traders

**استخدم الهجين عندما تريد:**
- تقليل الشحنات الأولية
- ضمان أفضل جودة لكل المنتجات
- معالجة ذكية للرفض مع استبعاد التجار المرفوضين

