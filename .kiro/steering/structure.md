# Project Structure & Organization

## Repository Layout

```
elevator-marketplace/
├── backend/              # NestJS API server
├── frontend-admin/       # Admin dashboard (Next.js)
├── frontend-client/      # Customer marketplace (Next.js)
├── frontend-trader/      # Trader/vendor dashboard (Next.js)
├── frontend-landing/     # Marketing landing page (Next.js)
├── docs/                 # Documentation
├── scripts/              # Deployment & utility scripts
├── nginx/                # Nginx configuration
├── shared/               # Shared types/utilities (not actively used)
├── .kiro/                # Kiro AI assistant configuration
│   ├── specs/           # Feature specifications
│   └── steering/        # AI guidance rules
└── docker-compose*.yml   # Docker configurations
```

## Backend Structure (`backend/`)

```
backend/
├── src/
│   ├── main.ts                    # Application entry point
│   ├── app.module.ts              # Root module
│   │
│   ├── auth/                      # Authentication & authorization
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── auth.module.ts
│   │   ├── dto/                   # Login, register DTOs
│   │   ├── guards/                # JWT, roles guards
│   │   └── strategies/            # Passport strategies
│   │
│   ├── users/                     # User management
│   ├── traders/                   # Trader/vendor profiles
│   ├── admin/                     # Admin operations
│   │   ├── admin.controller.ts
│   │   ├── admin.service.ts
│   │   ├── admin-projects.controller.ts
│   │   └── admin-projects.service.ts
│   │
│   ├── items/                     # Product catalog (master items)
│   ├── client-items/              # Customer-specific item requests
│   ├── supplier-listings/         # Trader inventory listings
│   │
│   ├── categories/                # Product categories
│   ├── sections/                  # Category sections/subcategories
│   │
│   ├── orders/                    # Standard catalog orders
│   ├── sub-orders/                # Order splits by trader
│   ├── supplier-orders/           # Trader order management
│   │
│   ├── projects/                  # RFQ/BOM project system
│   │   ├── projects.controller.ts
│   │   ├── projects.service.ts
│   │   ├── project-orders.controller.ts
│   │   ├── project-orders.service.ts
│   │   └── dto/
│   │
│   ├── delivery-notes/            # Delivery confirmation system
│   ├── commissions/               # Commission tracking & invoicing
│   │
│   ├── payments/                  # Payment processing
│   ├── returns/                   # Return/exchange system
│   │
│   ├── reviews/                   # Product/trader reviews
│   ├── favorites/                 # Customer wishlist
│   ├── notifications/             # User notifications
│   ├── activity-logs/             # Audit trail
│   │
│   ├── upload/                    # File upload (Cloudinary)
│   ├── excel/                     # Excel import/export
│   ├── shipping/                  # Shipping calculations
│   ├── stock/                     # Inventory management
│   │
│   ├── cms/                       # Content management (banners, etc)
│   ├── support/                   # Support tickets
│   ├── banners/                   # Marketing banners
│   │
│   ├── pricing-engine/            # Dynamic pricing logic
│   ├── services/                  # External services (Paymob, etc)
│   │
│   ├── prisma/                    # Prisma service wrapper
│   │   └── prisma.service.ts
│   │
│   ├── common/                    # Shared utilities
│   │   ├── decorators/            # Custom decorators
│   │   ├── guards/                # Shared guards
│   │   ├── filters/               # Exception filters
│   │   ├── interceptors/          # Response interceptors
│   │   └── pipes/                 # Validation pipes
│   │
│   ├── health/                    # Health check endpoints
│   └── internal/                  # Internal admin tools
│
├── prisma/
│   ├── schema.prisma              # Database schema
│   ├── migrations/                # Migration history
│   ├── seed.ts                    # Database seeding
│   └── seed-clean.ts              # Clean seed (no test data)
│
├── test/                          # E2E tests
├── uploads/                       # Local file uploads
├── dist/                          # Build output
├── .env                           # Environment variables
├── package.json
├── tsconfig.json
└── nest-cli.json
```

## Frontend Structure (All 4 apps follow similar pattern)

