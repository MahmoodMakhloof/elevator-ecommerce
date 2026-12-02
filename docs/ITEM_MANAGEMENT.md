# Item Management System - Implementation Summary

> **Reorg phase 1 (2026-12):** Montra-managed project awarding (supplier offers, Montra quotations, project orders), manual quote requests, the per-item supplier assignment (`OrderAssignment`), pricing rules and the Paymob card gateway were removed; their tables are archived as `archive_*` (see [ARCHIVE.md](ARCHIVE.md)). Passages below about those systems are historical.

## Overview
This document describes the new Item Management System that separates item creation (Admin-only) from supplier listings (Supplier-only), with a dynamic pricing engine that calculates final prices for clients.

## Architecture

### 1. Database Schema (Prisma)

#### New Models:
- **Item**: Global items created by admins only
  - Fields: id, name, nameAr, description, descriptionAr, categoryId, brand, specifications (JSON), images (JSON)
  
- **SupplierListing**: Supplier-specific listings for items
  - Fields: id, itemId, supplierId, minPrice, maxPrice, stock, leadTimeDays, status
  - Unique constraint: (itemId, supplierId)
  
- **PricingRule**: Optional pricing engine configuration
  - Fields: id, name, description, ruleType, config (JSON), isActive, priority

#### Updated Models:
- **Order**: Added fields for supplier pricing
  - `traderId`: Selected supplier (hidden from client API)
  - `internalSupplierPrice`: Internal supplier price
  - `adminMargin`: Admin margin (final_price - internal_supplier_price)

- **OrderItem**: Support for both legacy products and new items
  - `itemId`: Optional reference to Item
  - `productId`: Optional reference to Product (legacy)
  - `internalSupplierPrice`: Internal supplier price per item
  - `adminMargin`: Admin margin per item

### 2. Backend Modules

#### Items Module (Admin Only)
- **Controller**: `ItemsController`
  - `POST /api/v1/items` - Create item (ADMIN only)
  - `GET /api/v1/items` - List all items (ADMIN only)
  - `GET /api/v1/items/:id` - Get item (ADMIN only)
  - `PATCH /api/v1/items/:id` - Update item (ADMIN only)
  - `DELETE /api/v1/items/:id` - Delete item (ADMIN only)

- **Service**: `ItemsService`
  - Validates admin role
  - Manages global items
  - Prevents deletion if listings exist

#### Supplier Listings Module (Supplier/TRADER Only)
- **Controller**: `SupplierListingsController`
  - `POST /api/v1/supplier/listings` - Create listing
  - `GET /api/v1/supplier/listings` - List all supplier's listings
  - `GET /api/v1/supplier/listings/:id` - Get listing
  - `PATCH /api/v1/supplier/listings/:id` - Update listing
  - `DELETE /api/v1/supplier/listings/:id` - Delete listing
  - `GET /api/v1/supplier/listings/export/excel` - Export to Excel
  - `POST /api/v1/supplier/listings/upload/excel` - Import from Excel

- **Service**: `SupplierListingsService`
  - Validates supplier role
  - Manages min/max prices (hidden from clients)
  - Excel import/export functionality

#### Pricing Engine Module
- **Service**: `PricingEngineService`
  - `calculatePrice(context)`: Main pricing algorithm
  - `getItemPrice(itemId, clientId?)`: Public API for getting item price
  - **Algorithm**:
    - Selects best supplier based on: lowest min_price (50%), highest stock (30%), best lead_time (20%)
    - Calculates final price: `max_price - small_margin`
    - Applies demand-based and time-based adjustments
    - Returns: finalPrice, selectedSupplierId, internalSupplierPrice, adminMargin

#### Client Items Module (Public)
- **Controller**: `ClientItemsController`
  - `GET /api/v1/client/items` - List all items with pricing (public)
  - `GET /api/v1/client/items/:id` - Get item with pricing (public)

- **Service**: `ClientItemsService`
  - Fetches items from database
  - Uses pricing engine to calculate final prices
  - **Hides all supplier data** from client responses
  - Returns only: item info, finalPrice, stockAvailability

