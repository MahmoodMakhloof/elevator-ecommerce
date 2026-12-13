# Elevator Marketplace Backend API

NestJS backend API for the Elevator Spare Parts Marketplace.

## 🛠️ Tech Stack

- **NestJS 10+** - Enterprise Node.js framework
- **MySQL/MariaDB** - Relational database
- **Prisma** - Modern ORM
- **JWT** - Authentication
- **Swagger** - API documentation

## 🚀 Setup

1. **Install dependencies:**

```bash
npm install
```

2. **Set up environment variables:**

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
DATABASE_URL="mysql://root:password@localhost:3306/elevator_marketplace"
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRE=7d
PORT=4422
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
CORS_ORIGIN=http://localhost:3001
```

**Note:** Replace `root` and `password` with your MySQL/MariaDB credentials. See [DATABASE_SETUP.md](./DATABASE_SETUP.md) for detailed setup instructions.

3. **Set up database:**

```bash
# Generate Prisma Client
npm run prisma:generate

# Run migrations
npm run prisma:migrate

# (Optional) Open Prisma Studio to view data
npm run prisma:studio
```

4. **Run the server:**

```bash
# Development
npm run start:dev

# Production
npm run build
npm run start:prod
```

The API will be available at `http://localhost:4422`
Swagger docs at `http://localhost:4422/api-docs`

## 📚 API Documentation

### Swagger UI

After starting the server, access the interactive API documentation at:

- **http://localhost:4422/api-docs**

The Swagger UI allows you to:

- Browse all API endpoints
- See request/response schemas
- Test endpoints directly from the browser
- Authenticate using JWT tokens

### API Base URL

All endpoints are prefixed with `/api/v1`

## 🔐 Authentication

Most endpoints require JWT authentication. Include the token in the Authorization header:

```
Authorization: Bearer <your-token>
```

### Register Customer

```bash
POST /api/v1/auth/register
{
  "name": "Ahmed Mohamed",
  "email": "ahmed@example.com",
  "password": "<your-password, at least 10 characters>",
  "phone": "+201234567890"
}
```

### Register Trader

```bash
POST /api/v1/auth/register-trader
{
  "name": "Trader Name",
  "email": "trader@example.com",
  "password": "<your-password, at least 10 characters>",
  "phone": "+201234567890",
  "companyName": "Elevator Parts Co.",
  "commercialRecord": "CR123456",
  "taxId": "123456789"
}
```

### Login

```bash
POST /api/v1/auth/login
{
  "email": "ahmed@example.com",
  "password": "<your-password, at least 10 characters>"
}
```

## 📋 API Endpoints

### Authentication

- `POST /api/v1/auth/register` - Register customer
- `POST /api/v1/auth/register-trader` - Register trader
- `POST /api/v1/auth/login` - Login
- `GET /api/v1/auth/me` - Get current user

### Products

- `GET /api/v1/products` - List products (with filters, pagination)
- `GET /api/v1/products/:id` - Get product details
- `POST /api/v1/products` - Create product (Trader only)
- `PATCH /api/v1/products/:id` - Update product (Owner/Admin)
- `DELETE /api/v1/products/:id` - Delete product (Owner/Admin)

### Categories

- `GET /api/v1/categories` - List categories
- `GET /api/v1/categories/:id` - Get category
- `POST /api/v1/categories` - Create category (Admin only)
- `PATCH /api/v1/categories/:id` - Update category (Admin only)
- `DELETE /api/v1/categories/:id` - Delete category (Admin only)

### Traders

- `GET /api/v1/traders` - List all traders
- `GET /api/v1/traders/:id` - Get trader by ID
- `GET /api/v1/traders/slug/:slug` - Get trader by slug
- `GET /api/v1/traders/me` - Get my trader profile (Trader only)

### Orders

- `GET /api/v1/orders` - Get orders (filtered by role)
- `GET /api/v1/orders/:id` - Get order details
- `POST /api/v1/orders` - Create order
- `PATCH /api/v1/orders/:id/status` - Update order status

