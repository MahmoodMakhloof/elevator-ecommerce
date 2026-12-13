# Database Seeding Documentation

## 📋 Overview

This document explains how to seed the database with initial data for development, testing, and production environments.

## 🎯 What Gets Seeded

The seed script (`backend/prisma/seed.ts`) creates:

1. **Users** (4 users):
   - 1 Admin user
   - 2 Trader users (with trader profiles)
   - 1 Customer user

2. **Categories** (12 categories):
   - 6 Main categories (Motors, Doors, Control Panels, Cables, Rails, Accessories)
   - 6 Subcategories (Geared Motors, Gearless Motors, Automatic Doors, Semi-Automatic Doors, PLC Panels, Microprocessor Panels)

3. **Items** (10 products):
   - Various elevator components with specifications
   - Linked to appropriate categories

4. **Supplier Listings** (12 listings):
   - Items listed by traders with prices and stock
   - Distributed between 2 traders

5. **System Settings** (13 settings):
   - Pricing settings (commission rate, tax rate)
   - Payment/Deposit settings (thresholds, percentages, expiry)
   - Order settings (timeout, assignment mode)
   - General settings (support email)

6. **CMS Company Settings** (10 settings):
   - Site information (title, description)
   - Company details (name, email, phone, address)
   - Social media links

7. **BOM Patterns** (1 pattern):
   - Standard elevator BOM pattern
   - 5 BOM pattern items (doors, machine, controller, cables, rails)
   - **Item Selection Rules** for doors, machines, and controllers:
     - **Doors**: Automatically selects based on `doorType` (AUTOMATIC vs SEMI_AUTOMATIC)
     - **Machines**: Automatically selects based on `machineType` (GEARED vs GEARLESS)
     - **Controllers**: Automatically selects based on `controlType` (PLC vs MICROPROCESSOR)

8. **CMS Services** (4 services):
   - Elevator Installation
   - Maintenance & Repair
   - Modernization
   - Spare Parts Supply

9. **CMS Lift Types** (4 types):
   - Passenger Elevators
   - Freight Elevators
   - Home Elevators
   - Hospital Elevators

10. **CMS Blog Posts** (3 posts):
    - Understanding Elevator Safety Standards
    - Modern Elevator Technology Trends
    - Choosing the Right Elevator for Your Building

11. **CMS Portfolio Projects** (3 projects):
    - Luxury Residential Complex - New Cairo
    - Commercial Tower - Downtown Cairo
    - Hospital Elevator Installation - Alexandria

12. **CMS Clients** (5 clients):
    - Emaar Misr, SODIC, Palm Hills, Talaat Moustafa Group, Orascom Development

13. **CMS Hero Section** (1 section):
    - Main landing page hero with slogan, description, CTA

14. **CMS Marketplace Settings** (1 setting):
    - Featured products, best seller category, new arrivals count

15. **CMS FAQs** (6 FAQs):
    - Questions and answers organized by categories (General, Installation, Maintenance, Safety, Modernization, Parts)

## 🚀 How to Run Seeds

### Method 1: Using npm script (Recommended)

```bash
cd backend
npm run prisma:seed
```

### Method 2: Using Prisma CLI directly

```bash
cd backend
npx prisma db seed
```

### Method 3: Using ts-node directly

```bash
cd backend
npx ts-node prisma/seed.ts
```

**Note:** The npm scripts already use `npx ts-node`, so you can simply run `npm run prisma:seed`.

## 🧹 Cleaning Database (Delete All Data)

To delete all data from the database:

### Method 1: Using npm script (Recommended)

```bash
cd backend
npm run prisma:seed:clean
```

### Method 2: Using ts-node directly

```bash
cd backend
npx ts-node prisma/seed-clean.ts
```

**⚠️ WARNING:** This will delete **ALL** data from the database!

**Use cases:**
- Resetting development environment
- Cleaning test data
- Starting fresh before seeding

**After cleaning, you can run:**
```bash
npm run prisma:seed
```

## 🔄 Idempotency

The seed script uses **upsert** operations, which means:

- ✅ **Safe to run multiple times** - Won't create duplicates
- ✅ **Updates existing data** - If data exists, it will be updated
- ✅ **Creates missing data** - Only creates what doesn't exist

