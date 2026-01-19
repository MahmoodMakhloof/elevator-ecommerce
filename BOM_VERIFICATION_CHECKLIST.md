# BOM System Update - Verification Checklist

## 📋 Pre-Deployment Checklist

### Code Review
- [ ] All files compile without errors
- [ ] No TypeScript errors in frontend
- [ ] No compilation errors in backend
- [ ] All imports are correct
- [ ] No unused variables or imports

### Frontend Components
- [ ] `BOMItemSelector.tsx` created and working
- [ ] `BOMTable.tsx` updated with new structure
- [ ] Item selector shows searchable dropdown
- [ ] Selected item displays with icon
- [ ] Add/Edit forms use item selector
- [ ] Table shows: Item, Category, Quantity, Unit
- [ ] Actions (edit/delete) work correctly

### Frontend Types
- [ ] `BillOfMaterialItem` interface updated
- [ ] `itemId` is required field
- [ ] `item?: Item` added for populated data
- [ ] All type references updated

### Frontend API
- [ ] `addBomItem()` requires `itemId`
- [ ] `updateBomItem()` accepts `itemId`
- [ ] API calls send correct data structure
- [ ] Responses handled properly

### Backend DTOs
- [ ] `CreateBomItemDto` requires `itemId`
- [ ] `UpdateBomItemDto` has optional `itemId`
- [ ] Validation decorators correct
- [ ] API documentation updated

### Backend Service
- [ ] `addBomItem()` validates item exists
- [ ] Auto-populates category from item
- [ ] Auto-populates productRole from item name
- [ ] `findOne()` includes item details
- [ ] `updateBomItem()` validates item if changed
- [ ] Error handling implemented

### Database
- [ ] Migration file created
- [ ] Schema supports itemId (already exists)
- [ ] Indexes are in place
- [ ] Backward compatibility maintained

## 🧪 Testing Checklist

### Unit Tests (if applicable)
- [ ] BOMItemSelector component tests
- [ ] BOMTable component tests
- [ ] Projects service tests
- [ ] DTO validation tests

### Integration Tests

#### Create New BOM Item
- [ ] Open project page
- [ ] Click "Add Item"
- [ ] Item selector appears
- [ ] Search for item works
- [ ] Select item from dropdown
- [ ] Enter quantity (e.g., 10)
- [ ] Select unit (e.g., PCS)
- [ ] Click save
- [ ] Item appears in table
- [ ] Shows item name with icon
- [ ] Shows auto-populated category
- [ ] Shows quantity and unit

#### Edit Existing BOM Item
- [ ] Click edit icon on BOM item
- [ ] Item selector shows current item
- [ ] Change item selection
- [ ] Update quantity
- [ ] Change unit
- [ ] Click save (checkmark)
- [ ] Changes reflected in table
- [ ] Click cancel (X) discards changes

#### Delete BOM Item
- [ ] Click delete icon
- [ ] Confirmation dialog appears
- [ ] Confirm deletion
- [ ] Item removed from table
- [ ] BOM confirmation cleared

#### BOM Confirmation
- [ ] Add multiple items to BOM
- [ ] Click "Confirm BOM"
- [ ] Status changes to "Confirmed"
- [ ] "Browse Matching Items" button appears
- [ ] "Generate Offers" button enabled
- [ ] Edit/Delete buttons disabled

#### Browse Matching Items
- [ ] Confirm BOM first
- [ ] Click "Browse Matching Items"
- [ ] Redirects to items page
- [ ] Shows items matching BOM
- [ ] Items have match scores
- [ ] Items show BOM categories
- [ ] Filters work correctly

### API Tests

#### POST /projects/:id/bom-items
```bash
# Test: Add BOM item with itemId
curl -X POST http://localhost:4422/api/v1/projects/{projectId}/bom-items \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{
    "itemId": "{valid-item-uuid}",
    "quantity": 10,
    "unit": "PCS"
  }'

Expected: 201 Created
Response includes: item details, auto-populated category/role
```

- [ ] Success with valid itemId
- [ ] Error 400 with invalid itemId
- [ ] Error 404 with non-existent itemId
- [ ] Error 401 without auth token
- [ ] Error 403 if not project owner

#### PUT /projects/:id/bom-items/:bomItemId
```bash
# Test: Update BOM item
curl -X PUT http://localhost:4422/api/v1/projects/{projectId}/bom-items/{bomItemId} \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{
    "itemId": "{new-item-uuid}",
    "quantity": 12,
    "unit": "SET"
  }'

Expected: 200 OK
Response includes: updated item details
```

