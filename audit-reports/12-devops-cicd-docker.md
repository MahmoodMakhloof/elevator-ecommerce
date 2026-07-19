# Module Audit Report: DevOps, CI/CD & Docker

## Executive Summary

The deployment pipeline has critical flaws: no `.dockerignore` files mean local `.env` secrets are baked into images; the GitHub Actions workflow deploys the `develop` branch by resetting the VPS to `origin/master` on the same production directory; production migrations fall back to `prisma db push` and failures are ignored; and backup files are world-readable. These issues create secret leakage, environment corruption, data loss, and downtime risks.

## Architecture Review

- **Containerization:** Dockerfiles for backend and three frontends.
- **Orchestration:** Docker Compose with Nginx reverse proxy.
- **CI/CD:** GitHub Actions workflow builds images and deploys to VPS.
- **Backups:** Shell script creates MySQL dumps.

## Business Logic Review

- Workflow builds images, pushes to registry, SSHs to VPS, pulls, and restarts.
- Migrations run inside backend container after deploy.
- Backup script writes gzip dump to `/var/backups/montra/`.

## Security Review

- **Critical:** No `.dockerignore` → secrets in image layers.
- **Critical:** CI/CD deploys `develop` using `origin/master` code on same production VPS.
- **High:** Production migrations fallback to `db push` and ignore failures.
- **Medium:** Backup files world-readable.
- **Medium:** Nginx config lacks security headers.

## Performance Review

- Docker Compose binds frontend/backend ports to `127.0.0.1` — good, only Nginx exposed.
- No health checks observed in CI/CD beyond container start.

## Database Review

- Migration fallback to `db push` can corrupt schema history.

## API Review

- N/A.

## Code Quality Review

- Shell scripts lack strict mode in places.
- Environment separation is unclear.

## Production Risks

1. Secrets leaked in published images.
2. Test deploy overwrites production server.
3. Failed migrations leave app running against wrong schema.
4. Backup files readable by any VPS user.
5. No rollback strategy evident.
6. No separate staging environment.

## Discovered Bugs

### Bug 1: No .dockerignore — Secrets Baked into Images
- **Severity:** Critical
- **Location:** `backend/Dockerfile:12`; `frontend-client/Dockerfile:15`; `frontend-trader/Dockerfile:15`; `frontend-admin/Dockerfile:15`
- **Why:** `COPY . .` with no `.dockerignore` includes `.env`, `.env.local` files.
- **Reproduce:** `docker build -t tmp ./backend && docker history tmp`.
- **Best solution:** Add `.dockerignore` to each service directory.
- **Code changes:**
  ```gitignore
  .env
  .env.*
  .git
  .gitignore
  node_modules
  dist
  .next
  uploads
  *.log
  coverage
  ```

### Bug 2: CI/CD Deploys develop Using origin/master on Same VPS
- **Severity:** Critical
- **Location:** `.github/workflows/deploy.yml:63-71,158-159`
- **Why:** Sets `TAG=test` for develop but resets repo to `origin/master`; single `VPS_DIR`.
- **Reproduce:** Push to `develop`; VPS ends up on `master` with `TAG=test`.
- **Best solution:** Reset to branch being deployed; use separate directories/environments.
- **Code changes:**
  ```bash
  git reset --hard origin/${GITHUB_REF##*/}
  ```

### Bug 3: Production Migrations Fall Back to db Push and Ignore Failures
- **Severity:** High
- **Location:** `.github/workflows/deploy.yml:195-197`; `scripts/deploy-prod-new.sh:84`
- **Why:** `npx prisma migrate deploy || npx prisma db push --skip-generate`; workflow continues on failure.
- **Best solution:** Run only `prisma migrate deploy` and fail deploy on error.

### Bug 4: Backup Files World-Readable
- **Severity:** Medium
- **Location:** `scripts/backup-db.sh:57`
- **Why:** Gzipped dump written without permission restriction.
- **Best solution:** `chmod 600 "$FILE"` after creation.

### Bug 5: Nginx Missing Security Headers
- **Severity:** High
- **Location:** `nginx/conf.d/elevator.conf`
- **Why:** No `X-Frame-Options`, `Content-Security-Policy`, etc.
- **Best solution:** Add headers to each server block.

### Bug 6: Hardcoded API Key in backend/.env.example
- **Severity:** High
- **Location:** `backend/.env.example:39`
- **Why:** Real-looking `DAHL_API_KEY` committed.
- **Best solution:** Rotate key and use placeholder `<your-dahl-api-key>`.

### Bug 7: No Separate Environments
- **Severity:** High
- **Location:** `.github/workflows/deploy.yml`
- **Why:** Test and production share VPS directory and environment.
- **Best solution:** Use GitHub Environments with separate VPS directories and secrets.

### Bug 8: No Rollback Strategy Evident
- **Severity:** Medium
- **Location:** `.github/workflows/deploy.yml`
- **Why:** No previous-image rollback or blue-green deployment.
- **Best solution:** Tag images with commit SHA; keep previous tag for rollback.

## Recommended Fixes

1. Add `.dockerignore` to every service.
2. Separate test and production environments.
3. Deploy the branch being pushed, not hardcoded `master`.
4. Run only `prisma migrate deploy` and fail on error.
5. Restrict backup file permissions.
6. Add nginx security headers.
7. Rotate leaked DAHL key.
8. Implement rollback strategy.

## Priority

- P0: `.dockerignore`, CI/CD branch/directory separation, migration safety.
- P1: Nginx headers, backup permissions, leaked key rotation.
- P2: Rollback strategy, environment separation via GitHub Environments.

## Estimated Fix Time

- Docker/CI/CD fixes: 3–4 days.
- Nginx headers: 1 day.
- Backup + key rotation: 1 day.

## Confidence Level

High. Findings verified by direct reads of Dockerfiles, workflow, scripts, and nginx config.
