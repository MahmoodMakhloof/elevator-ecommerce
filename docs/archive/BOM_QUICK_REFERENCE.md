# BOM System Quick Reference

## 🎯 What Changed?

**Before**: Users typed generic roles like "Landing Door"  
**After**: Users select actual items from catalog like "KONE Automatic Landing Door Model X"

## 🔧 For Developers

### Frontend: Adding a BOM Item

```typescript
// OLD WAY ❌
await apiClient.addBomItem(projectId, {
  category: "DOOR",
  productRole: "Landing Door",
  quantity: 6,
  unit: "PCS"
});

// NEW WAY ✅
await apiClient.addBomItem(projectId, {
  itemId: "item-uuid-here",  // Required: Select from catalog
  quantity: 6,
  unit: "PCS"
  // category and productRole auto-populated
});
```

### Backend: BOM Item Response

```typescript
// Response now includes item details
{
  id: "bom-123",
  itemId: "item-456",
  quantity: 6,
  unit: "PCS",
  category: "DOOR",  // Auto-populated
  productRole: "KONE Automatic Landing Door",  // Auto-populated
  item: {  // ✨ NEW: Full item details
    id: "item-456",
    name: "KONE Automatic Landing Door",
    category: { name: "Doors" },
    finalPrice: 850,
    stockAvailability: { totalStock: 25, isAvailable: true }
  }
}
```

### Component Usage

```tsx
import { BOMItemSelector } from "@/components/projects/BOMItemSelector";

<BOMItemSelector
  value={selectedItemId}
  onChange={(itemId, item) => {
    // itemId: string
    // item: Full item object with details
    setSelectedItemId(itemId);
  }}
  categoryFilter={optionalCategoryId}
/>
```

## 👤 For Users

### Creating a BOM

1. **Click** "Add Item" button
2. **Search** for item (e.g., "landing door")
3. **Select** item from dropdown
4. **Enter** quantity
5. **Choose** unit (PCS, SET, M, KG)
6. **Save**

### Editing a BOM Item

1. **Click** edit icon (pencil)
2. **Change** item selection if needed
3. **Update** quantity or unit
4. **Save** (checkmark) or **Cancel** (X)

### What You See

```
┌─────────────────────────────────────────────────┐
│ 📦 KONE Automatic Landing Door                  │
│    Category: Doors                              │
│    Quantity: 6 PCS                              │
│    💰 $850/pc  📊 In Stock (25)                 │
└─────────────────────────────────────────────────┘
```

## 🔍 Key Files Changed

### Frontend
- `frontend-client/components/projects/BOMItemSelector.tsx` ⭐ NEW
- `frontend-client/components/projects/BOMTable.tsx` ✏️ UPDATED
- `frontend-client/lib/types/index.ts` ✏️ UPDATED
- `frontend-client/lib/api/client.ts` ✏️ UPDATED

### Backend
- `backend/src/projects/dto/bom-item.dto.ts` ✏️ UPDATED
- `backend/src/projects/projects.service.ts` ✏️ UPDATED

## 📝 API Endpoints

### Add BOM Item
```http
POST /api/v1/projects/:projectId/bom-items
Content-Type: application/json

{
  "itemId": "uuid",
  "quantity": 10,
  "unit": "PCS"
}
```

### Update BOM Item
```http
PUT /api/v1/projects/:projectId/bom-items/:bomItemId
Content-Type: application/json

{
  "itemId": "new-uuid",  // Optional
  "quantity": 12,
  "unit": "SET"
}
```

### Get Project (includes BOM with items)
```http
GET /api/v1/projects/:projectId
```

## ⚠️ Important Notes

### Required Field
- `itemId` is **required** for new BOM items
- Must be a valid UUID from items catalog
- System validates item exists

### Auto-Populated Fields
- `category`: Derived from item's category
- `productRole`: Derived from item's name
- Can be overridden if needed

### Backward Compatibility
- Old BOM items without `itemId` still work
- They won't have pricing/stock info
- Users should update them manually

## 🐛 Common Issues

### "Item not found"
- ✅ Check itemId is valid UUID
- ✅ Verify item exists in catalog
- ✅ Ensure item is active

### Item selector not loading
- ✅ Check API connection
- ✅ Verify user has permissions
- ✅ Check browser console for errors

### Category mismatch
- ✅ Category auto-mapped from item
- ✅ Check `mapCategoryToBOMCategory()` logic
- ✅ Can override manually if needed

## 📚 Documentation

- **Full Guide**: `BOM_ITEMS_MIGRATION_GUIDE.md`
- **Comparison**: `BOM_SYSTEM_COMPARISON.md`
- **Summary**: `BOM_IMPLEMENTATION_SUMMARY.md`

## 🎯 Quick Commands

```bash
# Backend: Run migration
cd backend
npx prisma migrate deploy

# Frontend: Check types
cd frontend-client
npm run type-check

# Test API
curl -X POST http://localhost:4422/api/v1/projects/{id}/bom-items \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"itemId":"uuid","quantity":10,"unit":"PCS"}'
```

## ✅ Testing Checklist

Quick tests to verify everything works:

- [ ] Open project page
- [ ] Click "Add Item" in BOM table
- [ ] Search for an item
- [ ] Select item from dropdown
- [ ] Enter quantity and unit
- [ ] Save item
- [ ] Verify item appears in table with name and category
- [ ] Edit the item
- [ ] Change quantity
- [ ] Save changes
- [ ] Confirm BOM
- [ ] Browse matching items

## 🚀 Deployment

```bash
# 1. Deploy backend
cd backend && npm run build && npm run start:prod

# 2. Deploy frontend
cd frontend-client && npm run build && npm start

# 3. Verify
# - Test item selector
# - Create new BOM
# - Check API responses
```

---

**Quick Help**: If stuck, check `BOM_ITEMS_MIGRATION_GUIDE.md` for detailed instructions.
