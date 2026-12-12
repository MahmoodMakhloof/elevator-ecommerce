# BOM Item Selector - Debug Guide

## Issue: "No items found" when adding new item

### What Changed
The `BOMItemSelector` now:
1. Shows all available items from the catalog
2. Excludes items already in the BOM list
3. Allows the currently selected item when editing (so you can keep the same item)

### Debug Steps

#### 1. Check Browser Console
Open browser console (F12) and look for these logs:

```
BOMItemSelector: Loaded items: X
BOMItemSelector state: {
  totalItems: X,
  filteredItems: Y,
  excludedCount: Z,
  searchTerm: ""
}
```

**What to check:**
- `totalItems`: Should be > 0 (items in your catalog)
- `filteredItems`: Should be > 0 (items after filtering)
- `excludedCount`: Number of items already in BOM

#### 2. Check API Response
In browser console, run:

```javascript
// Check if items API is working
fetch('http://localhost:4422/api/v1/client/items?limit=1000', {
  headers: {
    'Authorization': 'Bearer ' + localStorage.getItem('token')
  }
})
.then(r => r.json())
.then(data => {
  console.log('API Response:', data);
  console.log('Items count:', data.data?.length || data.length);
});
```

**Expected response:**
```json
{
  "data": [
    {
      "id": "item-uuid",
      "name": "Item Name",
      "category": { "name": "Category" },
      ...
    }
  ],
  "meta": {
    "total": 10,
    "page": 1,
    ...
  }
}
```

#### 3. Check Database
Run this SQL query:

```sql
-- Check how many items exist
SELECT COUNT(*) as total_items FROM items WHERE isActive = true;

-- Check items with details
SELECT 
  i.id,
  i.name,
  c.name as category_name,
  i.isActive
FROM items i
LEFT JOIN categories c ON i.categoryId = c.id
LIMIT 10;
```

**Expected:** Should return items

#### 4. Check BOM Items
In browser console:

```javascript
// Check current BOM items
console.log('Current BOM items:', 
  document.querySelector('[data-bom-table]')?.textContent
);
```

### Common Scenarios

#### Scenario 1: No items in catalog
**Symptom:** `totalItems: 0`

**Solution:**
1. Add items to your catalog first
2. Go to admin panel → Items → Add Item
3. Or seed database with sample items

#### Scenario 2: All items already in BOM
**Symptom:** `totalItems: 5, filteredItems: 0, excludedCount: 5`

**Solution:**
- This is correct behavior
- All available items are already in BOM
- Add more items to catalog or remove some from BOM

#### Scenario 3: API returns empty
**Symptom:** `totalItems: 0` but database has items

**Solution:**
1. Check API endpoint is correct
2. Check authentication token is valid
3. Check backend is running
4. Check CORS settings

#### Scenario 4: Items not loading
**Symptom:** Selector shows loading forever

**Solution:**
1. Check network tab for failed requests
2. Check backend logs for errors
3. Verify API_URL is correct

### Testing Checklist

- [ ] Open browser console
- [ ] Navigate to project page
- [ ] Click "Add Item" in BOM table
- [ ] Check console logs for item count
- [ ] Verify items appear in dropdown
- [ ] Search for an item
- [ ] Select an item
- [ ] Save item
- [ ] Try adding another item
- [ ] Verify first item is excluded from list

### Expected Behavior

#### When Adding First Item
```
Console:
  BOMItemSelector: Loaded items: 10
  BOMItemSelector state: {
    totalItems: 10,
    filteredItems: 10,
    excludedCount: 0,
    searchTerm: ""
  }

Dropdown:
  ✓ Shows all 10 items
  ✓ Search works
  ✓ Can select any item
```

#### When Adding Second Item
```
Console:
  BOMItemSelector: Loaded items: 10
  BOMItemSelector state: {
    totalItems: 10,
    filteredItems: 9,
    excludedCount: 1,
    searchTerm: ""
  }

Dropdown:
  ✓ Shows 9 items (excludes first item)
  ✓ First item not in list
  ✓ Can select from remaining 9
```

#### When Editing Item
```
Console:
  BOMItemSelector: Loaded items: 10
  BOMItemSelector state: {
    totalItems: 10,
    filteredItems: 10,
    excludedCount: 1,
    searchTerm: ""
  }

Dropdown:
  ✓ Shows 10 items (includes current item)
  ✓ Current item is pre-selected
  ✓ Can change to any other item
```

### Quick Fixes

#### Fix 1: Reload Items
```javascript
// In browser console
window.location.reload();
```

#### Fix 2: Clear Cache
```bash
# Clear Next.js cache
rm -rf .next
npm run dev
```

#### Fix 3: Check Backend
```bash
# Restart backend
cd backend
npm run start:dev

# Check health
curl http://localhost:4422/api/v1/health
```

#### Fix 4: Seed Database
```bash
# Add sample items
cd backend
npx prisma db seed
```

### API Endpoint Check

```bash
# Test items endpoint
curl -X GET "http://localhost:4422/api/v1/client/items?limit=10" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json"

# Expected response
{
  "data": [...],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": X,
    "totalPages": Y
  }
}
```

### Component Props Check

The `BOMItemSelector` receives these props:

```typescript
<BOMItemSelector
  value={selectedItemId}           // Current selected item (for editing)
  onChange={(itemId, item) => {}}  // Callback when item selected
  excludeItemIds={[...]}           // Array of item IDs to exclude
  categoryFilter={categoryId}      // Optional: filter by category
/>
```

**Verify in BOMTable:**
- `excludeItemIds` is an array of strings
- Contains itemIds from current BOM items
- Excludes the item being edited

### Still Not Working?

1. **Check console for errors**
   - Red errors in console?
   - Network errors?
   - API errors?

2. **Check network tab**
   - Is `/api/v1/client/items` being called?
   - What's the response status?
   - What's the response body?

3. **Check backend logs**
   ```bash
   tail -f backend/logs/app.log
   ```

4. **Verify database**
   ```sql
   SELECT * FROM items LIMIT 5;
   ```

5. **Test API directly**
   ```bash
   curl http://localhost:4422/api/v1/client/items
   ```

### Contact Support

If still having issues, provide:
1. Console logs (screenshot)
2. Network tab (screenshot)
3. Database item count
4. Backend logs
5. Steps to reproduce

---

**Last Updated:** January 19, 2026
