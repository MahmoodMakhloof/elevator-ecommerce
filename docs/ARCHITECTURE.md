# Architecture

Short map of the current stack. For the business model read [MASTER_PLAN.md](MASTER_PLAN.md) and [MONEY.md](MONEY.md); this page only says what runs where. Versions are read from the `package.json` files; check them there before relying on this page.

## Apps

| Folder | What | Stack |
|---|---|---|
| `backend/` | REST API (one NestJS app, modules per domain: `orders`, `sub-orders`, `supplier-selection`, `pricing-engine`, `commissions`, `open-market`, `cabin`, `tenders`, `used-market`, `returns`, `wallet`, ...) | NestJS 10, TypeScript, Prisma 5 on MySQL, Redis (ioredis), Puppeteer for PDF invoices, Swagger |
| `frontend-client/` | Customer website (montralift.com, Arabic first) | Next.js 16 (App Router), React 19, Tailwind 4, Zustand, SWR, Axios |
| `frontend-trader/` | Trader and cabin-factory portal (one portal for both roles) | Next.js 16, React 19, Tailwind 4 |
| `frontend-admin/` | Admin dashboard | Next.js 16, React 19, Tailwind 4 |
| `mobile/` | Two Expo apps (`apps/customer`, `apps/business`) with shared code in `packages/core` | Expo 58, React Native 0.88 |

Montra ERP (maintenance SaaS) is a separate product and is not in this repository's architecture.

## Request flow

```
Next.js apps / Expo apps  ->  NestJS REST API (/api/v1, JWT, global guard)  ->  Prisma  ->  MySQL
                                   |-> Redis (throttling, locks, caches)
                                   |-> StorageService (uploads)
                                   |-> WhatsApp Cloud API, push notifications, SMTP
```

- Auth: JWT, global guard by default; `@Public()` and the optional guard mark anonymous endpoints. See [AUTH_GUIDE.md](AUTH_GUIDE.md).
- Settings: one registry (`backend/src/settings/settings-registry.ts`), edited in the admin app. See [SETTINGS.md](SETTINGS.md).
- Money: one commission source and one dues ledger. See [MONEY.md](MONEY.md). Supplier choice: [SUPPLIER_SELECTION.md](SUPPLIER_SELECTION.md).

## Storage

Uploads go through `StorageService` with two drivers: `local` (volumes on the server) and `s3` (Cloudflare R2 behind `media.montralift.com`, public and private buckets). There is no Cloudinary. Details and the migration steps are in [STORAGE.md](STORAGE.md).

## Deploy

Docker images built in GitHub Actions, pushed to GHCR, deployed to a VPS with docker compose (`.github/workflows/deploy.yml`, `docker-compose*.yml`); a merge to `master` deploys and applies Prisma migrations. See [DEPLOYMENT.md](DEPLOYMENT.md) (parts of it are historical) and [runbooks/](runbooks/).

## Data

Prisma schema: `backend/prisma/schema.prisma`, migrations in `backend/prisma/migrations/`. Old systems removed in the reorg are archived as `archive_*` tables ([ARCHIVE.md](ARCHIVE.md)).
