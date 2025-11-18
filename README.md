# Elevator Spare Parts Marketplace

A professional multi-vendor marketplace platform for elevator spare parts in Egypt, built with NestJS, Next.js 14, and MySQL/MariaDB.

## 🚀 Features

### Core Features

- ✅ Multi-vendor system (traders can create accounts and list products)
- ✅ Product categories (motors, controllers, doors, coils, relays, sensors)
- ✅ Product details with images, price, stock, brand, model
- ✅ Customer accounts (browse products, place orders)
- ✅ Order system with order items
- ✅ Admin panel
- ✅ Trader dashboard
- ✅ Reviews & ratings
- ✅ Wishlist / favorites
- ✅ Search with filters
- ✅ WhatsApp integration for MVP

### MVP Features

- View products
- Contact vendors via WhatsApp
- Place orders in system (optional)

## 🛠️ Tech Stack

### Backend

- **NestJS 10+** - Enterprise Node.js framework
- **MySQL/MariaDB** - Relational database
- **Prisma** - Modern ORM
- **JWT** - Authentication
- **Swagger** - API documentation

### Frontend

- **Next.js 14** - React framework with App Router
- **TypeScript** - Type safety
- **TailwindCSS** - Utility-first CSS
- **Zustand** - State management
- **shadcn/ui** - UI components

## 📁 Project Structure

```
elevator-marketplace/
├── backend/          # NestJS Backend API
├── frontend/         # Next.js 14 Frontend
├── docs/            # Documentation
├── ARCHITECTURE.md  # System architecture
└── API.md           # API documentation
```

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- MySQL 8.0+ or MariaDB 10.5+
- npm or yarn

### Backend Setup

1. **Navigate to backend directory:**

```bash
cd backend
```

2. **Install dependencies:**

```bash
npm install
```

3. **Set up environment variables:**

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
DATABASE_URL="mysql://root:password@localhost:3306/elevator_marketplace"
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRE=7d
PORT=3000
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
```

**Note:** Replace `root` and `password` with your MySQL/MariaDB credentials. See [backend/DATABASE_SETUP.md](./backend/DATABASE_SETUP.md) for detailed setup instructions.

4. **Set up database:**

```bash
# Generate Prisma Client
npm run prisma:generate

# Run migrations
npm run prisma:migrate

# (Optional) Open Prisma Studio
npm run prisma:studio
```

5. **Start the server:**

```bash
# Development
npm run start:dev

# Production
npm run build
npm run start:prod
```

The API will be available at `http://localhost:3000`
Swagger docs at `http://localhost:3000/api-docs`

### Frontend Setup

1. **Navigate to frontend directory:**

```bash
cd frontend
```

2. **Install dependencies:**

```bash
npm install
```

3. **Set up environment variables:**

```bash
cp .env.local.example .env.local
```

Edit `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
```

4. **Start the development server:**

```bash
npm run dev
```

The frontend will be available at `http://localhost:3001`

## 📚 Documentation

- [Architecture Documentation](./ARCHITECTURE.md) - System architecture and design decisions
- [API Documentation](./API.md) - Complete API reference
- [Deployment Guide](./DEPLOYMENT.md) - Production deployment instructions
- [Project Status](./PROJECT_STATUS.md) - Current status and progress
- [Backend README](./backend/README.md) - Backend-specific documentation
- [Database Setup](./backend/DATABASE_SETUP.md) - MySQL/MariaDB setup guide

## 🔐 Authentication

The platform supports three user roles:

1. **ADMIN** - Full system access
2. **TRADER** - Can manage products, orders, profile
3. **CUSTOMER** - Can browse, order, review

### Register as Customer

```bash
POST /api/v1/auth/register
{
  "name": "Ahmed Mohamed",
  "email": "ahmed@example.com",
  "password": "password123",
  "phone": "+201234567890"
}
```

### Register as Trader

```bash
POST /api/v1/auth/register-trader
{
  "name": "Trader Name",
  "email": "trader@example.com",
  "password": "password123",
  "phone": "+201234567890",
  "companyName": "Elevator Parts Co.",
  "commercialRecord": "CR123456",
  "taxId": "123456789"
}
```

## 📱 WhatsApp Integration

For MVP, products display trader contact information with WhatsApp links:

```javascript
// Example WhatsApp link generation
const whatsappLink = `https://wa.me/${traderPhone}?text=Hello, I'm interested in ${productName}`;
```

## 🗄️ Database

The database schema is managed with Prisma. Key models:

- **User** - Base user entity
- **TraderProfile** - Trader/vendor information
- **Product** - Products with images, pricing
- **Category** - Product categories
- **Order** - Customer orders
- **OrderItem** - Order line items
- **Review** - Product/trader reviews
- **Favorite** - User wishlist

See `backend/prisma/schema.prisma` for complete schema.

## 🧪 Testing

```bash
# Backend tests
cd backend
npm run test

# E2E tests
npm run test:e2e
```

## 🚢 Deployment

### Backend Deployment

1. **Build the application:**

```bash
npm run build
```

2. **Set production environment variables**

3. **Deploy to:**
   - Railway
   - Render
   - AWS
   - DigitalOcean

### Frontend Deployment

1. **Build the application:**

```bash
npm run build
```

2. **Deploy to:**
   - Vercel (recommended for Next.js)
   - Netlify
   - AWS Amplify

### Database

- **Production**: Use managed MySQL/MariaDB (AWS RDS, DigitalOcean, PlanetScale, or Railway)

## 📝 Environment Variables

### Backend (.env)

```env
DATABASE_URL=mysql://root:password@localhost:3306/elevator_marketplace
JWT_SECRET=...
JWT_EXPIRE=7d
PORT=3000
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
CORS_ORIGIN=http://localhost:3001
```

### Frontend (.env.local)

```env
NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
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
- WhatsApp integration
- Local payment methods (COD, bank transfer)

## 📈 Roadmap

### Phase 1 (MVP) ✅

- User authentication
- Product listing
- WhatsApp contact
- Basic order system

### Phase 2

- Full order management
- Payment integration
- Reviews & ratings
- Advanced search

### Phase 3

- Analytics dashboard
- Notifications
- Chat system
- Mobile app

## 🤝 Contributing

This is a private project for elevator parts marketplace.

## 📄 License

ISC

---

**Built for Production** | **Egypt Market Ready** 🇪🇬 | **Multi-Vendor Marketplace** 🏪
