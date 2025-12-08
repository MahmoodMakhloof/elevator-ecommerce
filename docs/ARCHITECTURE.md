# Elevator Spare Parts Marketplace - System Architecture

## 🏗️ System Overview

A professional multi-vendor marketplace platform for elevator spare parts in Egypt, built with modern, scalable technologies.

## 📐 Architecture Pattern

**Layered Architecture** with clear separation of concerns:

```
┌─────────────────────────────────────┐
│         Presentation Layer          │
│    (Next.js 14 - Frontend)         │
└──────────────┬──────────────────────┘
               │
┌──────────────▼──────────────────────┐
│         API Gateway Layer            │
│    (NestJS REST API)                 │
└──────────────┬──────────────────────┘
               │
┌──────────────▼──────────────────────┐
│      Business Logic Layer            │
│    (Services, DTOs, Validators)      │
└──────────────┬──────────────────────┘
               │
┌──────────────▼──────────────────────┐
│        Data Access Layer             │
│    (Prisma ORM + MySQL/MariaDB)      │
└──────────────────────────────────────┘
```

## 🛠️ Technology Stack

### Backend
- **Framework**: NestJS 10+ (Enterprise-grade Node.js framework)
- **Language**: TypeScript
- **Database**: MySQL 8.0+ / MariaDB 10.5+
- **ORM**: Prisma 5+
- **Authentication**: JWT with Passport
- **Validation**: class-validator, class-transformer
- **File Upload**: Multer + Cloudinary
- **Caching**: Redis (optional)
- **API Docs**: Swagger/OpenAPI

### Frontend
- **Framework**: Next.js 14+ (App Router)
- **Language**: TypeScript
- **Styling**: TailwindCSS 3+
- **State Management**: Zustand
- **Forms**: React Hook Form + Zod
- **HTTP Client**: Axios
- **UI Components**: shadcn/ui
- **Icons**: Lucide React

### Infrastructure
- **Database**: MySQL/MariaDB (production: AWS RDS, DigitalOcean, or managed MySQL)
- **File Storage**: Cloudinary or AWS S3
- **Caching**: Redis (optional)
- **Deployment**: 
  - Backend: Railway, Render, or AWS
  - Frontend: Vercel
  - Database: AWS RDS, DigitalOcean, PlanetScale, or Railway MySQL

## 📁 Project Structure

