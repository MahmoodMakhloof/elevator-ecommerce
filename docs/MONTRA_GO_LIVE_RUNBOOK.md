# Montra go-live runbook (January 2027)

Wipes all pre-launch test data from production and opens the platform for real users.
Tool: `backend/prisma/reset-prelaunch.ts` (compiled to `dist/prisma/reset-prelaunch.js`).
Classification of every table is in that file (`KEEP_MODELS`, `SCOPED_MODELS`, `WIPE_MODELS`).

## Facts

- Prod: `ssh elevator@158.220.116.112`, dir `/var/www/elevator-ecommerce`. Containers `elevator-backend`, `elevator-mysql`, `elevator-redis`, `elevator-nginx`, `elevator-client`, `elevator-trader`, `elevator-admin`. Never rename the directory. Never `source .env`.
- Staging: `/var/www/elevator-ecommerce-test`, containers `elevator-test-backend`, `elevator-test-mysql`, ... (test.montralift.com).
- DB name: whatever `MYSQL_DATABASE` is in the container (the script prints it; do not read `.env` by hand). Prod today: `elevator-marketplace-db` in container `elevator-mysql`; staging: `elevator-marketplace-test` in `elevator-test-mysql`.
- Payments: bank transfer + receipt + admin confirmation only. No payment gateway, nothing to cancel at a provider.
- Kept: catalog, categories, brands, cabin standard catalog and studio options, BOM templates, settings and feature switches, geography and shipping tables, service categories, banners/CMS/blog/home content, fault-code library, integration clients, Search Console data, purge audit, ADMIN users (with 2FA), and the internal Montra supplier (user, profile, prices).
- Wiped: orders and all money records (invoices, dues, wallets, deposits, escrow), carts, reviews, quotes/tenders/bids, open and used market data, technician jobs, service requests/contracts, notifications, analytics, chatbot memory, audit logs, OTPs, waitlists, founding grants, every non-admin user and their profiles/addresses/wallets (customers, suppliers, factories, technicians, finance staff) and per-factory cabin prices.

## T-7 days

1. Freeze: merge nothing but launch fixes; no schema changes after T-3.
2. Staging rehearsal on `/var/www/elevator-ecommerce-test`:
   - restore a recent prod dump into staging MySQL (or use staging as is), deploy the same image tag as prod;
   - run the dry-run, then `--execute`, then the verification list below;
   - note the duration and any `STOP:` message; fix the classification, not the guard.
3. Decide which non-admin users must survive (the Montra internal supplier user). Write down their emails for `RESET_KEEP_EMAILS`.
4. Agree who re-creates factories and real suppliers afterwards (accounts are admin-created only).

## Launch day (in this order)

Run on the VPS.

1. **Back up the database** (this is the rollback):
   ```bash
   mkdir -p ~/backups
   docker exec elevator-mysql sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --no-tablespaces "$MYSQL_DATABASE"' | gzip > ~/backups/pre-launch-$(date +%Y%m%d-%H%M).sql.gz
   ls -lh ~/backups/ && gunzip -t ~/backups/pre-launch-*.sql.gz
   ```
   Check the size is plausible (not a few hundred bytes) and `gunzip -t` is silent. Copy it off the VPS too (`scp`).
2. **Back up uploads** (volumes `uploads_data`, `private_uploads_data`):
   ```bash
   docker run --rm -v elevator-ecommerce_private_uploads_data:/d -v ~/backups:/b alpine tar czf /b/private-uploads-$(date +%Y%m%d).tgz -C /d .
   ```
   (Check the exact volume names with `docker volume ls | grep uploads`.)
3. **Dry-run** (changes nothing):
   ```bash
   docker exec -e RESET_KEEP_EMAILS='montra-supplier@example.com' elevator-backend node dist/prisma/reset-prelaunch.js
   ```
   Read: database name and host, kept users/profiles, the "NOT kept (name looks like Montra)" lines, the per-model counts, and any `REFUSING` block. Stop on any `STOP:`.
4. **Execute** (needs both the flag and the database name printed in step 3):
   ```bash
   docker exec -e RESET_KEEP_EMAILS='montra-supplier@example.com' -e RESET_CONFIRM='<db name>' elevator-backend node dist/prisma/reset-prelaunch.js --execute
   ```
   It runs in one transaction and rolls back if any kept table would change.
