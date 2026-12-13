# Elevator Spare Parts Marketplace

Montra (montralift.com): an Arabic-first marketplace for elevator spare parts, services and cabins, built with NestJS, Next.js 16, Expo and MySQL. It has eight parts (open request-for-quote market, store, services, tenders, used market, BOM tool, cabin studio, pro pricing). **Start with [docs/MASTER_PLAN.md](./docs/MASTER_PLAN.md).**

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

- **Next.js 16** - React framework with App Router
- **TypeScript** - Type safety
- **TailwindCSS** - Utility-first CSS
- **Zustand** - State management
- **shadcn/ui** - UI components

## 📁 Project Structure

```
elevator-ecommerce/
├── backend/              # NestJS Backend API
├── frontend-client/       # Customer marketplace (Next.js)
├── frontend-trader/       # Trader dashboard (Next.js)
├── frontend-admin/        # Admin panel (Next.js)
├── docs/                 # Documentation
├── scripts/               # Deployment & utility scripts
└── docker-compose.*.yml   # Docker configurations
```

## 🚀 Quick Start

### التطوير المحلي (Local Development)

**الطريقة الموصى بها - Docker مع Hot Reload:**

```bash
# بدء بيئة التطوير الكاملة
./start-dev-env.sh

# أو مع عرض الـ logs
./start-dev-env.sh --logs

# إعادة بناء كاملة
./start-dev-env.sh --rebuild
```

**الخدمات المتاحة:**
- Backend API: http://localhost:4422
- Frontend Client: http://localhost:3001
- Frontend Trader: http://localhost:3002
- Frontend Admin: http://localhost:3003

**للمزيد من التفاصيل:** راجع [DEV_QUICK_START.md](./DEV_QUICK_START.md)

### التطوير بدون Docker (اختياري)

<details>
<summary>إعداد Backend</summary>

```bash
cd backend
npm install
cp .env.example .env
# عدل .env بالقيم المناسبة
npm run prisma:generate
npm run prisma:migrate
npm run start:dev
```
</details>

<details>
<summary>إعداد Frontend</summary>

```bash
cd frontend-client  # أو frontend-trader, frontend-admin
npm install
# عدل .env.local
npm run dev
```
</details>

## 📚 Documentation

### البدء السريع
- **[DEV_QUICK_START.md](./DEV_QUICK_START.md)** - دليل التطوير المحلي مع Hot Reload
- **[docs/MASTER_PLAN.md](./docs/MASTER_PLAN.md)** - الخطة الكاملة وقرارات صاحب الشركة والحالة (المرجع الأول)
- **[docs/MONEY.md](./docs/MONEY.md)** - الفلوس: هامش واحد ودفتر مستحقات واحد
- ~~SYSTEM_OVERVIEW.md~~ - مُلغى، فاضل للتاريخ بس (راجع MASTER_PLAN)
- **[docs/archive/](./docs/archive/)** - ملخصات قديمة من مراحل سابقة (للرجوع فقط)

### الوثائق الأساسية
- **[docs/API.md](./docs/API.md)** - وثائق API الكاملة
- **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)** - الـ stack الحالي وأين يعمل كل جزء
- **[docs/STORE.md](./docs/STORE.md)**, **[docs/OPEN_MARKET.md](./docs/OPEN_MARKET.md)**, **[docs/SUPPLIER_SELECTION.md](./docs/SUPPLIER_SELECTION.md)** - المتجر والسوق المفتوح واختيار المورّد
- **[legal/SUPPLIER_AGREEMENT.md](./legal/SUPPLIER_AGREEMENT.md)** - مسودة اتفاقية المورّد (تحتاج مراجعة محامٍ)

### مراجعات المنتج (Audit)
- **[docs/MONTRA_PRODUCT_AUDIT.md](./docs/MONTRA_PRODUCT_AUDIT.md)**, **[MONTRA_TECHNICAL_AUDIT.md](./docs/MONTRA_TECHNICAL_AUDIT.md)**, **[MONTRA_UX_AUDIT.md](./docs/MONTRA_UX_AUDIT.md)**, **[MONTRA_SEO_AUDIT.md](./docs/MONTRA_SEO_AUDIT.md)**
- **[docs/MONTRA_IMPLEMENTATION_ROADMAP.md](./docs/MONTRA_IMPLEMENTATION_ROADMAP.md)** و**[docs/MONTRA_EXECUTION_PROGRESS.md](./docs/MONTRA_EXECUTION_PROGRESS.md)**
- **[docs/DATABASE_SETUP.md](./docs/DATABASE_SETUP.md)** - إعداد قاعدة البيانات
- **[DEPLOYMENT.md](./DEPLOYMENT.md)** - دليل النشر للإنتاج

### للمزيد
- **[docs/README.md](./docs/README.md)** - فهرس شامل لجميع الوثائق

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
  "password": "<your-password, at least 10 characters>",
  "phone": "+201234567890"
}
```

### Register as Trader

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

النشر يتم تلقائياً عبر **GitHub Actions** عند الـ push على `master`.

### النشر اليدوي (عند الحاجة)

راجع [DEPLOYMENT.md](./DEPLOYMENT.md) للتفاصيل الكاملة.

**ملاحظة:** الإنتاج يعمل على VPS مع Docker Compose. جميع النطاقات محمية بـ SSL:
- montralift.com
- api.montralift.com
- admin.montralift.com
- trader.montralift.com

## 📝 Environment Variables

### Backend (.env)

```env
DATABASE_URL=mysql://root:password@localhost:3306/elevator_marketplace
JWT_SECRET=...
JWT_EXPIRE=7d
PORT=4422
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
CORS_ORIGIN=http://localhost:3001
```

### Frontend (.env.local)

```env
NEXT_PUBLIC_API_URL=http://localhost:4422/api/v1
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
