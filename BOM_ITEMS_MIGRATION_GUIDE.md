# BOM System Migration: From Roles to Actual Items

## Overview

The Bill of Materials (BOM) system has been updated to use **actual Items** from your inventory catalog instead of generic "roles" and "categories". This provides better accuracy, pricing, and inventory management.

## What Changed

### Before (Old System)
- Users manually entered:
  - **Category**: DOOR, MACHINE, CONTROLLER, etc.
  - **Role**: Generic text like "Landing Door", "Traction Machine"
  - **Quantity & Unit**: Numbers and units
  - **Attributes**: JSON object with specifications

### After (New System)
- Users select:
  - **Item**: Actual item from your catalog (e.g., "Otis Landing Door Model X")
  - **Quantity & Unit**: Numbers and units
- Auto-populated:
  - **Category**: Derived from the item's category
  - **Role**: Derived from the item's name

## Benefits

1. **Accurate Pricing**: BOM items now have real prices from your catalog
2. **Stock Awareness**: Know if items are in stock before confirming BOM
3. **Better Matching**: Supplier offers can match exact items
4. **Reduced Errors**: No typos or inconsistent naming
5. **Easier Management**: Browse and select from existing items

## Technical Changes

### Frontend Changes

#### New Component: `BOMItemSelector`
- Searchable dropdown to select items from catalog
- Shows item name, category, and description
- Filters items by category if needed

#### Updated Component: `BOMTable`
- Removed: Category and Role input fields
- Added: Item selector with search
- Shows: Item name with icon, auto-populated category
- Simplified: Removed attributes column (now handled by item specs)

### Backend Changes

#### Updated DTOs (`bom-item.dto.ts`)
```typescript
// CreateBomItemDto - itemId is now REQUIRED
{
  itemId: string;        // Required: Item from catalog
  quantity: number;      // Required
  unit: BOMUnit;         // Required
  category?: string;     // Optional: Auto-populated
  productRole?: string;  // Optional: Auto-populated
}
```

#### Updated Service (`projects.service.ts`)
- Validates that itemId exists in catalog
- Auto-populates category from item's category
- Auto-populates productRole from item's name
- Includes item details in responses

### Database Changes

#### Schema (`schema.prisma`)
```prisma
model BillOfMaterialItem {
  itemId String? // Still nullable for backward compatibility
  item   Item?   @relation(fields: [itemId], references: [id])
  
  // Legacy fields kept for compatibility
  category    BOMCategory
  productRole String
}
```

## Migration Path

### For Existing Projects

**Option 1: Manual Update (Recommended)**
1. Open existing projects
2. Unconfirm BOM if confirmed
3. Edit each BOM item
4. Select the corresponding item from catalog
5. Save and re-confirm BOM

**Option 2: Keep As-Is**
- Old BOM items without itemId will continue to work
- They won't have accurate pricing or stock info
- Matching algorithm will use category/role/attributes

### For New Projects

- All new BOM items MUST have an itemId
- Users select items from the catalog
- System auto-populates category and role

## UI Flow

### Adding BOM Items

1. Click "Add Item" button
2. Search/select item from dropdown
   - Search by name or description
   - Filter by category
   - See item details (name, category, description)
3. Enter quantity and unit
4. Click save

### Editing BOM Items

1. Click edit icon on BOM item
2. Change item selection if needed
3. Update quantity or unit
4. Click save

### Confirming BOM

1. Review all BOM items (now showing actual items)
2. Click "Confirm BOM"
3. Browse matching items or generate supplier offers

## API Changes

### Add BOM Item
```typescript
POST /api/v1/projects/:id/bom-items
{
  "itemId": "uuid-of-item",  // Required
  "quantity": 10,
  "unit": "PCS"
}
```

### Update BOM Item
```typescript
PUT /api/v1/projects/:id/bom-items/:bomItemId
{
  "itemId": "uuid-of-item",  // Optional
  "quantity": 12,
  "unit": "SET"
}
```

### Response Format
```json
{
  "id": "bom-item-uuid",
  "projectId": "project-uuid",
  "itemId": "item-uuid",
  "quantity": 10,
  "unit": "PCS",
  "category": "DOOR",
  "productRole": "Otis Landing Door Model X",
  "item": {
    "id": "item-uuid",
    "name": "Otis Landing Door Model X",
    "description": "High-quality landing door...",
    "category": {
      "id": "category-uuid",
      "name": "Doors"
    },
    "finalPrice": 5000,
    "stockAvailability": {
      "totalStock": 50,
      "isAvailable": true
    }
  }
}
```

## Backward Compatibility

### Legacy Support
- Old BOM items without itemId still work
- Category and productRole fields maintained
- Matching algorithm falls back to attributes

### Deprecation Timeline
- **Phase 1 (Current)**: Both systems work
- **Phase 2 (Future)**: Warn users about items without itemId
- **Phase 3 (Later)**: Require itemId for all BOM items

## Testing Checklist

- [ ] Create new project with item-based BOM
- [ ] Add multiple items to BOM
- [ ] Edit BOM items
- [ ] Delete BOM items
- [ ] Confirm BOM
- [ ] Browse matching items
- [ ] Generate supplier offers
- [ ] Verify pricing accuracy
- [ ] Check stock availability
- [ ] Test with existing projects (backward compatibility)

## Troubleshooting

### "Item not found" error
- Ensure the item exists in your catalog
- Check that the item is active
- Verify itemId is correct UUID

### BOM items not showing
- Check that items are included in API response
- Verify frontend is using updated BOMTable component
- Clear browser cache

### Category mismatch
- Category is auto-mapped from item's category
- Mapping logic in `mapCategoryToBOMCategory()`
- Can be overridden if needed

## Next Steps

1. **Test the changes** in development environment
2. **Update existing projects** to use actual items
3. **Train users** on new item selection flow
4. **Monitor** for any issues or feedback
5. **Consider** making itemId required in future release

## Support

For questions or issues:
- Check the code in `frontend-client/components/projects/`
- Review backend logic in `backend/src/projects/`
- See API documentation in Swagger UI