5. **Verify counts** (the script prints final counts): `User` = admins + kept users only; `Order`, `Invoice`, `CustomerWallet`, `AnalyticsEvent`, `ChatMessage` absent (0); `Item`, `Category`, `Brand`, `SystemSetting`, `Region`, `BlogPost` unchanged from the dry-run "keep" column.
6. **Clear upload folders for wiped data** (the script does not touch files). Storage is local volumes unless the S3/R2 env is set; if R2 is set, empty the same prefixes in the buckets.
   - Private volume (`/app/private-uploads`): everything under `receipts/`, `verification/`, `tenders/`, `market-files/`, `whatsapp-media/`.
     ```bash
     docker exec elevator-backend sh -c 'for d in receipts verification tenders market-files whatsapp-media; do rm -rf /app/private-uploads/$d/*; done'
     ```
   - Public volume (`/app/uploads`): delete `uploads/voice/*` (voice notes on part requests). Do NOT empty `/app/uploads` itself: catalog photos and category images live there.
7. Flush Redis queues/sessions that point at deleted rows (check first with `docker exec elevator-redis redis-cli DBSIZE`), then restart: `docker compose restart backend` from `/var/www/elevator-ecommerce`.
8. **Founding traders**: admin dashboard, Founding partners (`/dashboard/founding-partners`): turn the programme on. Config defaults are in `backend/src/traders/founding-partners.ts` (10 supplier seats, 5 factory seats, 12 months). Grant seats as real suppliers/factories are created.
9. **Channels panel** (`/dashboard/channels`): confirm every channel (technicians, open market, used, tenders, contracts, provider subscription) shows OPEN and nothing was closed during testing. Check the managed-market switch is in the intended state.
10. **SMTP**: confirm `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` (and the from-address, if the mailer reads one) are set in the prod environment (password reset is dead without them). Trigger a real password reset to a mailbox you own.
11. **Bank details**: Settings, `platform_bank_details` shows the real company account (staging uses a fake one).
12. Re-create the real factories and suppliers (admin-created), have factories price the cabin catalog (their price rows were wiped, so cabin quotes are empty until then), then add the Montra internal supplier prices if they were not kept.
13. **Smoke test** on https://montralift.com with a fresh real-looking account:
    - home page, a category, a product page, search (Arabic typo);
    - add to cart, checkout with bank transfer, upload a receipt;
    - admin: log in with 2FA, see the order, confirm the receipt, invoice PDF opens;
    - password reset email arrives;
    - `GET /api/v1/health` is healthy.
    Then delete that test order's data only through the admin tools, or accept it as order #1.

## Rollback

If something is wrong after step 4:

```bash
gunzip -c ~/backups/pre-launch-<stamp>.sql.gz | docker exec -i elevator-mysql sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"'
```

Restore the private uploads tarball into the volume the same way it was taken, restart the backend, and re-run the smoke test. The dump is a full backup, so the restore replaces every table.

## Rehearsal on staging (2026-12-18, PASS)

- Backup `~/backups/montra-STAGING-20261218-1033-pre-reset-rehearsal.sql.gz` (310 KB).
- First dry run refused: the 10 `@@ignore` archive tables are not in `Prisma.dmmf`. Fixed (wiped with SQL, spec guards it).
- Dry run: 1,053 rows, 468 to delete, 585 to keep; no `REFUSING`; kept users = the 2 admins.
- Execute: one transaction, all checks passed. Survivors: catalog (43 items, 32 brands, 14 categories), cabin catalog, 30 blog posts, settings, regions, service categories, 2 admins.
- After: health 200, site and items 200, admin login + channels panel 200, old test customer refused (401), a new customer registered and logged in.
- Restore of the dump: back to 25 users / 14 orders / 113 listings, test customer logs in again. Rollback path verified.

## Prices after the wipe (read before launch day)

Item rows carry no price: every price comes from a supplier listing, and the wipe removes every non-kept supplier's listings. After the wipe the whole catalog shows price 0 / unavailable until traders upload prices (the supplier «نزّل كل الأصناف» Excel sheet is the fastest path). Prod today already has only 3 listings for 1,198 items, so this is the current state too. Launch with the founding traders' price sheets loaded, or keep a pricing supplier with `RESET_KEEP_EMAILS`.

## Notes

- Dry-run is the default. `--execute` alone is refused; `RESET_CONFIRM` alone does nothing.
- Admin accounts keep working (tokens are stateless; nobody is logged out). Their own wallets/notifications are wiped like everyone else's.
- Kept profiles (Montra) get their counters reset: balance, sales, rating, reliability, founding flags.
- `_prisma_migrations` is untouched.
