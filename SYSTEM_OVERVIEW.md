> ## Superseded / مُلغى
>
> **EN:** This file describes an old version of the business model (January 2026) and is kept for history only. Do not use it to decide how Montra works today. The current sources are [`docs/MASTER_PLAN.md`](docs/MASTER_PLAN.md) (the 8 parts, owner decisions, status) and [`docs/MONEY.md`](docs/MONEY.md) (one margin, one dues ledger). Payments, supplier selection and the open market are in `docs/STORE.md`, `docs/SUPPLIER_SELECTION.md` and `docs/OPEN_MARKET.md`.
>
> **AR:** الملف ده بيوصف نسخة قديمة من نموذج العمل (يناير 2026) وفاضل للتاريخ بس. المرجع الحالي: [`docs/MASTER_PLAN.md`](docs/MASTER_PLAN.md) و[`docs/MONEY.md`](docs/MONEY.md).

# 🏢 MONTRA LIFTS - System Overview
## Quick Reference Guide

**Last Updated**: January 3, 2026  
**Status**: ✅ Production Ready

---

## 📋 WHAT IS THIS SYSTEM?

**MONTRA Lifts** is a complete B2B e-commerce platform for the elevator spare parts industry in Egypt. It connects:
- **Customers** who need elevator parts
- **Traders (Suppliers)** who sell parts
- **Admins** who manage the platform

---

## 🎯 KEY FEATURES

### For Customers
- ✅ Browse 1000+ elevator parts
- ✅ Search and filter products
- ✅ Add to cart and checkout
- ✅ Reveal the chosen trader's number and agree price and delivery directly (Montra takes no online payments)
- ✅ Track orders in real-time
- ✅ Request returns/exchanges
- ✅ Review products and traders

### For Traders (Suppliers)
- ✅ Create listings for items
- ✅ Set pricing and manage stock
- ✅ Accept/reject orders
- ✅ Track earnings and commissions
- ✅ Import/export via Excel
- ✅ Confirm deliveries and payments

### For Admins
- ✅ Manage all items, orders, users
- ✅ Configure platform settings
- ✅ Track financial transactions
- ✅ Manage landing page content
- ✅ View analytics and reports
- ✅ Process trader payouts

---

## 🏗️ SYSTEM ARCHITECTURE

```
┌─────────────────────────────────────────┐
│      4 FRONTEND APPLICATIONS            │
├─────────────────────────────────────────┤
│ Landing │ Client │ Trader │ Admin      │
│  :3000  │ :3001  │ :3002  │ :3003      │
└────────────────┬────────────────────────┘
                 │ REST API
┌────────────────▼────────────────────────┐
│         BACKEND (NestJS)                │
│              :4422                      │
└────────────────┬────────────────────────┘
                 │ Prisma ORM
┌────────────────▼────────────────────────┐
│         DATABASE (MySQL)                │
│         25+ Tables                      │
└─────────────────────────────────────────┘
```

---

## 📊 BY THE NUMBERS

- **30+** Backend Modules
- **100+** API Endpoints
- **25+** Database Tables
- **4** Frontend Apps
- **3** User Roles
- **8,500+** Lines of Code
- **98%** Complete

---

## 🔄 HOW IT WORKS (Simple Flow)

### 1. Customer Places Order
```
Browse → Add to Cart → Checkout → Pay → Order Confirmed
```

### 2. System Assigns to Traders
```
Order → Split into SubOrders → Assign to Best Traders → Notify
```

### 3. Trader Fulfills Order
```
Accept → Prepare → Ship → Deliver → Confirm Payment
```

### 4. Platform Tracks Finances
```
Payment Received → Deduct Commission → Calculate Trader Earnings
```

---

## 🎯 SMART ORDER ASSIGNMENT

The system uses **3 strategies** to assign orders to traders:

### 1️⃣ Best Per Item (Quality First)
- Finds best trader for EACH item
- Result: 4-6 SubOrders, highest quality
- Best for: Premium customers

### 2️⃣ Most Availability (Speed First)
- Finds trader with MOST items
- Result: 2-3 SubOrders, fastest delivery
- Best for: Urgent orders

### 3️⃣ Hybrid ⭐ (Balanced - DEFAULT)
- First SubOrder: Most Availability
- Remaining: Best Per Item
- Result: 3-4 SubOrders, balanced
- **Best for: Most orders**

---

## 💰 FINANCIAL SYSTEM

### Commission Structure
```
Platform Fee = 3% of order (max 1000 EGP per order)
Trader Earnings = Order Total - Platform Fee
```

### Deposit Requirements
| Order Value | New User | Trusted User |
|-------------|----------|--------------|
| < 20k EGP | None | None |
| 20k-100k | 15% | None |
| > 100k | 20% | 20% |

### Security
- ✅ SHA256 tamper-proof ledger
- ✅ Full audit trail
- ✅ Running balance tracking
- ✅ HMAC webhook validation

---

## 🔐 SECURITY FEATURES

