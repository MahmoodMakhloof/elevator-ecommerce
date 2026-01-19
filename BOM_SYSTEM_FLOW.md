# BOM System Flow Diagram

## New Item-Based BOM Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                     USER CREATES PROJECT                        │
│  • Name, Description                                            │
│  • Buildings, Floors, Elevators                                 │
│  • Specifications (capacity, speed, doors, etc.)                │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                   SYSTEM GENERATES BOM                          │
│  • Based on project specs                                       │
│  • Uses BOM patterns (if configured)                            │
│  • Suggests items from catalog                                  │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                  USER REVIEWS/EDITS BOM                         │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │  📦 Item Selector (NEW!)                                  │ │
│  │  ┌─────────────────────────────────────────────────────┐ │ │
│  │  │ 🔍 Search: "landing door"                           │ │ │
│  │  └─────────────────────────────────────────────────────┘ │ │
│  │                                                           │ │
│  │  Results:                                                 │ │
│  │  ┌─────────────────────────────────────────────────────┐ │ │
│  │  │ 📦 KONE Automatic Landing Door                      │ │ │
│  │  │    900mm, stainless steel                           │ │ │
│  │  │    💰 $850/pc  📊 In Stock (25)                     │ │ │
│  │  ├─────────────────────────────────────────────────────┤ │ │
│  │  │ 📦 Otis Semi-Auto Landing Door                      │ │ │
│  │  │    800mm, painted steel                             │ │ │
│  │  │    💰 $650/pc  📊 In Stock (40)                     │ │ │
│  │  ├─────────────────────────────────────────────────────┤ │ │
│  │  │ 📦 Schindler Premium Landing Door                   │ │ │
│  │  │    1000mm, glass panel                              │ │ │
│  │  │    💰 $1,200/pc  📊 Low Stock (5)                   │ │ │
│  │  └─────────────────────────────────────────────────────┘ │ │
│  └───────────────────────────────────────────────────────────┘ │
│                                                                 │
│  User selects item → Quantity → Unit → Save                    │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    BOM TABLE DISPLAY                            │
│                                                                 │
│  ┌──────────────────────────┬──────────┬─────┬──────┬────────┐ │
│  │ Item                     │ Category │ Qty │ Unit │ Actions│ │
│  ├──────────────────────────┼──────────┼─────┼──────┼────────┤ │
│  │ 📦 KONE Auto Door        │ Door     │ 6   │ PCS  │ ✏️ 🗑️  │ │
│  │    💰 $850  📊 Stock: 25 │          │     │      │        │ │
│  ├──────────────────────────┼──────────┼─────┼──────┼────────┤ │
│  │ 📦 Schindler Machine     │ Machine  │ 1   │ SET  │ ✏️ 🗑️  │ │
│  │    💰 $12,500  📊 Stock:3│          │     │      │        │ │
│  ├──────────────────────────┼──────────┼─────┼──────┼────────┤ │
│  │ 📦 Otis Steel Cable      │ Cable    │ 120 │ M    │ ✏️ 🗑️  │ │
│  │    💰 $45/m  📊 Stock:500│          │     │      │        │ │
│  └──────────────────────────┴──────────┴─────┴──────┴────────┘ │
│                                                                 │
│  Estimated Total: $30,500                                       │
│  All items in stock ✅                                          │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    USER CONFIRMS BOM                            │
│  • Reviews all items                                            │
│  • Checks pricing and availability                              │
│  • Clicks "Confirm BOM" button                                  │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                   BOM CONFIRMED ✅                              │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │ ✅ BOM Confirmed                                          │ │
│  │                                                           │ │
│  │ Your BOM is confirmed. You can now:                       │ │
│  │                                                           │ │
│  │  [Browse Matching Items]  [Generate Supplier Offers]     │ │
│  └───────────────────────────────────────────────────────────┘ │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ├─────────────────┬──────────────────────┐
                         ▼                 ▼                      ▼
              ┌──────────────────┐ ┌──────────────┐  ┌──────────────────┐
              │ Browse Matching  │ │   Generate   │  │  Create Order    │
              │     Items        │ │   Offers     │  │  from BOM        │
              └──────────────────┘ └──────────────┘  └──────────────────┘
