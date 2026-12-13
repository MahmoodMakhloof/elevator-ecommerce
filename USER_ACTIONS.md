# USER ACTIONS — things only you can execute

Everything fixable in code from the production-readiness audit is done (see
`audit-reports/REMEDIATION_STATUS.md`). The items below need **your** accounts,
credentials, or dashboards. Work top-to-bottom; each item says why it matters,
exactly what to run, and how to verify. Check items off as you go.

---

## 🔐 Security audit 2026-09-25: manual steps

The code/config side of the 2026-09-25 audit is on branch
`security/audit-fixes-merge` (nginx rate limits + headers, pinned CI actions,
segmented compose networks, encrypted backups). These items need your
accounts or a shell on the VPS. **Do the "before deploying" ones first** — the
deploy will otherwise break WhatsApp or leave Redis open.

### Before the next production deploy
- [ ] **Set `REDIS_PASSWORD`** in the VPS `.env` (`/var/www/elevator-ecommerce/.env`,
      and the `-test` one): a URL-safe value, e.g. `openssl rand -hex 32` — it is
      embedded in the backend's `redis://` URL. Empty still deploys, but Redis
      then accepts anything on its network.
      Then check the rendered URL (older Docker Compose versions don't support
      the nested `${REDIS_PASSWORD:+…}` syntax):
      `TAG=x docker compose config | grep REDIS_URL` must show
      `redis://:<password>@redis:6379/0`. If it doesn't, set `REDIS_URL`
      explicitly in the `.env` instead.
- [ ] **Set a non-empty `WAHA_API_KEY`** in the same `.env` (same value the
      backend uses). The WAHA container now **refuses to start** without it.
- [ ] **One-time docker network migration.** mysql/redis moved off
      `elevator-network` onto a new `internal: true` network `elevator-data`
      (no internet, unreachable from nginx and the frontends); WAHA moved to its
      own `elevator-whatsapp` network shared only with the backend.
      `elevator-network` itself is unchanged. The deploy's `docker compose up -d`
      creates the new networks and recreates the affected containers; if it
      complains about a network or a container stays attached to the old one, run
      it by hand in a quiet window:
      `cd /var/www/elevator-ecommerce && docker compose down && docker compose up -d`
      (`down` keeps volumes — **never** add `-v`). Staging is the same with
      `elevator-test-data` (`-f docker-compose.staging.yml` in `/var/www/elevator-ecommerce-test`).
      Verify: `docker network inspect elevator-ecommerce_elevator-data` lists
      only mysql, redis and backend.
- [ ] After that deploy, check nginx sees **real client IPs** (the new per-IP
      rate limits depend on it): `docker logs --tail 20 elevator-nginx` should
      show public addresses, not `172.x` docker gateways. Private/docker
      addresses are exempt from the limits by design, so if every client shows
      up as `172.x` the limits are silently off. Also check the opposite case:
      if the Next.js apps' server-side fetches to `https://api.montralift.com`
      show up as the VPS's own **public** IP, they all share one bucket and will
      start getting 429s under load — then add that IP to the `geo $rl_exempt`
      block in `nginx/conf.d/00-security.conf`.

### Leaked credentials (treat as public until rotated)
- [ ] **Close the Paymob account or revoke its keys.** The API key and HMAC secret
      leaked in git history (commit `63d381a5`, `.env.backup`). Montra no longer has a payment gateway: Paymob was removed from the code. If the Paymob merchant account still exists, close it or revoke its API key and HMAC secret there, because the leaked ones stay valid for that account. The repo was made public on 2026-12-11, so treat them as seen.
      Nothing to update in the VPS `.env`.
- [ ] **Rotate the WordPress/Hostinger credentials** committed in `a02fe573`
      (hosting panel + WordPress admin + any DB user they share a password with).
- [ ] **Confirm production `JWT_SECRET` and the MySQL passwords differ from any
      value ever committed** (compare against `git log -p --all -- '*.env*'`
      locally — do not paste the live values anywhere).
- [ ] **Confirm the seeded demo admin password (`Admin@123`) was never used in
      production**: try it against `admin@…` on https://admin.montralift.com —
      it must fail. If any prod account ever had it, reset that account.

