# MONTRA — Technical Audit (Phase 0)

Date: 2026-12-13 · Branch: `audit/phase-0-discovery`

## Architecture (as found)

| Layer | Stack | Size |
|---|---|---|
| Backend | NestJS + Prisma, MySQL | ~1,232 TS files, 170 Prisma models, 78 top-level `src/` modules |
| Public site | `frontend-client` — Next.js **16.5.1**, React 19, Tailwind 4, SWR, Zustand, ISR (`revalidate = 300`) | ~844 TS/TSX files |
| Trader portal | `frontend-trader` — Next.js | ~275 files |
| Admin | `frontend-admin` — Next.js, basic-auth gate in production | ~324 files |
| Mobile | `mobile/` (Expo, two apps: customer + business) | — |
| Edge | nginx (`nginx/conf.d/elevator.conf`): HSTS, XFO, nosniff, Referrer-Policy, CSP, Permissions-Policy; Cloudflare in front |
| CI/CD | `.github/workflows`: ci, deploy, rollback, ui-snapshots, storage-migrate, mobile |
| Tests | 124 spec/test files (backend Jest, client Vitest, Playwright `e2e/`) |

A full 12-module audit already exists (`audit-reports/`, remediation in `audit-reports/REMEDIATION_STATUS.md`, verification 2026-10-10). This audit does not repeat it; it adds what was found now.

## Issues

### T-0 · This session could not build, test or run the apps — **NOT VERIFIED (environment limit)**

- No `node_modules` and package installs are blocked by the session's network settings, so `npm ci`, `next build`, `tsc`, ESLint, Jest/Vitest/Playwright and Lighthouse were **not run**.
- Consequence: every code change in this branch is reviewed by reading only. CI on the PR is the first real check.
- To unblock: enable package installs (network) for the session, or run the commands in the PR checklist locally/CI.

### T-1 · Public repository contains default credentials and incident notes — **P0, REQUIRES HUMAN APPROVAL**

- **Evidence:** repo `MahmoodMakhloof/elevator-ecommerce` is **public**; it contains `TEST_CREDENTIALS.md` (seeded `admin@montralift.com` / default passwords for admin, trader, customer), `SECURITY_INCIDENT_20260720.md`, `SECURITY_ROTATION.md`, `USER_ACTIONS.md`, seed scripts, deploy scripts and nginx config.
- **Impact:** anyone can read the default admin email and password pattern, the incident history and the infrastructure layout. If production was ever seeded with defaults and not rotated, admin takeover is one login away.
- **Solution (owner decisions):** (1) confirm production admin/trader passwords are not the seeded ones; (2) make the repo private, or move credentials/incident/ops docs out of it; (3) note that git history keeps them — rotate anything that was ever real.
- **Verification:** login with each seeded credential against production fails; repo visibility confirmed.

### T-2 · Catalogue product grid is not in the server HTML — **P1 (fixed in this branch)**

- **Description:** `CatalogBrowser` wraps `ItemsContent` in `<Suspense>`; `ItemsContent` calls `useSearchParams()`. On a static/ISR page Next renders only the Suspense **fallback** on the server, which was skeletons. The server-fetched `initialItems` therefore never reached the HTML — only the ItemList JSON-LD did. The comment in `app/items/page.tsx` claims "the first page of products in the HTML", which was not true.
- **Evidence:** live `https://montralift.com/items` contains **zero** links to `/items/<slug>`. `/categories/doors` has 24 product links, but only from its separate server price table, not from the grid.
- **Impact:** the main catalogue page gives crawlers no internal links to products; product discovery relies on the sitemap alone.
- **Fix:** `components/catalog/CatalogBrowser.tsx` — the fallback now renders `<ProductGrid items={initialItems}>` when a server page was provided (same component the homepage already server-renders), skeletons otherwise. Interactive grid replaces it on hydration.
- **Verification:** after deploy, `curl -s https://montralift.com/items | grep -c 'href="/items/'` ≥ 24; no hydration warnings in the console; CLS unchanged in Lighthouse.

### T-3 · CSP allows `'unsafe-inline'` (and `'unsafe-eval'` on one server block) — **P2**

- **Evidence:** `nginx/conf.d/elevator.conf` lines 82 and 204.
- **Impact:** weakens XSS defence-in-depth. Inline scripts are used deliberately (theme/session init, JSON-LD).
- **Solution:** nonce-based CSP via Next middleware for the client app; find what needs `unsafe-eval` on the second block (likely the 3D studio / model-viewer) and scope it to that path.
- **Verification:** CSP report-only run shows no violations, then enforce.

### T-4 · Next.js agent docs not readable here — **P3 process note**

- `frontend-client/AGENTS.md` requires reading `node_modules/next/dist/docs/` before writing code (Next 16.5 has breaking changes). Not possible without `node_modules`. The T-2 change uses only React `Suspense` semantics, not new Next APIs, but this must be rechecked once dependencies are installed.

### Checked, no issue found

- Blog HTML is sanitized server-side on write (`backend/src/blogs/blog-content.util.ts`, `sanitize-html`, with tests).
- JSON-LD output is escaped against `</script>` breakout (`lib/seo/json-ld.ts` `serializeJsonLd`).
- No `.env` files committed (only `.env.example`, `.env.production.example`).
- Icon-only header links carry `aria-label` (`components/layout/Header.tsx`).
- Security-header baseline present at nginx.
