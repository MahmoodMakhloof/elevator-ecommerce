# Check Items in Database

## Quick Check

Run this in your browser console to test the API directly:

```javascript
// Test the items API
fetch('http://localhost:4422/api/v1/client/items?limit=10', {
  headers: {
    'Authorization': 'Bearer ' + localStorage.getItem('token')
  }
})
.then(r => r.json())
.then(data => {
  console.log('=== ITEMS API TEST ===');
  console.log('Response:', data);
  console.log('Items count:', data.data?.length || data.length || 0);
  console.log('First item:', data.data?.[0] || data[0]);
})
.catch(err => console.error('API Error:', err));
```

## Database Check

### Option 1: Using Prisma Studio
```bash
cd backend
npx prisma studio
```
Then navigate to the `items` table and check if there are any records.

### Option 2: Using SQL
```bash
cd backend
npx prisma db execute --stdin <<EOF
SELECT COUNT(*) as total FROM items;
SELECT * FROM items LIMIT 5;
EOF
```

### Option 3: Using MySQL Client
```bash
mysql -u your_user -p your_database
```
```sql
SELECT COUNT(*) as total FROM items;
SELECT id, name, categoryId FROM items LIMIT 10;
```

## Expected Results

### If Items Exist
You should see:
```json
{
  "data": [
    {
      "id": "uuid-here",
      "name": "Item Name",
      "category": {
        "id": "cat-uuid",
        "name": "Category Name"
      },
      "finalPrice": 100,
      "stockAvailability": {
        "totalStock": 50,
        "isAvailable": true
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 5,
    "totalPages": 1
  }
}
```

### If No Items Exist
You'll see:
```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 0,
    "totalPages": 0
  }
}
```

## Solution: Add Items to Catalog

If you have no items, you need to add them first:

### Option 1: Using Admin Panel
1. Go to admin panel
2. Navigate to Items section
3. Click "Add Item"
4. Fill in details:
   - Name
   - Category
   - Description
   - Specifications
5. Save

### Option 2: Using Seed Script
```bash
cd backend
npm run seed
```

### Option 3: Create Items via API
```bash
# Example: Create a door item
curl -X POST http://localhost:4422/api/v1/admin/items \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "KONE Automatic Landing Door",
    "nameAr": "باب هبوط أوتوماتيكي KONE",
    "description": "900mm width, stainless steel",
    "categoryId": "YOUR_CATEGORY_ID",
    "brand": "KONE",
    "specifications": {
      "width": "900mm",
      "type": "automatic",
      "material": "stainless steel"
    }
  }'
```

## Understanding Your Current BOM

Your BOM shows `excludedCount: 4`, which means you have 4 BOM items. These were likely created with the OLD system using:
- Category (DOOR, MACHINE, etc.)
- Role (text like "Landing Door")
- No itemId

### Check Your Current BOM Items

In browser console:
```javascript
// Get current project
fetch('http://localhost:4422/api/v1/projects/YOUR_PROJECT_ID', {
  headers: {
    'Authorization': 'Bearer ' + localStorage.getItem('token')
  }
})
.then(r => r.json())
.then(data => {
  console.log('=== BOM ITEMS ===');
  console.log('BOM Items:', data.bomItems);
  data.bomItems?.forEach((item, i) => {
    console.log(`Item ${i + 1}:`, {
      id: item.id,
      itemId: item.itemId,
      category: item.category,
      productRole: item.productRole,
      hasActualItem: !!item.item
    });
  });
});
```

## Migration Path

If your BOM items don't have `itemId`:

### Option 1: Update Existing BOM Items
1. Create items in catalog first
2. Edit each BOM item
3. Select the corresponding item from catalog
4. Save

### Option 2: Start Fresh
1. Create items in catalog
2. Delete old BOM items
3. Add new BOM items using item selector

### Option 3: Keep Old Items
- Old BOM items will continue to work
- They just won't have pricing/stock info
- Add new items using the new system

## Quick Test Script

Save this as `test-items.js` and run with `node test-items.js`:

```javascript
const axios = require('axios');

const API_URL = 'http://localhost:4422/api/v1';
const TOKEN = 'YOUR_TOKEN_HERE';

async function testItems() {
  try {
    const response = await axios.get(`${API_URL}/client/items?limit=10`, {
      headers: { Authorization: `Bearer ${TOKEN}` }
    });
    
    console.log('✅ API Response:', response.data);
    console.log('📊 Total items:', response.data.meta?.total || response.data.length);
    
    if (response.data.data?.length > 0) {
      console.log('✅ Items exist in catalog');
      console.log('First item:', response.data.data[0]);
    } else {
      console.log('❌ No items in catalog - need to add items first');
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('Response:', error.response?.data);
  }
}

testItems();
```

## Summary

**Your Issue**: `totalItems: 0` means the `/client/items` API is returning no items.

**Most Likely Cause**: You don't have any items in your Items catalog yet.

**Solution**: Add items to your catalog first, then you can select them in BOM.

**Check**: Run the browser console test above to confirm.