### Host / infrastructure
- [ ] **UFW does not filter container traffic.** Docker publishes ports and
      routes container egress through its own iptables chains, bypassing UFW.
      Add rules to the `DOCKER-USER` chain (e.g. via `/etc/ufw/after.rules`) so
      containers can't open arbitrary outbound connections — the July incident's
      reverse shell was exactly that. Minimum: allow `ESTABLISHED,RELATED`, allow
      DNS/HTTPS egress the apps need (GHCR, OpenAI, SMTP, WhatsApp for WAHA,
      Let's Encrypt), log+drop the rest; and drop inbound to published ports
      other than 80/443.
- [ ] **Off-box encrypted backups.** `scripts/backup-db.sh` now encrypts when
      `BACKUP_AGE_RECIPIENT` (preferred: `age-keygen` on your laptop, put only
      the public `age1…` key on the VPS) or `BACKUP_ENCRYPTION_PASSPHRASE` is
      set, and prints a loud WARNING otherwise. Put the variable plus
      `RCLONE_REMOTE` in a root-only env file sourced by the cron line, run
      `rclone config` once, and do one test restore. Keep the private key /
      passphrase **off** the VPS (password manager).

### GitHub
- [ ] **Branch protection on `master`**: require PRs + the CI checks, block
      force-pushes and deletions. (A push to `master` deploys straight to prod.)
- [ ] **Environment protection for `production`**: required reviewer (you) and
      "Deployment branches: `master` only" — see §3. Note: today prod and
      staging use the **same** `VPS_HOST` / `VPS_USER` / `VPS_SSH_KEY` (one VPS,
      repo-level secrets), so a workflow run on `test`/`develop` holds an SSH key
      that can also reach the production directory. Environment-scoped secrets
      alone don't fix that; a separate, less-privileged deploy user/key for
      staging does.
- [ ] Workflow actions are now pinned to commit SHAs (`# vX.Y.Z` comments). Let
      Dependabot (`github-actions` ecosystem) propose bumps rather than editing
      tags by hand.

### Staging
- [ ] **Put staging behind basic auth.** `test.*` is publicly reachable and
      runs production-like code against its own data. On the VPS:
      `htpasswd -c /var/www/elevator-ecommerce/nginx/staging.htpasswd <user>`
      (the file must not be committed), mount it into the nginx container, and
      add `auth_basic "Staging"; auth_basic_user_file …;` to the staging server
      blocks in `nginx/conf.d/staging.conf` (not on `test-api`, which the
      browser calls with cookies — gate the three frontends).

---

## 0. 🚨 2026-07-20 security incident — outstanding items

The production VPS was compromised (cryptominer + reverse shell, ~5 weeks) via
**CVE-2025-55182 "React2Shell"**. Patched and contained — full write-up, IOCs,
and remediation in **`docs/security/SECURITY_INCIDENT_20260720.md`**.

Already done for you: malware removed, Next.js/React patched, C2 IPs firewalled,
SSH set to key-only, MySQL + JWT secrets rotated, reinfection tripwire and daily
DB backups installed, `ADMIN_BASIC_AUTH_*` set (username and password live only
in the VPS `.env`; never write them in the repo).

Still needs you:
- [ ] `docker rm -f elevator-landing` — unused orphan container, still infected.
- [ ] Set a real `OPENAI_API_KEY` in the VPS `.env` — currently a placeholder, so
      the chatbot is non-functional. (The backend hard-fails without it, which is
      why the placeholder exists.)
- [ ] Close the Paymob account or revoke its keys — see §1 below (no gateway in use any more).
- [ ] Off-site backup copy — backups are local-only (`~/backups`), so losing the
      VPS still loses the commission ledger. Needs `rclone config` (interactive).
- [ ] Confirm containers stay clean: `cat ~/logs/infection-check.log`.

Note: the production DB had **no Prisma migration history** (built with
`db push`). It was baselined on 2026-07-20 — all 72 migrations marked applied —
so `prisma migrate deploy` works from here on. The 7 landing-CMS tables it
dropped are preserved at `~/backups/landing-cms-tables-20260720.sql.gz`.

---

## 1. 🔴 Rotate leaked secrets + purge git history (CRITICAL — do first)

**Why:** `.env.backup` was committed with the real JWT secret, Paymob API key +
HMAC secret, and MySQL passwords. The file was removed from tracking, but the
secrets are still recoverable from git history and must be treated as public.

**Do:** follow `docs/security/SECURITY_ROTATION.md` in this repo — it has the exact commands:
- [ ] §1 Rotate `JWT_SECRET` on the VPS (logs every user out once).
- [ ] §2 Close the Paymob account or revoke its API key + HMAC secret in the Paymob dashboard. No `.env` change: Montra no longer uses Paymob.
- [ ] §3 Rotate MySQL passwords on the VPS.
- [ ] §4 Purge `.env.backup` from git history (`git filter-repo` / BFG) and force-push. Backup bundle exists at `~/elevator-ecommerce-backup-20260612.bundle`.

**Verify:** `git log --all --oneline -- .env.backup` returns nothing; old JWT
tokens are rejected; the old Paymob key no longer works in the Paymob dashboard.

---

## 2. 🔴 Set the admin-panel gate credentials (before next prod deploy)

**Why:** the admin frontend's basic-auth middleware now **fails closed**: in
production it returns 503 until these are set. Without them the admin panel
will be down after the next deploy.

**Do:** on the VPS, in both compose directories
(`/var/www/elevator-ecommerce` and `/var/www/elevator-ecommerce-test`), add to `.env`:

```bash
ADMIN_BASIC_AUTH_USER=<pick-a-username>
ADMIN_BASIC_AUTH_PASS=<long-random-password>   # e.g. openssl rand -base64 24
```

- [ ] Added to prod `.env`
- [ ] Added to test `.env`

**Verify:** after deploy, `https://admin.montralift.com` prompts for basic auth;
wrong credentials → 401, none configured → 503.

---

## 3. 🟠 Create the GitHub Environments + scope the secrets

**Why:** `deploy.yml` now declares `environment: production` (master) and
`environment: test` (develop). Until you create them, deploys still work but
use repo-level secrets — no approval gates, no scoping.

**Do:** in GitHub → repo → **Settings → Environments**:
- [ ] Create `production`; add environment secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`.
- [ ] (Recommended) On `production`, enable **Required reviewers** (you) and restrict deployments to the `master` branch.
- [ ] Create `test`; add the same secrets (same VPS today — if you later split VPSes, only these secrets change).
- [ ] After both work, delete the old repo-level copies of `VPS_HOST`/`VPS_USER`/`VPS_SSH_KEY` so only scoped secrets remain.

**Verify:** push to develop → the run shows "Environment: test"; a master push
waits for your approval (if enabled) and shows "Environment: production".

---

## 4. 🟠 Verify the rollback path once (before you need it in anger)

**Why:** deploys are now health-gated (a failed backend health check fails the
workflow) and every deploy snapshots the previous images as `rollback-<tag>`
on the VPS. `scripts/rollback.sh` + the "Rollback" workflow restore them — but
an untested rollback path is not a rollback path.

**Do:**
- [ ] After the **second** deploy to test (the first has nothing to roll back to), run the **Rollback** workflow from the Actions tab with environment `test` — or on the VPS: `cd /var/www/elevator-ecommerce-test && ./scripts/rollback.sh test`.
- [ ] Confirm the site serves the previous version and the workflow ends green.

**Note:** DB migrations are never rolled back — after a migration-bearing
deploy, confirm the previous app version tolerates the new schema before
rolling back (our migrations are additive by convention).

---

## 5. 🟡 One-time data cleanup: old receipts are still public

**Why:** wallet top-up / cabin deposit receipts uploaded **before** this change
live in the public `uploads/` directory (random names = obscurity only). New
receipts go to `private-uploads/` and are served only to the owner and
finance/admin.

**Do (dev/VPS, once there is real data — skip if all data is test data):**
- [ ] List affected rows: `SELECT proofImageUrl FROM wallet_topups WHERE proofImageUrl LIKE '%/uploads/%'; SELECT depositReceiptUrl FROM cabin_orders WHERE depositReceiptUrl LIKE '%/uploads/%';`
- [ ] Move those files from `uploads/` to `private-uploads/receipts/` and update the URLs to `/api/v1/files/receipts/<filename>` — or simply ask customers to re-upload (test data: just truncate).

---

## 6. 🟡 Optional product decisions (code is ready either way)

- [ ] **Manual wallet entry ceiling** — default cap is **50,000 EGP** per manual credit/debit. To change it: insert/update system setting `wallet_manual_entry_max` (Admin settings or SQL: `INSERT INTO system_settings (id, \`key\`, value) VALUES (UUID(), 'wallet_manual_entry_max', '100000') ON DUPLICATE KEY UPDATE value = '100000';`).
- [ ] **Dual approval for large credits** — not implemented (ceiling + full audit log + deterministic idempotency are). If you want a two-person rule, that's a small feature: say the word.
- [ ] **Exchange returns** — the client flow is same-item exchange handled by the trader offline. If you ever want automatic replacement orders, that's a feature request.

---

## 7. ℹ️ Standing reminders

- `GO_LIVE.md` is the full deployment runbook; this file only covers what
  changed in the audit-remediation sessions.
- The `feature/backend-test-coverage` worktree branch is still unmerged
  (contains the standalone test-framework history).
- After any big business/feature change, regenerate `BUSINESS_OVERVIEW.html`
  (see repo memory note).