#### Internal Module (Admin Only)
- **Controller**: `InternalController`
  - `GET /api/v1/internal/supplier-selection/:itemId` - Get supplier selection details
  - `GET /api/v1/internal/margins` - Get margin analytics
  - `GET /api/v1/internal/margins/order/:orderId` - Get order margin details

- **Service**: `InternalService`
  - Provides internal analytics
  - Shows supplier selection logic
  - Calculates margin statistics

#### Excel Module
- **Service**: `ExcelService`
  - `exportListingsToExcel(listings)`: Export supplier listings to Excel buffer
  - `parseListingsFromExcel(buffer)`: Parse Excel file and extract listing data
  - Uses `xlsx` library

### 3. Order Flow Integration

The `OrdersService` has been updated to:
1. Support both legacy products (`productId`) and new items (`itemId`)
2. Use pricing engine for item-based orders
3. Select best supplier automatically
4. Calculate and store margins
5. Update supplier listing stock when items are ordered

### 4. Security & Authorization

- **Items**: Only `ADMIN` role can create/edit/delete
- **Supplier Listings**: Only `TRADER` role can manage their own listings
- **Client Items**: Public endpoints (no auth required)
- **Internal APIs**: Only `ADMIN` role can access
- **Supplier data**: Always hidden from client responses using DTOs

## API Endpoints Summary

### Admin APIs
```
POST   /api/v1/items
GET    /api/v1/items
GET    /api/v1/items/:id
PATCH  /api/v1/items/:id
DELETE /api/v1/items/:id
GET    /api/v1/internal/supplier-selection/:itemId
GET    /api/v1/internal/margins
GET    /api/v1/internal/margins/order/:orderId
```

### Supplier APIs
```
POST   /api/v1/supplier/listings
GET    /api/v1/supplier/listings
GET    /api/v1/supplier/listings/:id
PATCH  /api/v1/supplier/listings/:id
DELETE /api/v1/supplier/listings/:id
GET    /api/v1/supplier/listings/export/excel
POST   /api/v1/supplier/listings/upload/excel
```

### Client APIs
```
GET    /api/v1/client/items
GET    /api/v1/client/items/:id
POST   /api/v1/orders (updated to support itemId)
```

## Pricing Algorithm

The pricing engine uses a multi-factor approach:

1. **Supplier Selection**:
   - Score = (priceScore × 0.5) + (stockScore × 0.3) + (leadTimeScore × 0.2)
   - Selects supplier with highest score

2. **Price Calculation**:
   - Base: `maxPrice - (maxPrice - minPrice) × 0.1`
   - Demand adjustment: +3% max if demandScore > 70
   - Time adjustment: +1% during business hours (9-17)

3. **Margin Calculation**:
   - `adminMargin = finalPrice - internalSupplierPrice`
   - Stored in Order and OrderItem records

## Excel Import/Export

### Export Format:
- Columns: Item ID, Item Name, Min Price, Max Price, Stock
- File: `listings.xlsx`

### Import Format:
- Same columns as export
- Validates: item existence, price ranges, data types
- Updates existing listings or creates new ones
- Returns: `{ created, updated, errors }`

## Next Steps (Frontend)

1. **Admin Frontend**:
   - Item management UI (CRUD)
   - View supplier listings per item
   - Margin analytics dashboard

2. **Supplier Frontend**:
   - Listing management UI
   - Excel import/export UI
   - Stock and pricing management

3. **Client Frontend**:
   - Update to use `/api/v1/client/items` instead of `/api/v1/products`
   - Display single price (no ranges)
   - Show stock availability

## Migration Steps

1. Run Prisma migration:
   ```bash
   cd backend
   npx prisma migrate dev --name add_item_management_system
   npx prisma generate
   ```

2. Install dependencies:
   ```bash
   npm install xlsx @types/xlsx
   ```

3. Start backend:
   ```bash
   npm run start:dev
   ```

## Notes

- The system supports both legacy products and new items for backward compatibility
- Supplier data (minPrice, maxPrice, supplierId) is NEVER exposed to clients
- Pricing engine is modular and can be extended with new rules
- Excel import validates data and provides error reporting
- All sensitive operations are logged via ActivityLogsService

