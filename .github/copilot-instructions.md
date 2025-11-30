# AI Coding Agent Instructions

This document helps AI agents understand the Elevator Spare Parts Marketplace codebase to be immediately productive.

## 🏗️ Architecture Overview

**Layered Architecture:** Frontend → API Layer → Business Logic → Data Access

- **Backend:** NestJS 10+ on `http://localhost:4422` (or port from `.env`)
- **Frontend:** Next.js 14 on `http://localhost:3001` with App Router
- **Database:** MySQL/MariaDB with Prisma ORM
- **Auth:** JWT-based with role-based access control (ADMIN, TRADER, CUSTOMER)

**Data Flow:**

1. Frontend makes HTTP calls via `apiClient` (axios) in `lib/api/client.ts`
2. API adds JWT token from `localStorage.getItem("token")`
3. Backend validates with `JwtAuthGuard` + role checks via `RolesGuard`
4. Services use Prisma to access database
5. Frontend stores auth state in Zustand (`auth.store.ts`) with `persist` middleware

## 🔑 Critical Patterns

### 1. **Module-Based Backend Structure**

Each feature has a dedicated module (auth, products, orders, etc.) under `backend/src/`:

- `*.controller.ts` - HTTP endpoints + decorators
- `*.service.ts` - Business logic, always injected as private dependency
- `dto/` - Data validation with class-validator (DTOs used for both input validation and response shaping)
- `*.module.ts` - Wires everything together

**Example:** `ProductsService.create()` checks user role, validates SKU uniqueness, creates product with relations.

### 2. **Role-Based Authorization**

- Backend: Use `@Roles('ADMIN')` decorator on controllers + `RolesGuard` in module
- Frontend: Use `useAuthStore().isAdmin()`, `isTrader()`, `isCustomer()` before rendering
- **Key file:** `backend/src/common/decorators/roles.decorator.ts`
- Roles: `ADMIN` (platform admin), `TRADER` (vendor), `CUSTOMER` (buyer)

### 3. **API Client Pattern**

**File:** `frontend/lib/api/client.ts`

- Single axios instance with interceptors for auth token injection
- Auto-adds `Authorization: Bearer ${token}` to requests
- Handles 401 by clearing token and redirecting to `/login`
- Exported methods: `login()`, `register()`, `registerTrader()`, `getProducts()`, etc.

**Frontend usage:**

```typescript
const response = await apiClient.login({ email, password });
const { token, user } = response;
```

### 4. **State Management**

- **Auth:** `useAuthStore()` from Zustand with `persist` middleware (survives page reloads)
- **Cart:** `useCartStore()` for shopping cart state
- **Components:** Use hooks directly, no Redux needed

### 5. **Database & Prisma**

**Key models:**

- `User` → `TraderProfile` (1:1, only for traders)
- `Product` → `Category` (many:1), `TraderProfile` (many:1)
- `Order` → `OrderItem` (1:many) → `Product`
- `Review` (links User, Product, TraderProfile)

**Common pattern:**

```typescript
const product = await prisma.product.findUnique({
  where: { id: productId },
  include: { category: true, trader: true, images: true, reviews: true },
});
```

Generate types with: `npm run prisma:generate`
Seed test data with: `npm run prisma:seed`

## 🚀 Development Workflows

### Backend Development

```bash
cd backend
npm run start:dev           # Watch mode with hot reload
npm run prisma:studio      # Visual database browser
npm run prisma:migrate     # Create & apply migrations
npm run test               # Run tests
```

### Frontend Development

```bash
cd frontend
npm run dev                # Next.js dev server with HMR
```

### Common Commands

- **Add backend dependency:** `cd backend && npm install <package>`
- **Add frontend dependency:** `cd frontend && npm install <package>`
- **Database migration:** `cd backend && npm run prisma:migrate`

## 📋 Project-Specific Conventions

### 1. **DTOs Always Have Validation**

Example in `backend/src/products/dto/create-product.dto.ts`:

```typescript
export class CreateProductDto {
  @IsString() @IsNotEmpty() name: string;
  @IsNumber() @Min(0) price: number;
  @IsArray() images: string[];
}
```

- Frontend should validate before sending, backend validates again
- Never trust frontend validation

### 2. **HTTP Status Codes Matter**

- `200` - Success
- `201` - Created (POST that creates)
- `400` - Bad request (validation failed)
- `401` - Unauthorized (need auth)
- `403` - Forbidden (authenticated but insufficient permissions)
- `404` - Not found
- `409` - Conflict (duplicate email, SKU, etc.)

### 3. **Error Handling Pattern**

Backend throws exceptions that map to status codes:

