# Elevator Marketplace API Documentation

## Base URL

```
http://localhost:4422/api/v1
```

## Authentication

Most endpoints require JWT authentication. Include the token in the Authorization header:

```
Authorization: Bearer <your-token>
```

## Endpoints

### Authentication

#### Register Customer

```http
POST /api/v1/auth/register
Content-Type: application/json

{
  "name": "Ahmed Mohamed",
  "email": "ahmed@example.com",
  "password": "<your-password, at least 10 characters>",
  "phone": "+201234567890"
}
```

#### Register Trader

```http
POST /api/v1/auth/register-trader
Content-Type: application/json

{
  "name": "Trader Name",
  "email": "trader@example.com",
  "password": "<your-password, at least 10 characters>",
  "phone": "+201234567890",
  "companyName": "Elevator Parts Co.",
  "description": "Best parts in Egypt",
  "commercialRecord": "CR123456",
  "taxId": "123456789",
  "address": "123 Main St",
  "city": "Cairo",
  "governorate": "Cairo"
}
```

#### Login

```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "email": "ahmed@example.com",
  "password": "<your-password, at least 10 characters>"
}
```

Response:

```json
{
  "id": "user-id",
  "email": "ahmed@example.com",
  "name": "Ahmed Mohamed",
  "role": "CUSTOMER",
  "token": "jwt-token-here"
}
```

#### Get Current User

```http
GET /api/v1/auth/me
Authorization: Bearer <token>
```

### Products

#### Get All Products

```http
GET /api/v1/products?page=1&limit=20&search=motor&categoryId=cat-id&minPrice=1000&maxPrice=10000
```

Query Parameters:

- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20)
- `search` - Search term
- `categoryId` - Filter by category
- `traderId` - Filter by trader
- `minPrice` - Minimum price
- `maxPrice` - Maximum price
- `sortBy` - Sort field (default: createdAt)
- `sortOrder` - asc or desc (default: desc)
- `isFeatured` - Filter featured products
- `isActive` - Filter active products (default: true)

#### Get Product by ID

```http
GET /api/v1/products/:id
```

#### Create Product (Trader only)

```http
POST /api/v1/products
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Elevator Motor 5HP",
  "nameAr": "محرك مصعد 5 حصان",
  "description": "High quality motor",
  "descriptionAr": "محرك عالي الجودة",
  "price": 5000,
  "stock": 10,
  "sku": "MOT-5HP-001",
  "brand": "Schindler",
  "model": "EM-5000",
  "categoryId": "category-id",
  "images": ["https://example.com/image.jpg"],
  "isFeatured": false
}
```

#### Update Product

```http
PATCH /api/v1/products/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "price": 4500,
  "stock": 15
}
```

#### Delete Product

```http
DELETE /api/v1/products/:id
Authorization: Bearer <token>
```

### Categories

#### Get All Categories

```http
GET /api/v1/categories
```

#### Get Category by ID

```http
GET /api/v1/categories/:id
```

#### Create Category (Admin only)

```http
POST /api/v1/categories
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "name": "Motors",
  "nameAr": "محركات",
  "slug": "motors",
  "description": "Elevator motors",
  "descriptionAr": "محركات المصاعد"
}
```

### Traders

#### Get All Traders

```http
GET /api/v1/traders
```

#### Get Trader by ID

```http
GET /api/v1/traders/:id
```

#### Get Trader by Slug

```http
GET /api/v1/traders/slug/:slug
```

#### Get My Trader Profile

```http
GET /api/v1/traders/me
Authorization: Bearer <token>
```

### Orders

#### Create Order

```http
POST /api/v1/orders
Authorization: Bearer <token>
Content-Type: application/json

{
  "paymentMethod": "CASH_ON_DELIVERY",
  "shippingCost": 50,
  "shippingAddress": {
    "street": "123 Main St",
    "city": "Cairo",
    "governorate": "Cairo",
    "zipCode": "12345",
    "phone": "+201234567890",
    "name": "Ahmed Mohamed"
  },
  "billingAddress": {
    "street": "123 Main St",
    "city": "Cairo",
    "governorate": "Cairo"
  },
  "notes": "Please deliver in the morning"
}
```

#### Get All Orders

```http
GET /api/v1/orders
Authorization: Bearer <token>
```

#### Get Order by ID

```http
GET /api/v1/orders/:id
Authorization: Bearer <token>
```

#### Update Order Status

```http
PATCH /api/v1/orders/:id/status
Authorization: Bearer <token>
Content-Type: application/json

{
  "status": "CONFIRMED"
}
```

Order Statuses: `PENDING`, `CONFIRMED`, `SHIPPED`, `DELIVERED`, `CANCELLED`

### Reviews

#### Create Review

```http
POST /api/v1/reviews
Authorization: Bearer <token>
Content-Type: application/json

{
  "productId": "product-id",
  "rating": 5,
  "comment": "Excellent product!"
}
```

### Favorites

#### Get All Favorites

```http
GET /api/v1/favorites
Authorization: Bearer <token>
```

#### Add to Favorites

```http
POST /api/v1/favorites/:productId
Authorization: Bearer <token>
```

#### Remove from Favorites

```http
DELETE /api/v1/favorites/:productId
Authorization: Bearer <token>
```

### Upload

#### Upload Image

```http
POST /api/v1/upload/image
Authorization: Bearer <token>
Content-Type: multipart/form-data

file: <image-file>
```

### Admin

#### Get Platform Stats (Admin only)

```http
GET /api/v1/admin/stats
Authorization: Bearer <admin-token>
```

## WhatsApp Integration

For MVP, products should include trader contact information. When displaying a product, show:

```javascript
// Get product with trader info
const product = await fetch(`/api/v1/products/${productId}`);
const trader = product.trader;
const whatsappNumber = trader.user.phone;

// Generate WhatsApp link
const whatsappLink = `https://wa.me/${whatsappNumber}?text=Hello, I'm interested in ${product.name}`;
```

## Error Responses

All errors follow this format:

```json
{
  "statusCode": 400,
  "message": "Error message",
  "error": "Bad Request"
}
```

Common Status Codes:

- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `409` - Conflict
- `500` - Internal Server Error

## Pagination

Paginated responses include metadata:

```json
{
  "data": [...],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

## Swagger Documentation

Interactive API documentation available at:

```
http://localhost:4422/api-docs
```
