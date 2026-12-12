# BOM System Troubleshooting Guide

## Common Issues and Solutions

### ❌ Error: "items.filter is not a function"

**Symptom**: Error occurs when clicking "Add Item" or "Edit" in BOM table

**Error Message**:
```
Uncaught TypeError: items.filter is not a function
at BOMItemSelector (BOMItemSelector.tsx:62:31)
```

**Root Cause**: 
The API response for `getItems()` returns a paginated response object `{ data: [], meta: {} }` instead of a plain array.

**Solution**: ✅ FIXED
Updated `BOMItemSelector.tsx` to handle both response formats:

```typescript
// Handle both paginated response and direct array
const itemsData = Array.isArray(response) 
  ? response 
  : (response.data || []);
setItems(itemsData);
```

Also added safety check for filter operation:
```typescript
const filteredItems = Array.isArray(items) 
  ? items.filter((item) => /* ... */)
  : [];
```

---

### ❌ Error: "Cannot read property 'name' of undefined"

**Symptom**: BOM table shows "Unknown Item" or crashes when displaying items

**Root Cause**: 
Backend response doesn't include item details in BOM items

**Solution**:
1. Ensure backend includes item in response:
```typescript
// In projects.service.ts
bomItems: {
  include: {
    item: {
      include: {
        category: true,
      },
    },
  },
}
```

2. Check API response includes item:
```json
{
  "bomItems": [
    {
      "id": "bom-123",
      "itemId": "item-456",
      "item": {  // ← Must be present
        "id": "item-456",
        "name": "KONE Door",
        "category": { "name": "Doors" }
      }
    }
  ]
}
```

---

### ❌ Error: "Item not found" when adding BOM item

**Symptom**: Error toast appears after selecting item and clicking save

**Root Cause**: 
- Item doesn't exist in database
- ItemId is invalid UUID
- Item was deleted

**Solution**:
1. Verify item exists:
```bash
# Check in database
SELECT * FROM items WHERE id = 'your-item-uuid';
```

2. Check item is active:
```typescript
// Items should be active
isActive: true
```

3. Verify API response:
```bash
curl http://localhost:4422/api/v1/client/items
```

---

### ❌ Item selector shows no items

**Symptom**: Dropdown is empty or shows "No items found"

**Root Cause**: 
- No items in catalog
- API error
- Permission issue

**Solution**:
1. Check browser console for errors
2. Verify API endpoint:
```bash
curl -H "Authorization: Bearer YOUR_TOKEN" \
  http://localhost:4422/api/v1/client/items
```

3. Check database has items:
```sql
SELECT COUNT(*) FROM items WHERE isActive = true;
```

4. Verify user has permission to view items

---

### ❌ Category shows as "N/A" or wrong category

**Symptom**: BOM table shows incorrect category for items

**Root Cause**: 
- Item doesn't have category
- Category mapping logic issue

**Solution**:
1. Ensure item has category:
```typescript
item: {
  category: {
    id: "cat-123",
    name: "Doors"
  }
}
```

2. Check category mapping in `projects.service.ts`:
```typescript
private mapCategoryToBOMCategory(categoryName: string): BOMCategory {
  const normalized = categoryName.toUpperCase();
  
  if (normalized.includes("DOOR")) return "DOOR";
  if (normalized.includes("MACHINE")) return "MACHINE";
  // ... etc
  
  return "ACCESSORY"; // Default
}
```

---

### ❌ BOM confirmation fails

**Symptom**: Error when clicking "Confirm BOM"

**Root Cause**: 
- No BOM items
- Missing itemId on BOM items
- Backend validation error

**Solution**:
1. Ensure BOM has at least one item
2. Check all items have valid itemId:
```typescript
bomItems.every(item => item.itemId !== null)
```

3. Check backend logs for validation errors

---

### ❌ Old BOM items don't show item details

**Symptom**: BOM items created before update show "Unknown Item"

**Root Cause**: 
Old BOM items don't have itemId (backward compatibility)

**Solution**:
This is expected behavior. Options:
1. Edit old items and select actual items
2. Keep as-is (they still work)
3. Run migration script to update old items

---

### ❌ Search in item selector not working

**Symptom**: Typing in search box doesn't filter items

**Root Cause**: 
- Search state not updating
- Filter logic issue

**Solution**:
Check search implementation:
```typescript
const filteredItems = items.filter((item) =>
  search
    ? item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.description?.toLowerCase().includes(search.toLowerCase())
    : true
);
```

---

### ❌ Performance issues with large item catalogs

**Symptom**: Item selector is slow or freezes

**Root Cause**: 
Loading too many items at once (1000+)

**Solution**:
1. Implement pagination in item selector
2. Add debounce to search
3. Lazy load items on scroll
4. Cache items in local state

**Temporary Workaround**:
Use search to filter items before selecting

---

## Debugging Tips

### Check API Response
```javascript
// In browser console
const response = await fetch('http://localhost:4422/api/v1/client/items', {
  headers: {
    'Authorization': 'Bearer ' + localStorage.getItem('token')
  }
});
const data = await response.json();
console.log(data);
```

### Check Component State
```typescript
// Add to BOMItemSelector
useEffect(() => {
  console.log('Items loaded:', items);
  console.log('Is array?', Array.isArray(items));
}, [items]);
```

### Check Backend Logs
```bash
# Backend logs
tail -f backend/logs/app.log

# Or if using PM2
pm2 logs backend
```

### Check Database
```sql
-- Check BOM items
SELECT 
  bi.id,
  bi.itemId,
  i.name as item_name,
  c.name as category_name
FROM bom_items bi
LEFT JOIN items i ON bi.itemId = i.id
LEFT JOIN categories c ON i.categoryId = c.id
WHERE bi.projectId = 'your-project-id';
```

---

## Quick Fixes

### Reset Component State
```typescript
// If item selector is stuck, reset it
setItems([]);
setSearch("");
setSelectedItem(null);
loadItems();
```

### Clear Browser Cache
```bash
# Clear Next.js cache
rm -rf .next
npm run dev
```

### Restart Backend
```bash
cd backend
npm run start:dev
```

---

## Getting Help

### Information to Provide
1. Error message (full stack trace)
2. Browser console logs
3. Network tab (API requests/responses)
4. Backend logs
5. Steps to reproduce

### Useful Commands
```bash
# Check backend is running
curl http://localhost:4422/api/v1/health

# Check items endpoint
curl http://localhost:4422/api/v1/client/items

# Check specific project
curl -H "Authorization: Bearer TOKEN" \
  http://localhost:4422/api/v1/projects/PROJECT_ID
```

---

## Prevention

### Best Practices
1. Always validate API responses
2. Handle both array and paginated responses
3. Add null checks for nested properties
4. Use TypeScript for type safety
5. Add error boundaries in React
6. Log errors to monitoring service

### Code Review Checklist
- [ ] API response handling
- [ ] Array operations have safety checks
- [ ] Null/undefined checks for nested properties
- [ ] Error handling with try/catch
- [ ] Loading states implemented
- [ ] User feedback (toasts/messages)

---

**Last Updated**: January 19, 2026  
**Status**: Active troubleshooting guide