```typescript
throw new ConflictException("User with this email already exists"); // 409
throw new ForbiddenException("Only traders can create products"); // 403
throw new NotFoundException("Product not found"); // 404
```

Frontend handles 401 specially (global redirect to login).

### 4. **API Base URL**

- Backend: `http://localhost:4422/api/v1`
- Frontend reads: `process.env.NEXT_PUBLIC_API_URL` (defaults to `http://localhost:4422/api/v1` in production)
- **Update in:** `frontend/lib/api/client.ts` line 4 and `.env.local`

### 5. **File Uploads**

- Use Cloudinary (configured in backend env: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`)
- Endpoint: `POST /api/v1/upload/image` (multipart/form-data)
- Returns `{ url: "cloudinary-url" }`
- Frontend: Use `<input type="file">` with FormData

### 6. **Component Structure**

- **Layout components:** `frontend/components/layout/` (Header, Footer, Sidebar)
- **Reusable UI:** `frontend/components/ui/` (shadcn/ui components)
- **Feature components:** Grouped by feature (product/, home/, etc.)
- **Providers:** Auth provider wraps app, loads user on mount

### 7. **Type Safety**

- Backend: TypeScript with strict mode, validate at runtime with DTOs
- Frontend: TypeScript types in `types/index.ts`
- Share type contracts via API responses

## 🔗 Cross-Component Communication

**Trader Product Creation Flow:**

1. Trader logs in → role stored in `useAuthStore()`
2. Navigate to `/dashboard/products/new`
3. Form validates locally
4. `POST /api/v1/products` via `apiClient`
5. Backend verifies `user.role === 'TRADER'` and creates with `traderId`
6. Frontend shows success toast + redirects to `/dashboard/products`

**Key Files:**

- `backend/src/auth/auth.service.ts` - Role assignment during registration
- `backend/src/products/products.service.ts` - Validates trader ownership
- `frontend/lib/store/auth.store.ts` - Stores role for UI decisions

## ⚙️ Build & Deploy

### Build

```bash
# Backend
cd backend && npm run build  # Creates dist/

# Frontend
cd frontend && npm run build  # Creates .next/
```

### Environment Setup

- Backend: Copy `backend/.env.example` → `backend/.env`
- Frontend: Create `frontend/.env.local`
- Must set `DATABASE_URL`, `JWT_SECRET`, `CLOUDINARY_*` vars

### Testing Setup

- **Backend tests:** Jest with `ts-jest`, run `npm run test` in backend
- **Frontend tests:** Not yet configured (TODO)
- **E2E tests:** `npm run test:e2e` in backend (requires separate setup)

## 🐛 Common Issues & Solutions

| Issue                        | Solution                                                             |
| ---------------------------- | -------------------------------------------------------------------- |
| 401 on protected route       | Token expired or not in `localStorage`; check `Authorization` header |
| Prisma type mismatch         | Run `npm run prisma:generate` after migrations                       |
| "User not found" on login    | Check `email` case-sensitivity in DB                                 |
| Trader products don't appear | Verify `traderId` matches `TraderProfile.id` in DB                   |
| File upload fails            | Check Cloudinary credentials in backend `.env`                       |
| Frontend 404 on API call     | Verify backend port (4422) and `API_URL` constant in `client.ts`     |

## 📚 Documentation Files

- `README.md` - Quick start & tech stack
- `ARCHITECTURE.md` - System design & folder structure
- `API.md` - Endpoint reference with example requests
- `AUTH_GUIDE.md` - Login/signup flows & role redirects
- `DATABASE_SETUP.md` - Database schema & setup steps
- `QUICK_START.md` - Next development priorities
- `IMPLEMENTATION_PLAN.md` - Code templates & phase breakdown

## 🎯 When Adding New Features

1. **Create backend module:** `backend/src/feature/` with controller, service, module
2. **Add Prisma model:** Update `schema.prisma`, run `prisma migrate dev`
3. **Add API routes:** Decorate controller methods with `@Get()`, `@Post()`, etc.
4. **Add frontend API calls:** Extend `apiClient` in `lib/api/client.ts`
5. **Create frontend pages/components:** Use Next.js App Router patterns
6. **Connect to auth:** Use `@Roles()` guard on backend, `useAuthStore()` on frontend
7. **Validate with DTOs:** Ensure backend validates all input
8. **Test auth flow:** Verify correct role can access, others get 403

## 🔐 Security Reminders

- Never commit `.env` files (use `.env.example` as template)
- Always validate input on backend (DTOs + class-validator)
- Use bcrypt for password hashing (already configured)
- Check user ownership of resources before updates/deletes
- JWT tokens stored in `localStorage` (secure in production with `httpOnly` cookies)
- CORS must be configured if frontend URL differs from backend URL