```
frontend-{client|admin|trader|landing}/
├── app/                           # Next.js App Router
│   ├── layout.tsx                 # Root layout
│   ├── page.tsx                   # Homepage
│   ├── globals.css                # Global styles
│   │
│   ├── (auth)/                    # Auth route group (no layout)
│   │   ├── login/
│   │   └── register/
│   │
│   └── dashboard/                 # Main app routes
│       ├── layout.tsx             # Dashboard layout
│       ├── page.tsx               # Dashboard home
│       ├── orders/
│       ├── projects/
│       │   ├── page.tsx           # Projects list
│       │   └── [id]/              # Project detail
│       │       └── page.tsx
│       ├── items/
│       ├── profile/
│       └── ...
│
├── components/                    # React components
│   ├── ui/                        # shadcn/ui components
│   │   ├── button.tsx
│   │   ├── dialog.tsx
│   │   ├── input.tsx
│   │   └── ...
│   ├── layout/                    # Layout components
│   │   ├── Header.tsx
│   │   ├── Sidebar.tsx
│   │   └── Footer.tsx
│   ├── providers/                 # Context providers
│   └── [feature]/                 # Feature-specific components
│
├── lib/                           # Utilities & configuration
│   ├── api/                       # API client
│   │   └── client.ts              # Axios instance with interceptors
│   ├── store/                     # Zustand stores
│   │   ├── auth.ts
│   │   ├── cart.ts
│   │   └── ...
│   ├── types/                     # TypeScript types
│   │   └── index.ts
│   └── utils.ts                   # Helper functions
│
├── hooks/                         # Custom React hooks
│   └── use-toast.ts
│
├── public/                        # Static assets
├── .env.local                     # Environment variables
├── next.config.ts                 # Next.js configuration
├── tailwind.config.ts             # Tailwind configuration
├── tsconfig.json
└── package.json
```

## Key Architectural Patterns

### Backend Module Pattern
Each feature is a self-contained NestJS module:
- **Controller**: HTTP endpoints, request/response handling
- **Service**: Business logic, database operations
- **DTOs**: Data validation and transformation
- **Module**: Dependency injection configuration

### Frontend Page Pattern
- **Server Components**: Default for data fetching
- **Client Components**: Interactive UI with 'use client'
- **API Routes**: Minimal use, prefer direct backend calls
- **Layouts**: Shared UI structure across routes

### Database Access
- **Prisma ORM**: All database access through Prisma
- **PrismaService**: Injected into services via DI
- **Migrations**: Version-controlled schema changes
- **Relations**: Explicit foreign keys and relations

### State Management
- **Zustand**: Client-side state (auth, cart, UI)
- **Server State**: Fetched in Server Components or via SWR
- **Local Storage**: Persist auth tokens

## Important Conventions

### Naming
- **Files**: kebab-case (e.g., `project-orders.service.ts`)
- **Classes**: PascalCase (e.g., `ProjectOrdersService`)
- **Variables**: camelCase (e.g., `projectOrder`)
- **Constants**: UPPER_SNAKE_CASE (e.g., `API_URL`)
- **Database**: snake_case for columns, PascalCase for models

### Module Organization
- Group by feature, not by type
- Each module is independent and reusable
- Shared code goes in `common/` or separate shared module

### API Endpoints
- RESTful conventions: GET, POST, PUT, DELETE
- Versioned: `/api/v1/...`
- Nested resources: `/api/v1/projects/:id/offers`
- Query params for filtering: `?status=PENDING&page=1`

### Error Handling
- Backend: NestJS exceptions with proper HTTP codes
- Frontend: Try-catch with toast notifications
- Validation: DTOs on backend, Zod on frontend

## Critical Files

### Configuration
- `backend/.env` - Backend environment variables
- `frontend-*/.env.local` - Frontend environment variables
- `docker-compose.yml` - Production deployment
- `docker-compose.dev.yml` - Development environment

### Database
- `backend/prisma/schema.prisma` - Single source of truth for DB schema
- `backend/prisma/migrations/` - Migration history (never edit directly)

### Documentation
- `README.md` - Project overview
- `docs/` - Detailed documentation
- `.kiro/specs/` - Feature specifications
- `*_SUMMARY.md` - Implementation summaries (root level)

## Module Dependencies

### Backend Key Dependencies
- `@nestjs/*` - Framework modules
- `@prisma/client` - Database client
- `bcrypt` - Password hashing
- `passport-jwt` - JWT authentication
- `class-validator` - DTO validation
- `cloudinary` - File uploads

### Frontend Key Dependencies
- `next` - React framework
- `react-hook-form` - Form handling
- `zod` - Schema validation
- `zustand` - State management
- `axios` - HTTP client
- `@radix-ui/*` - UI primitives (via shadcn/ui)
- `lucide-react` - Icons

## Working with the Codebase

### Adding a New Feature
1. Backend: Create module in `backend/src/[feature]/`
2. Define Prisma models in `schema.prisma`
3. Create migration: `npm run prisma:migrate`
4. Implement controller, service, DTOs
5. Frontend: Create pages in `app/[feature]/`
6. Create API client methods in `lib/api/client.ts`
7. Add Zustand store if needed in `lib/store/`

### Modifying Database Schema
1. Edit `backend/prisma/schema.prisma`
2. Run `npm run prisma:migrate` (creates migration)
3. Run `npm run prisma:generate` (updates client)
4. Update affected services and DTOs

### Adding UI Components
1. Use shadcn/ui CLI: `npx shadcn-ui@latest add [component]`
2. Components added to `components/ui/`
3. Customize as needed
4. Import and use in pages/components