### Trader lists (sub-orders, listings, returns)

- `GET /api/v1/sub-orders/trader`, `GET /api/v1/supplier/listings`, `GET /api/v1/returns/trader` (Trader only)
- Optional `status` (one value or a comma-separated list; listings also `lowStock=true` = stock ≤ 5) and `search`
  (every word must match; max 100 chars, first 5 words used): sub-orders → order number, customer name/phone, item name;
  listings → item name, Arabic name, brand, category; returns → return number, order number, customer name/phone, item name.
- Without `page`: the plain array (web trader portal). With `page` (+ `limit`, default 20, max 100):
  `{ items, total, page, limit, counts }` where `counts` = `{ [status]: n, all }` (listings also `lowStock`) for the
  current search, ignoring the status filter (tab totals). Bad `page`/`limit`/`status`/`search`/`lowStock` → 400.

### Reviews

- `POST /api/v1/reviews` - Create review

### Favorites

- `GET /api/v1/favorites` - Get all favorites
- `POST /api/v1/favorites/:productId` - Add to favorites
- `DELETE /api/v1/favorites/:productId` - Remove from favorites

### Upload

- `POST /api/v1/upload/image` - Upload image (Cloudinary)

### Admin

- `GET /api/v1/admin/stats` - Get platform statistics (Admin only)

## 🗄️ Database

The project uses **MySQL/MariaDB** with Prisma ORM. The database schema is managed with Prisma. Key models:

**See [DATABASE_SETUP.md](./DATABASE_SETUP.md) for detailed database setup instructions.**

- **User** - Base user entity (ADMIN, TRADER, CUSTOMER roles)
- **TraderProfile** - Trader/vendor information
- **Product** - Products with images, pricing, stock
- **Category** - Product categories (hierarchical)
- **Order** - Customer orders
- **OrderItem** - Order line items
- **Review** - Product/trader reviews
- **Favorite** - User wishlist
- **Address** - Shipping addresses

See `prisma/schema.prisma` for complete schema.

## 🧪 Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

## 📝 Scripts

```bash
# Development
npm run start:dev

# Production build
npm run build
npm run start:prod

# Database
npm run prisma:generate    # Generate Prisma Client
npm run prisma:migrate     # Run migrations
npm run prisma:studio      # Open Prisma Studio

# Code quality
npm run lint               # Lint code
npm run format             # Format code
```

## 🔒 Security

- JWT-based authentication
- Password hashing with bcrypt
- Input validation with class-validator
- SQL injection prevention (Prisma ORM)
- CORS protection
- Helmet for security headers

## 🌍 Egypt Market Features

- EGP currency support
- Egypt governorates for shipping
- Arabic/English language support (ready)
- WhatsApp integration ready
- Local payment methods (COD, bank transfer)

## 📦 Project Structure

```
backend/
├── src/
│   ├── auth/              # Authentication module
│   ├── users/             # User management
│   ├── traders/           # Trader management
│   ├── products/           # Product management
│   ├── categories/         # Category management
│   ├── orders/             # Order management
│   ├── reviews/            # Reviews & ratings
│   ├── favorites/         # Wishlist
│   ├── upload/            # File upload
│   ├── admin/             # Admin panel
│   ├── prisma/            # Prisma service
│   ├── common/            # Shared utilities
│   ├── main.ts            # Application entry
│   └── app.module.ts      # Root module
├── prisma/
│   └── schema.prisma      # Database schema
└── package.json
```

## 🚢 Deployment

See [../DEPLOYMENT.md](../DEPLOYMENT.md) for detailed deployment instructions.

## 📖 Additional Documentation

- [API Documentation](../API.md) - Complete API reference
- [Architecture](../ARCHITECTURE.md) - System architecture
- [Deployment Guide](../DEPLOYMENT.md) - Deployment instructions

---

**Built with NestJS** | **MySQL/MariaDB + Prisma** | **Production Ready** 🚀