- [ ] Success with valid data
- [ ] Error 400 with invalid itemId
- [ ] Error 404 with non-existent BOM item
- [ ] Error 401 without auth token

#### GET /projects/:id
```bash
# Test: Get project with BOM items
curl -X GET http://localhost:4422/api/v1/projects/{projectId} \
  -H "Authorization: Bearer {token}"

Expected: 200 OK
Response includes: bomItems array with item details
```

- [ ] Returns project data
- [ ] Includes bomItems array
- [ ] Each BOM item has item object
- [ ] Item includes category, name, price
- [ ] Stock availability included

### Error Handling Tests

#### Frontend Errors
- [ ] No item selected → Shows error toast
- [ ] Network error → Shows error toast
- [ ] Invalid quantity → Validation error
- [ ] Item deleted while editing → Handles gracefully

#### Backend Errors
- [ ] Invalid itemId → 400 Bad Request
- [ ] Item not found → 400 Bad Request
- [ ] BOM item not found → 404 Not Found
- [ ] Unauthorized → 401 Unauthorized
- [ ] Project not found → 404 Not Found

### Backward Compatibility Tests

#### Old BOM Items (without itemId)
- [ ] Can view old BOM items
- [ ] Shows category and productRole
- [ ] Can edit old items
- [ ] Can add itemId to old items
- [ ] Can delete old items
- [ ] Old items don't break system

### Performance Tests
- [ ] Item selector loads quickly (<1s)
- [ ] Search is responsive
- [ ] Large BOM lists render smoothly
- [ ] API responses are fast (<500ms)
- [ ] No memory leaks

### UI/UX Tests
- [ ] Item selector is intuitive
- [ ] Search works as expected
- [ ] Selected item is clearly visible
- [ ] Table is readable and organized
- [ ] Icons and badges display correctly
- [ ] Responsive on mobile devices
- [ ] Dark theme looks good
- [ ] Loading states show properly
- [ ] Error messages are clear

## 🚀 Deployment Checklist

### Pre-Deployment
- [ ] All tests passing
- [ ] Code reviewed and approved
- [ ] Documentation updated
- [ ] Migration file ready
- [ ] Backup database

### Backend Deployment
- [ ] Pull latest code
- [ ] Install dependencies: `npm install`
- [ ] Build: `npm run build`
- [ ] Run migration: `npx prisma migrate deploy`
- [ ] Start server: `npm run start:prod`
- [ ] Verify health check
- [ ] Check logs for errors

### Frontend Deployment
- [ ] Pull latest code
- [ ] Install dependencies: `npm install`
- [ ] Build: `npm run build`
- [ ] Start server: `npm start`
- [ ] Verify app loads
- [ ] Check console for errors

### Post-Deployment
- [ ] Test in production environment
- [ ] Create new project with items
- [ ] Verify existing projects still work
- [ ] Check API responses
- [ ] Monitor error logs
- [ ] Test with real users

## 📊 Monitoring Checklist

### Metrics to Track
- [ ] API response times
- [ ] Error rates
- [ ] BOM creation success rate
- [ ] Item selector usage
- [ ] User adoption rate

### Logs to Monitor
- [ ] Backend error logs
- [ ] Frontend console errors
- [ ] API request logs
- [ ] Database query logs
- [ ] User feedback

## 🐛 Known Issues & Workarounds

### Issue 1: Old BOM Items
**Problem**: Old BOM items without itemId don't show item details  
**Workaround**: Users can edit and add itemId manually  
**Fix**: Provide migration tool in future release

### Issue 2: Large Item Catalogs
**Problem**: Item selector may be slow with 1000+ items  
**Workaround**: Use search to filter results  
**Fix**: Implement pagination in future release

### Issue 3: Category Mapping
**Problem**: Auto-mapping may not always be accurate  
**Workaround**: Users can override category manually  
**Fix**: Improve mapping logic based on feedback

## ✅ Sign-Off

### Development Team
- [ ] Frontend developer reviewed and approved
- [ ] Backend developer reviewed and approved
- [ ] QA tested and approved
- [ ] Tech lead reviewed and approved

### Stakeholders
- [ ] Product owner approved
- [ ] Users trained on new system
- [ ] Documentation provided
- [ ] Support team briefed

### Final Checks
- [ ] All checklist items completed
- [ ] No critical issues remaining
- [ ] Rollback plan in place
- [ ] Support team ready
- [ ] Monitoring in place

---

**Date**: _______________  
**Deployed By**: _______________  
**Version**: 2.0.0  
**Status**: ⬜ Ready for Deployment / ⬜ Deployed / ⬜ Verified