```
elevator-marketplace/
├── backend/                          # NestJS Backend
│   ├── src/
│   │   ├── main.ts                  # Application entry point
│   │   ├── app.module.ts            # Root module
│   │   ├── config/                  # Configuration files
│   │   │   ├── database.config.ts
│   │   │   ├── cloudinary.config.ts
│   │   │   └── app.config.ts
│   │   ├── common/                  # Shared utilities
│   │   │   ├── decorators/
│   │   │   ├── filters/
│   │   │   ├── guards/
│   │   │   ├── interceptors/
│   │   │   └── pipes/
│   │   ├── auth/                    # Authentication module
│   │   │   ├── auth.controller.ts
│   │   │   ├── auth.service.ts
│   │   │   ├── dto/
│   │   │   │   ├── login.dto.ts
│   │   │   │   ├── register.dto.ts
│   │   │   │   └── register-trader.dto.ts
│   │   │   ├── strategies/
│   │   │   │   └── jwt.strategy.ts
│   │   │   └── guards/
│   │   │       ├── jwt-auth.guard.ts
│   │   │       └── roles.guard.ts
│   │   ├── users/                   # User management
│   │   │   ├── users.controller.ts
│   │   │   ├── users.service.ts
│   │   │   └── dto/
│   │   ├── traders/                 # Trader/Vendor module
│   │   │   ├── traders.controller.ts
│   │   │   ├── traders.service.ts
│   │   │   ├── dto/
│   │   │   └── traders.module.ts
│   │   ├── products/                # Product management
│   │   │   ├── products.controller.ts
│   │   │   ├── products.service.ts
│   │   │   ├── dto/
│   │   │   │   ├── create-product.dto.ts
│   │   │   │   ├── update-product.dto.ts
│   │   │   │   └── filter-product.dto.ts
│   │   │   └── products.module.ts
│   │   ├── categories/             # Category management
│   │   │   ├── categories.controller.ts
│   │   │   ├── categories.service.ts
│   │   │   └── dto/
│   │   ├── orders/                  # Order management
│   │   │   ├── orders.controller.ts
│   │   │   ├── orders.service.ts
│   │   │   ├── dto/
│   │   │   └── orders.module.ts
│   │   ├── reviews/                 # Reviews & ratings
│   │   │   ├── reviews.controller.ts
│   │   │   ├── reviews.service.ts
│   │   │   └── dto/
│   │   ├── favorites/               # Wishlist/Favorites
│   │   │   ├── favorites.controller.ts
│   │   │   └── favorites.service.ts
│   │   ├── upload/                  # File upload
│   │   │   ├── upload.controller.ts
│   │   │   └── upload.service.ts
│   │   └── admin/                   # Admin panel APIs
│   │       ├── admin.controller.ts
│   │       └── admin.service.ts
│   ├── prisma/
│   │   ├── schema.prisma            # Database schema
│   │   └── migrations/              # Migration files
│   ├── test/                        # E2E tests
│   ├── .env.example
│   ├── nest-cli.json
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/                        # Next.js Frontend
│   ├── app/                         # App Router
│   │   ├── layout.tsx
│   │   ├── page.tsx                 # Homepage
│   │   ├── (auth)/
│   │   │   ├── login/
│   │   │   ├── register/
│   │   │   └── register-trader/
│   │   ├── (customer)/
│   │   │   ├── products/
│   │   │   │   ├── page.tsx         # Product listing
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx    # Product details
│   │   │   ├── vendors/
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx    # Vendor profile
│   │   │   ├── cart/
│   │   │   │   └── page.tsx
│   │   │   ├── orders/
│   │   │   │   ├── page.tsx
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx
│   │   │   ├── favorites/
│   │   │   │   └── page.tsx
│   │   │   └── profile/
│   │   │       └── page.tsx
│   │   ├── (trader)/
│   │   │   ├── dashboard/
│   │   │   │   ├── page.tsx
│   │   │   │   ├── products/
│   │   │   │   ├── orders/
│   │   │   │   └── analytics/
│   │   │   └── settings/
│   │   │       └── page.tsx
│   │   └── (admin)/
│   │       ├── admin/
│   │       │   ├── dashboard/
│   │       │   ├── traders/
│   │       │   ├── products/
│   │       │   ├── orders/
│   │       │   └── categories/
│   │       └── layout.tsx
│   ├── components/                 # Reusable components
│   │   ├── ui/                      # shadcn/ui components
│   │   ├── layout/
│   │   │   ├── Header.tsx
│   │   │   ├── Footer.tsx
│   │   │   └── Sidebar.tsx
│   │   ├── product/
│   │   │   ├── ProductCard.tsx
│   │   │   ├── ProductList.tsx
│   │   │   └── ProductFilters.tsx
│   │   ├── vendor/
│   │   │   └── VendorCard.tsx
│   │   └── order/
│   │       └── OrderCard.tsx
│   ├── lib/
│   │   ├── api/                     # API client
│   │   │   └── client.ts
│   │   ├── utils/
│   │   │   └── cn.ts
│   │   └── store/                   # Zustand stores
│   │       ├── auth.store.ts
│   │       └── cart.store.ts
│   ├── hooks/                       # Custom React hooks
│   ├── types/                       # TypeScript types
│   ├── public/                      # Static assets
│   ├── .env.local.example
│   ├── next.config.js
│   ├── tailwind.config.ts
│   ├── package.json
│   └── tsconfig.json
│
├── docs/                            # Documentation
│   ├── API.md
│   ├── DEPLOYMENT.md
│   └── DATABASE.md
│
└── README.md
```

## 🔐 Authentication & Authorization

### Roles
1. **ADMIN**: Full system access
2. **TRADER**: Can manage products, orders, profile
3. **CUSTOMER**: Can browse, order, review

