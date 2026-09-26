# 🔐 Test Credentials

> **WARNING: never use these in production.** The seeded `Admin@123` admin (and
> every other password below) is a public, well-known default for local
> development only. Production must never be seeded with it; if it ever was,
> change that account's password immediately (see `USER_ACTIONS.md`, security
> audit 2026-09-25).

## Admin Accounts

### Main Admin
- **Email:** `admin@montralift.com`
- **Password:** `Admin@123`
- **Role:** ADMIN
- **Access:** Full system access

### Legacy Admin
- **Email:** `admin@elevatorparts.com`
- **Password:** `admin123`
- **Role:** ADMIN
- **Access:** Full system access

## Trader Account

- **Email:** `trader@elevatorparts.com`
- **Password:** `trader123`
- **Role:** TRADER
- **Company:** Elevator Parts Co.
- **Access:** Trader dashboard, manage products, orders

## Customer Account

- **Email:** `customer@elevatorparts.com`
- **Password:** `customer123`
- **Role:** CUSTOMER
- **Access:** Browse products, place orders, view orders

---

## 📝 Notes

- All accounts are active and ready to use
- Passwords are case-sensitive
- Use these credentials for local development only
- **DO NOT** use these credentials in production

## 🌐 Login URLs

- **Admin Panel:** http://localhost:3003
- **Trader Dashboard:** http://localhost:3002
- **Client Marketplace:** http://localhost:3001/marketplace
- **Backend API:** http://localhost:4422/api-docs