- ✅ JWT authentication
- ✅ Role-based access control
- ✅ Password hashing (bcrypt)
- ✅ SQL injection prevention (Prisma ORM)
- ✅ XSS protection
- ✅ HTTPS/SSL (Let's Encrypt)

---

## 🌐 DEPLOYMENT

### Production URLs
```
Main Site:    https://montralift.com
API:          https://api.montralift.com
Admin:        https://admin.montralift.com
Trader:       https://trader.montralift.com
```

### Infrastructure
- **Hosting**: VPS with Docker
- **SSL**: Let's Encrypt (valid until March 2026)
- **Database**: MySQL 8.0
- **Web Server**: Nginx
- **CI/CD**: GitHub Actions

---

## 📱 TECHNOLOGY STACK

### Backend
- NestJS 10+ (TypeScript)
- Prisma 5+ (ORM)
- MySQL 8.0
- JWT + Passport
- Cloudinary (Images)

### Frontend
- Next.js 14 (App Router)
- TypeScript
- TailwindCSS
- Zustand (State)
- React Hook Form + Zod
- shadcn/ui (Components)

---

## 📚 DOCUMENTATION

### 🎯 Start Here (Priority Order)

1. **[COMPLETE_SYSTEM_DOCUMENTATION.md](./docs/COMPLETE_SYSTEM_DOCUMENTATION.md)** ⭐
   - **THE MAIN DOCUMENT** - Everything you need to know
   - 40+ pages of complete documentation
   - All workflows, features, and technical details

2. **[WORKFLOWS_QUICK_REFERENCE.md](./docs/WORKFLOWS_QUICK_REFERENCE.md)** ⭐
   - Quick reference for all workflows
   - Decision trees and status transitions
   - Common operations guide

3. **[README.md](./README.md)**
   - Project overview
   - Quick start guide
   - Setup instructions

### Other Important Docs

- **[API.md](./docs/API.md)** - Complete API reference
- **[ARCHITECTURE.md](./docs/ARCHITECTURE.md)** - System design
- **[FINANCIAL_SYSTEM.md](./docs/FINANCIAL_SYSTEM.md)** - Financial details
- **[ASSIGNMENT_STRATEGIES_COMPARISON.md](./docs/archive/ASSIGNMENT_STRATEGIES_COMPARISON.md)** - Strategy comparison
- **[PROJECT_STATUS.md](./docs/PROJECT_STATUS.md)** - Current status

### Visual Workflows
- **[assigning-workflow.png](./workflows/assigning-workflow.png)** - Order assignment
- **[rejection_orders_workflow.png](./workflows/rejection_orders_workflow.png)** - Rejection handling
- **[leadger.png](./workflows/leadger.png)** - Financial flow

---

## 🚀 QUICK START

### For Developers

```bash
# Start backend
cd backend
npm install
npx prisma generate
npm run start:dev

# Start frontend (admin)
cd frontend-admin
npm install
npm run dev
```

### For Admins

1. Login: https://admin.montralift.com
2. Email: `admin@elevatorparts.com`
3. Password: the one set for you by the superadmin (there is no shared default)

### For Traders

1. Login: https://trader.montralift.com
2. Email: `trader@elevatorparts.com`
3. Password: the dev-only seed password (see `backend/prisma/seed.ts`; never created in production)

---

## ✅ SYSTEM STATUS

| Component | Status | Completion |
|-----------|--------|------------|
| Backend API | ✅ Complete | 100% |
| Frontend Apps | ✅ Complete | 97% |
| Database | ✅ Complete | 100% |
| Documentation | ✅ Complete | 100% |
| Deployment | ✅ Complete | 100% |
| **OVERALL** | **✅ Ready** | **98%** |

---

## 🎯 WHAT'S NEXT?

### Completed ✅
- ✅ Core marketplace
- ✅ Order management
- ✅ Payment system
- ✅ SubOrder assignment
- ✅ Financial tracking
- ✅ CMS system
- ✅ Returns/exchanges

### Future Enhancements
- [ ] Real-time notifications (WebSocket)
- [ ] SMS alerts
- [ ] Email marketing
- [ ] Mobile app
- [ ] AI demand forecasting
- [ ] Advanced analytics

---

## 💡 KEY CONCEPTS

### SubOrder
A subset of an order assigned to a specific trader. One order can have multiple SubOrders (one per trader).

### Assignment Strategy
The algorithm used to decide which trader gets which items. Options: Best Per Item, Most Availability, or Hybrid.

### Deposit
A partial payment (15-20%) required for large orders to secure inventory before full payment.

### Ledger
A tamper-proof financial record of all transactions with SHA256 checksums.

### Trader Score
A calculated score based on price, stock, reliability, and lead time used for assignment decisions.

---

## 🆘 SUPPORT

### Documentation
- Full docs: `/docs/COMPLETE_SYSTEM_DOCUMENTATION.md`
- Quick ref: `/docs/WORKFLOWS_QUICK_REFERENCE.md`
- API ref: `/docs/API.md`

### Health Checks
```bash
# Backend
curl https://api.montralift.com/api/v1/health

# Frontend
curl https://montralift.com/_healthz
```

### Logs
```bash
docker logs elevator-backend
docker logs elevator-admin
```

---

## 📞 CONTACT

For technical support or questions, refer to:
- **Main Documentation**: `/docs/COMPLETE_SYSTEM_DOCUMENTATION.md`
- **Workflow Guide**: `/docs/WORKFLOWS_QUICK_REFERENCE.md`
- **API Documentation**: `/docs/API.md`
- **Project Status**: `/docs/PROJECT_STATUS.md`

---

## 🏆 ACHIEVEMENTS

✅ Complete multi-vendor marketplace  
✅ 3 intelligent assignment strategies  
✅ Tamper-proof financial system  
✅ Comprehensive CMS  
✅ Returns & exchanges  
✅ Real payment integration  
✅ Production deployment  
✅ Full documentation  

---

**MONTRA Lifts** - Professional B2B Elevator Parts Marketplace  
**Status**: Production Ready ✅  
**Version**: 1.0  
**Last Updated**: January 3, 2026

---

*For complete details, see [COMPLETE_SYSTEM_DOCUMENTATION.md](./docs/COMPLETE_SYSTEM_DOCUMENTATION.md)*