### Flow
```
1. User registers → JWT token issued
2. Token stored in httpOnly cookie (or localStorage)
3. Protected routes check JWT via Guard
4. Role-based access via @Roles() decorator
```

## 📊 Database Design

### Core Entities
- **User**: Base user entity (email, password, role)
- **TraderProfile**: Extended trader information
- **Category**: Product categories (hierarchical)
- **Product**: Products with images, pricing, stock
- **ProductImage**: Separate images table
- **Order**: Customer orders
- **OrderItem**: Order line items
- **Review**: Product/trader reviews
- **Favorite**: User wishlist
- **Address**: Shipping addresses

### Relationships
- User 1:1 TraderProfile (optional)
- Category 1:N Product
- TraderProfile 1:N Product
- Product 1:N ProductImage
- User 1:N Order
- Order 1:N OrderItem
- OrderItem N:1 Product
- User 1:N Review
- Product 1:N Review
- User 1:N Favorite
- Product 1:N Favorite

## 🚀 API Design Principles

1. **RESTful**: Standard HTTP methods
2. **Versioning**: `/api/v1/` prefix
3. **Pagination**: Query params `?page=1&limit=20`
4. **Filtering**: Query params for filters
5. **Sorting**: `?sort=price&order=asc`
6. **Error Handling**: Consistent error responses
7. **Validation**: DTOs with class-validator

## 🔒 Security Measures

1. **JWT Authentication**: Secure token-based auth
2. **Password Hashing**: bcrypt with salt rounds
3. **Input Validation**: DTO validation on all endpoints
4. **SQL Injection**: Prisma ORM prevents SQL injection
5. **XSS Protection**: Input sanitization
6. **CORS**: Configured for frontend domain
7. **Rate Limiting**: Throttle API requests
8. **File Upload**: Validate file types and sizes

## 📈 Scaling Strategy

### Horizontal Scaling
- Load balancer for multiple backend instances
- Database read replicas
- Redis for session/cache sharing

### Vertical Scaling
- Optimize database queries
- Add indexes on frequently queried fields
- Implement caching layer

### Performance Optimization
- Database query optimization
- Image CDN (Cloudinary)
- API response caching
- Lazy loading for images
- Code splitting in frontend

## 🧪 Testing Strategy

1. **Unit Tests**: Services and utilities
2. **Integration Tests**: API endpoints
3. **E2E Tests**: Critical user flows
4. **Load Testing**: Performance under load

## 📱 MVP Features

### Phase 1 (MVP)
- ✅ User registration/login
- ✅ Trader registration
- ✅ Product listing with categories
- ✅ Product details
- ✅ WhatsApp contact integration
- ✅ Basic order system (optional)
- ✅ Admin panel (basic)

### Phase 2
- Full order management
- Payment integration
- Reviews & ratings
- Wishlist
- Advanced search
- Trader dashboard

### Phase 3
- Analytics
- Notifications
- Chat system
- Mobile app
- Advanced features

## 🌍 Egypt Market Specifics

- **Currency**: EGP (Egyptian Pound)
- **Payment**: COD, Bank Transfer, Mobile Wallets
- **Shipping**: Egypt governorates
- **Language**: Arabic/English support
- **WhatsApp**: Primary communication channel
- **Tax**: VAT compliance

## 📝 Code Quality Standards

1. **TypeScript**: Strict mode enabled
2. **ESLint**: Code linting
3. **Prettier**: Code formatting
4. **Conventional Commits**: Git commit messages
5. **Code Reviews**: Before merging
6. **Documentation**: JSDoc comments

## 🔄 CI/CD Pipeline

1. **GitHub Actions**: Automated testing
2. **Build**: TypeScript compilation
3. **Test**: Run test suite
4. **Deploy**: Auto-deploy on main branch
5. **Database Migrations**: Auto-run on deploy

## 📚 Documentation

- API Documentation (Swagger)
- Database Schema Documentation
- Deployment Guide
- Development Setup Guide
- Architecture Decisions Record (ADR)

---

**Built for Production** | **Scalable Architecture** | **Egypt Market Ready** 🇪🇬