This makes it safe to run in any environment (dev, test, production).

## 🔑 Default Credentials

After seeding, you can use these credentials to login:

### Admin
- **Email:** `admin@montralift.com`
- **Password:** the value of `ADMIN_SEED_PASSWORD` (required when `NODE_ENV=production`; a dev-only fallback exists in the seed code for local databases and is refused in production)

### Trader 1
- **Email:** `trader1@elevatorparts.com`
- **Password:** the dev-only seed password (see `backend/prisma/seed.ts`; never created in production)
- **Company:** Ahmed Elevator Supplies Co.

### Trader 2
- **Email:** `trader2@elevatorparts.com`
- **Password:** the dev-only seed password (see `backend/prisma/seed.ts`; never created in production)
- **Company:** Mohamed Elevator Solutions

### Customer
- **Email:** `customer@elevatorparts.com`
- **Password:** the dev-only seed password (see `backend/prisma/seed.ts`; never created in production)

## 📝 Prerequisites

Before running seeds, ensure:

1. **Database is set up:**
   ```bash
   cd backend
   npm run prisma:migrate:deploy
   ```

2. **Prisma Client is generated:**
   ```bash
   cd backend
   npm run prisma:generate
   ```

3. **Environment variables are configured:**
   - `DATABASE_URL` must be set in `backend/.env`

## 🔧 Configuration

The seed script reads from:
- `backend/.env` - Database connection string

## 🐳 Docker Environment

If running in Docker:

```bash
# From project root
docker-compose -f docker-compose.dev.yml exec backend npm run prisma:seed
```

## 📊 What Happens on Each Run

1. **Users**: Updated if exist, created if not
2. **Categories**: Updated if exist, created if not
3. **Items**: Created if not exist (no update)
4. **Supplier Listings**: Updated if exist, created if not
5. **System Settings**: Updated if exist, created if not
6. **CMS Settings**: Updated if exist, created if not
7. **BOM Patterns**: Created if not exist (no update)

## ⚠️ Important Notes

- **Passwords are hashed** using bcrypt
- **All data uses upsert** to prevent duplicates
- **Items are created** (not upserted) to allow multiple items with same name in different categories
- **BOM patterns** are created once and not updated on subsequent runs

## 🧹 Resetting Database

To completely reset and reseed:

```bash
cd backend
npm run prisma:migrate:reset
npm run prisma:seed
```

**Warning:** This will **delete all data** and recreate the database schema!

## 📦 Seed Files Location

- **Main seed file:** `backend/prisma/seed.ts`
- **Clean seed file:** `backend/prisma/seed-clean.ts`
- **Package.json scripts:**
  - `"prisma:seed": "npx ts-node prisma/seed.ts"` - Populate database
  - `"prisma:seed:clean": "npx ts-node prisma/seed-clean.ts"` - Delete all data

## 🔍 Troubleshooting

### Error: "Cannot find module '@prisma/client'"
```bash
cd backend
npm install
npm run prisma:generate
```

### Error: "Database connection failed"
- Check `DATABASE_URL` in `backend/.env`
- Ensure database server is running
- Verify network connectivity

### Error: "Table doesn't exist"
```bash
cd backend
npm run prisma:migrate:deploy
```

### Items not created
- Check if categories exist first
- Verify category IDs are correct
- Check console output for errors

## 📈 Adding New Seed Data

To add new seed data:

1. Edit `backend/prisma/seed.ts`
2. Add your data following the existing patterns
3. Use `upsert` for idempotency
4. Run `npm run prisma:seed` to test

## 🎯 Best Practices

1. **Always use upsert** for data that should be updated
2. **Use descriptive names** for test data
3. **Include both English and Arabic** for bilingual fields
4. **Set realistic values** for prices, stock, etc.
5. **Document credentials** in this file
6. **Keep seed data minimal** - only essential test data

## 📚 Related Documentation

- [Prisma Seeding Guide](https://www.prisma.io/docs/guides/database/seed-database)
- [Database Schema](./schema.prisma)
- [Migration Guide](../docs/DATABASE_SETUP.md)