```

## Data Flow Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND                                 │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  BOMTable Component                                      │  │
│  │  • Displays BOM items                                    │  │
│  │  • Handles add/edit/delete                               │  │
│  │  • Shows item details                                    │  │
│  └────────────────────┬─────────────────────────────────────┘  │
│                       │                                         │
│  ┌────────────────────▼─────────────────────────────────────┐  │
│  │  BOMItemSelector Component                               │  │
│  │  • Loads items from catalog                              │  │
│  │  • Provides search functionality                         │  │
│  │  • Returns selected item                                 │  │
│  └────────────────────┬─────────────────────────────────────┘  │
│                       │                                         │
│  ┌────────────────────▼─────────────────────────────────────┐  │
│  │  API Client                                              │  │
│  │  • addBomItem(projectId, {itemId, quantity, unit})      │  │
│  │  • updateBomItem(projectId, bomItemId, data)            │  │
│  │  • getProject(projectId) → includes BOM with items      │  │
│  └────────────────────┬─────────────────────────────────────┘  │
└─────────────────────────┼───────────────────────────────────────┘
                          │
                          │ HTTP Request
                          │
┌─────────────────────────▼───────────────────────────────────────┐
│                        BACKEND                                  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Projects Controller                                     │  │
│  │  • POST /projects/:id/bom-items                          │  │
│  │  • PUT /projects/:id/bom-items/:bomItemId                │  │
│  │  • GET /projects/:id                                     │  │
│  └────────────────────┬─────────────────────────────────────┘  │
│                       │                                         │
│  ┌────────────────────▼─────────────────────────────────────┐  │
│  │  Projects Service                                        │  │
│  │  • Validates itemId exists                               │  │
│  │  • Auto-populates category from item                     │  │
│  │  • Auto-populates productRole from item name             │  │
│  │  • Includes item details in responses                    │  │
│  └────────────────────┬─────────────────────────────────────┘  │
│                       │                                         │
│  ┌────────────────────▼─────────────────────────────────────┐  │
│  │  Prisma ORM                                              │  │
│  │  • billOfMaterialItem.create()                           │  │
│  │  • billOfMaterialItem.update()                           │  │
│  │  • billOfMaterialItem.findMany({ include: { item } })   │  │
│  └────────────────────┬─────────────────────────────────────┘  │
└─────────────────────────┼───────────────────────────────────────┘
                          │
                          │ SQL Query
                          │
┌─────────────────────────▼───────────────────────────────────────┐
│                       DATABASE                                  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  bom_items table                                         │  │
│  │  ┌────────┬───────────┬────────┬──────────┬──────────┐  │  │
│  │  │ id     │ projectId │ itemId │ quantity │ unit     │  │  │
│  │  ├────────┼───────────┼────────┼──────────┼──────────┤  │  │
│  │  │ bom-1  │ proj-123  │ item-1 │ 6        │ PCS      │  │  │
│  │  │ bom-2  │ proj-123  │ item-2 │ 1        │ SET      │  │  │
│  │  └────────┴───────────┴────────┴──────────┴──────────┘  │  │
│  └────────────────────┬─────────────────────────────────────┘  │
│                       │ JOIN                                    │
│  ┌────────────────────▼─────────────────────────────────────┐  │
│  │  items table                                             │  │
│  │  ┌────────┬──────────────┬────────────┬───────────────┐ │  │
│  │  │ id     │ name         │ categoryId │ finalPrice    │ │  │
│  │  ├────────┼──────────────┼────────────┼───────────────┤ │  │
│  │  │ item-1 │ KONE Door    │ cat-1      │ 850           │ │  │
│  │  │ item-2 │ Schindler M. │ cat-2      │ 12500         │ │  │
│  │  └────────┴──────────────┴────────────┴───────────────┘ │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## State Management Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    Component State                              │
└─────────────────────────────────────────────────────────────────┘

Initial State:
┌──────────────────────────────────────┐
│ items: []                            │
│ loading: true                        │
│ editingId: null                      │
│ adding: false                        │
│ addForm: { itemId: "", qty: 1 }     │
└──────────────────────────────────────┘
                 │
                 ▼ loadProject()
┌──────────────────────────────────────┐
│ items: [BOM items with item details] │
│ loading: false                       │
└──────────────────────────────────────┘
                 │
                 ▼ User clicks "Add Item"
┌──────────────────────────────────────┐
│ adding: true                         │
│ Shows item selector row              │
└──────────────────────────────────────┘
                 │
                 ▼ User selects item
┌──────────────────────────────────────┐
│ addForm: {                           │
│   itemId: "selected-item-uuid",      │
│   quantity: 10,                      │
│   unit: "PCS"                        │
│ }                                    │
└──────────────────────────────────────┘
                 │
                 ▼ User clicks save
┌──────────────────────────────────────┐
│ loading: "add"                       │
│ API call in progress                 │
└──────────────────────────────────────┘
                 │
                 ▼ Success
┌──────────────────────────────────────┐
│ adding: false                        │
│ addForm: reset                       │
│ items: refreshed from server         │
│ Toast: "Success"                     │
└──────────────────────────────────────┘
```

## Error Handling Flow

```
User Action → Validation → API Call → Response
     │             │           │          │
     │             │           │          ├─ Success → Update UI
     │             │           │          │
     │             │           │          └─ Error → Show Toast
     │             │           │
     │             │           └─ Network Error → Show Toast
     │             │
     │             └─ Validation Error → Show Toast
     │
     └─ Invalid Input → Prevent Submit

Examples:

1. Item Not Selected:
   User clicks save without selecting item
   → Check: !addForm.itemId
   → Show: "Please select an item"
   → Prevent API call

2. Item Not Found:
   User selects deleted item
   → API call: addBomItem()
   → Backend: Item.findUnique() returns null
   → Response: 400 "Item not found"
   → Show: Error toast

3. Network Error:
   User has no internet
   → API call fails
   → Axios interceptor catches
   → Show: "Network error, please try again"
```

## Integration Points

```
┌─────────────────────────────────────────────────────────────────┐
│                    BOM System Integration                       │
└─────────────────────────────────────────────────────────────────┘

BOM Items ←→ Items Catalog
    │
    ├─ Validates item exists
    ├─ Gets item details (name, category, price)
    ├─ Checks stock availability
    └─ Links to supplier listings

BOM Items ←→ Projects
    │
    ├─ Belongs to project
    ├─ Uses project specifications
    ├─ Affects project total cost
    └─ Required for BOM confirmation

BOM Items ←→ Supplier Offers
    │
    ├─ Generates offers based on items
    ├─ Matches exact items with suppliers
    ├─ Calculates pricing
    └─ Checks availability

BOM Items ←→ Orders
    │
    ├─ Can create order from BOM
    ├─ Converts BOM to order items
    ├─ Maintains quantities
    └─ Links to original BOM
```

---

This flow diagram shows how the new item-based BOM system works from user interaction to database storage and back.
