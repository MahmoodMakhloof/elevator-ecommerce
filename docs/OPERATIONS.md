# Operations — running Montra in production

What an operator needs on the VPS (montralift.com and test.montralift.com): boot checks,
health, limits, logs, errors, disk, and the database backup/restore runbook.
Related: `GO_LIVE.md` (first install), `docs/MONITORING.md` (error reporting detail),
`scripts/deploy/*` (release scripts), `docs/runbooks/`.

---

## 1. Environment (checked at boot)

The backend validates its environment before any module starts
(`backend/src/common/config/env.validation.ts`, hooked into `ConfigModule.forRoot({ validate })`).
On a problem it prints **one list** and refuses to start:

```
[env] Refusing to start: 2 environment problem(s):
  - JWT_SECRET must be set and at least 32 characters
  - CORS_ORIGINS="*" is not allowed in production (it disables cookie sign-in); list the site origins
```

Messages name variables, never their values.

| Fatal (process does not start) | Rule |
|---|---|
| `DATABASE_URL` | set, `mysql://…` |
| `JWT_SECRET` | at least 32 characters |
| `PORT`, `RATE_LIMIT_*`, `AUTH_RATE_LIMIT*`, `ORDER_CREATE_RATE_*`, `OTP_MAX_*`, `REVEAL_RATE_LIMIT*` | positive whole numbers when set |
| `JSON_BODY_LIMIT` | `100kb` / `1mb` / a byte count when set |
| `CORS_ORIGINS` (or `CORS_ORIGIN`) | **production only**: set, and not `*` |
| `STORAGE_DRIVER=s3` | all of `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BUCKET`, `S3_PRIVATE_BUCKET`, `STORAGE_PUBLIC_URL` |

| Warning only (feature stays off, as before) | When |
|---|---|
| `SENTRY_DSN` | set but not a DSN; or missing in production |
| `SMS_PROVIDER` | set but its settings are incomplete |
| `WHATSAPP_ENABLED=true` | without `META_WA_ACCESS_TOKEN` / `META_WA_PHONE_NUMBER_ID` / `META_WA_APP_SECRET` |
| `SMTP_HOST` | missing in production |
| `REVIEW_LOGIN_PHONES` | set in production (store-review sign-in is on) |
| `TOTP_ENCRYPTION_KEY` | set but not 32 bytes (64 hex / base64). Admin two-factor enrolment is refused without a valid key (`openssl rand -base64 32`). Lost authenticator + recovery codes: `npm run admin:reset-totp -- <email>` from the server shell |
| `CORS_ORIGINS` entries | not `scheme://host[:port]` (e.g. a trailing slash never matches) |

The compose files already give production/staging a correct `CORS_ORIGINS` default.

**Compose pass-through.** The backend container sees only the variables its compose file lists
(there is no `env_file`). Both `docker-compose.yml` and `docker-compose.staging.yml` pass, from
the VPS `.env`: `READINESS_STORAGE_REQUIRED` (default `true`), `REVEAL_RATE_LIMIT`,
`REVEAL_RATE_LIMIT_TTL_MS`, `JSON_BODY_LIMIT`, `LOG_FORMAT`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`,
`SENTRY_RELEASE`, `SENTRY_MAX_EVENTS_PER_MINUTE`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`,
`SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, and the assistant's `LLM_*` / `CHAT_*RATE_LIMIT*` /
`OPENAI_*` variables (§3 «Assistant LLM»). They are passed as `${VAR:-}`, so a variable missing
from `.env` arrives as an **empty string**, which the app treats exactly like unset (its default
applies; boot validation never fails on an empty value). Before this change SMTP_* and
SENTRY_* were not passed at all, so setting them in `.env` had no effect; staging now sends
e-mail too if its `.env` sets `SMTP_HOST`.

## 2. Health and readiness

| Endpoint | Use | Answer |
|---|---|---|
| `GET /health` | container liveness (compose healthcheck) | `{status:"ok"}`, no dependencies |
| `GET /api/v1/health/readiness` | deploy gate, uptime monitor (nginx: internal only) | `ok` / `degraded` (200) / `unavailable` (**503**) |
| `GET /api/v1/health/readiness/details` | admin only | each check with a fixed text |

Checks: **database** (`SELECT 1`, mandatory), **storage** (mandatory by default), redis
(optional unless `READINESS_REDIS_REQUIRED=true`), redis links, email config, cabin catalog
(degrade only).

Storage check (`StorageService.probe`): local driver — `./uploads` and `./private-uploads`
exist and are writable by the app user; S3/R2 — a signed `HEAD` of a fixed key that is never
written (`uploads/0-0.txt`) in both buckets answers 200/404 (reachable, credentials accepted).
Nothing is written to the object store. `READINESS_STORAGE_REQUIRED=false` turns a storage
failure into `degraded` (use only while fixing a volume/bucket, then remove it).

### Storage readiness

Both compose files set `READINESS_STORAGE_REQUIRED: ${READINESS_STORAGE_REQUIRED:-true}` on
the backend, so storage is a **required** check unless the VPS `.env` says otherwise. With the
local driver, an uploads volume the app user (`node`, uid 1000) cannot write makes readiness
`unavailable` (503) and the deploy gate fails **after** the swap.

To name that cause before anything is replaced, `deploy-release.sh` checks, with the NEW backend
image and while the old release still serves, that `/app/uploads` and `/app/private-uploads` are
writable (a temp file is created and removed). On failure it prints a clear
`UPLOADS NOT WRITABLE by the backend user …` warning (also a GitHub Actions warning) and the fix:

```bash
docker compose -f docker-compose.yml run --rm -T --no-deps --user root --entrypoint sh backend \
  -c 'chown -R 1000:1000 /app/uploads /app/private-uploads'
```

The check only warns (with `STORAGE_DRIVER=s3` those directories are unused); the readiness gate
makes the final call. While a volume or bucket is being fixed, `READINESS_STORAGE_REQUIRED=false`
in `.env` turns the failure into `degraded` — remove it afterwards. If a deploy stops at "backend
never became ready", open `/health/readiness/details` as an admin to see which check failed.

## 3. Limits

| What | Default | Env |
|---|---|---|
| Global per-IP limit | 100 / min (not the site's own servers reading pages, see below) | `RATE_LIMIT_LIMIT`, `RATE_LIMIT_TTL_MS` |
| Auth: login, register, OTP request/verify/proof, password reset, account deletion | 5 / min per IP | `AUTH_RATE_LIMIT`, `AUTH_RATE_LIMIT_TTL_MS` |
| OTP sends (WhatsApp/SMS codes) | per phone 10/day (any outcome); per client IP 30/day; per destination country 2000/day and global 5000/day counting only DELIVERED codes, and never applied to a number already linked to an account; destinations outside the allow-list (default: the Arab countries the apps list) refused with `OTP_COUNTRY_NOT_SUPPORTED` | `OTP_MAX_PER_PHONE_PER_DAY`, `OTP_MAX_PER_IP_PER_DAY`, `OTP_MAX_PER_COUNTRY_PER_DAY`, `OTP_COUNTRY_CAPS` (`EG:5000,SA:800`), `OTP_MAX_GLOBAL_PER_DAY`, `OTP_ALLOWED_COUNTRIES` (`*` = any) |
| nginx `otp` zone: `/api/v1/auth/otp/(request\|verify\|proof)`, `/api/v1/auth/email/(verify\|resend)` | 6 / min per client, burst 4 | `nginx/conf.d/00-security.conf` |
| Email verification codes | 60 s apart, 5 / hour per account; 15 min, 5 attempts, single use | code (`email-verification.service.ts`) |
| Login lockout | email+IP: 10 failures / 15 min → that client locked 15 min. Account-wide: never locked; past 20 failures in the window (many addresses) each failure adds a progressive delay 1 s → 60 s cap. `[security-alert]` in the log at each threshold | `LOGIN_LOCKOUT_MAX_FAILURES`, `LOGIN_LOCKOUT_WINDOW_MS`, `LOGIN_LOCKOUT_DURATION_MS`, `LOGIN_LOCKOUT_ACCOUNT_DELAY_AFTER`, `LOGIN_LOCKOUT_ACCOUNT_BASE_DELAY_MS`, `LOGIN_LOCKOUT_ACCOUNT_MAX_DELAY_MS` |
| Manual wallet entry (FINANCE/ADMIN) | never on one's own or a related account (shared phone, same business team); above 1000 EGP it waits for a second approver (admin or superadmin, not the requester): Admin → المحافظ | setting `wallet_manual_approval_threshold`, else `WALLET_MANUAL_APPROVAL_THRESHOLD` |
| **Contact reveal («تواصل»)**: market offers, «اطلب فني» offers, provider profiles, used listings + wanted replies (one bucket) | **60 NEW reveals / hour per user** per bucket; re-opening a contact already revealed is free (checked first, one indexed read) | `REVEAL_RATE_LIMIT`, `REVEAL_RATE_LIMIT_TTL_MS` |
| Market reads / writes / posts | 120/min, 30/min, 20/hour per user | code (`open-market.controller.ts`) |
| Assistant chat turns (`POST /chat/message`, `/chat/image`) | 20 / min per user (guests: per IP), on top of 10 / min per IP | `CHAT_RATE_LIMIT`, `CHAT_RATE_LIMIT_TTL_MS` |
| Assistant confirm/cancel taps (`POST /chat/actions/:id/confirm\|cancel`) | 10 / min per user; a reveal confirmed in the chat spends the same reveal budget as «تواصل» | `CHAT_ACTIONS_RATE_LIMIT`, `CHAT_ACTIONS_RATE_LIMIT_TTL_MS` |
| JSON body | 100kb (body-parser default) | `JSON_BODY_LIMIT` |
| Uploads | per route (multer) + daily caps | code |

**The site's own reads are not counted.** The Next.js apps render for every visitor and crawler from one address inside
the Docker network; counted per IP, a busy minute answered 429 and the site told Google that pages which exist are
missing. `backend/src/common/throttle/inside.ts` recognises them: a GET from a private address that did not come through
nginx (which always sets `X-Forwarded-For`). On the site, `lib/api/server.ts` asks a busy API (429, 502, 503, 504) twice
more, and a page is «not found» only when the API says 404 (`nullIfNotFound`); any other failure is a passing 500, and a
page that was already rendered stays.

Per-user limits count in Redis (shared by every instance) and fall back to memory.
A 429 carries `Retry-After` and `code: "RATE_LIMITED"`.

### Assistant LLM («مساعد مونترا»)

The chat assistant talks to any OpenAI-compatible `/chat/completions` endpoint
(`backend/src/chat/llm/llm-config.ts`). Production uses **OpenRouter** with
`meta/muse-ember-1.1`: it calls tools, reads photos and is the cheapest that does the job (table below).

| Variable | Default | Notes |
|---|---|---|
| `LLM_API_KEY` | — (falls back to `OPENAI_API_KEY`) | **Required** (one of the two). The backend does not start without a key. Keep it in the VPS `.env` only — never in the repo, docs, tests or commit messages. |
| `LLM_API_URL` | `OPENAI_API_URL`, else OpenRouter for an `sk-or-` key, else OpenAI | |
| `LLM_MODEL` | `OPENAI_MODEL`, else `meta/muse-ember-1.1` on OpenRouter (`gpt-4o-mini` elsewhere) | must support tool calling |
| `LLM_VISION_MODEL` | — (`LLM_MODEL`) | part-photo turns, only when `LLM_MODEL` cannot read pictures |
| `LLM_SUMMARY_MODEL` | `OPENAI_SUMMARY_MODEL`, else `LLM_MODEL` | conversation summaries |
| `LLM_MAX_TOKENS` | 900 | reply cap per model call; a model that thinks first gets 2,400 more, because its thinking is paid from the same cap |
| `LLM_TIMEOUT_MS` | 30000 | per model call |

With OpenRouter the backend sends `HTTP-Referer: https://montralift.com` and `X-Title: Montra`,
and `provider.require_parameters` when tools are offered (only hosts that honour tool calling).

**Changing the model** needs no code: set the repository Variable `LLM_MODEL` (and, if wanted,
`LLM_VISION_MODEL`, `LLM_SUMMARY_MODEL`) in GitHub → Settings → Secrets and variables → Actions →
Variables, then run the deploy again; the deploy writes it into the server's `.env`. Clearing the
Variable keeps the last value on the server: to go back, set it to the old id. The id must be an
OpenRouter one that supports tool calling, and photos unless `LLM_VISION_MODEL` is set. What each
family needs is in `requestParams()`: a low temperature for Qwen, a short thinking effort for Muse,
Gemini 3+ and GPT‑5+ (Muse left alone thinks at its longest, which is slow and paid for), and the
`reasoning_details` of a model that thinks go back with its tool calls (Gemini refuses the next step
without them).

**What a message costs.** The fixed instructions and the tool list are about 6,400 tokens and go with
every call; a message takes two calls on average. For 1,000 messages at OpenRouter's prices of
24 December 2026 (the low end when the second call finds the first one's prompt cached):

| Model | Input / output per million | 1,000 messages |
|---|---|---|
| `meta/muse-ember-1.1` (in use) | $0.07 / $0.35 | $0.7–1.2 |
| `openai/gpt-6-luna` (spare) | $0.10 / $0.50 | $1.3–1.7 |
| `qwen/qwen3-30b-a3b-instruct-2507` (until 24 December 2026) | $0.09 / $0.30 | $1.3–1.4 |
| `google/gemini-3.5-flash-lite` | $0.30 / $2.50 | $3–5 |
| `google/gemini-3.8-flash` | $0.75 / $3.75 | $8–13 |

**Spare model.** When the chosen model is unknown, refused, down, says nothing or repeats the same words over
and over (the Qwen model once answered with a screen of «بس بس بس»), the same call goes to
`openai/gpt-6-luna` (another maker, so one outage does not take both; it reads photos too). The log says
`LLM model … did not answer`, and the answer of `POST /chat/message` carries `spare: true`: after changing
`LLM_MODEL`, ask the assistant something and look for it. Only a rejected key (401) is not retried.

**Every answer is checked before it is sent** (`chat/agent/reply-guard.ts`, web, apps and WhatsApp):
emoji are taken out, and the server looks for
letters of another script (Chinese, Russian…), prices that are in no tool result, company card or
earlier message, «لقيت…» / «متوفر فورًا» before anything was looked up, and Gulf words. The model
gets one chance to fix it (for invented products it is made to call `search_parts`); then the
sentence in the other language is removed, and an answer with invented products or prices is
replaced by the real catalogue matches. An answer that says «مافيش في الكتالوج» although the search found
parts, and names none of them, is sent back with their names; what it says then stands («مفيش 450 كجم بالظبط…»),
unless the customer's own words are in the name of one of them: then he gets the matches. Log lines: `Assistant answer sent back` and `Assistant answer replaced` (counts only).
A first message that is only a greeting gets a fixed answer (`chat/agent/greeting.ts`), with no model call.
So does someone stuck in an elevator («أنا محبوس في الاسانسير»): the safety steps of the site's own article,
at once (`chat/agent/emergency.ts`).

**What it may say about Montra** is `chat/knowledge/company-facts.ts`: the short card in every prompt and the twelve
topics of `get_company_info`. They follow the site: technicians and companies do the work and set their own fees
(the old booking fees are told only while the admin switch `services.managedEnabled` is on), anyone can sell in
the used market, factories quote for a cabin design. When a page or a rule changes, change it there too.

**A plain question about a part is looked up before the model is asked** (`chat/agent/part-request.ts`):
«عايز كالون باب», «بكام موتور 10 حصان». The parts whose own name has every word go into the prompt and
under the answer, so the customer sees them even when the model only asks which brand. Work, faults,
orders and general questions are left to the model.

**Parts without a price.** Nearly all are sold by quotes, so the model reads «في الكتالوج، وسعرها بعرض سعر من التجار»
(`chat/agent/part-view.ts`), never «price 0, out of stock». When the customer agrees, `add_to_cart` puts the part
in the cart's «اطلب عروض أسعار» list, and a card opens it to be sent to the traders. It works for guests too.

**Links and fault codes.** The chats show an answer as plain text, so Montra's own links in it become cards to
tap (`backend/src/chat/agent/reply-links.ts`); on WhatsApp and for business accounts they stay addresses in the
text. A question that is only about a fault code is answered from the library with no model call (docs/FAULT_CODES.md).

**Workshop words.** The catalogue search (site, apps, assistant) knows that a «موتور» is named «ماكينة» in
the catalogue, a «واير» is «حبل», a «جفرنير» is «منظم سرعة»… The list is `WORKSHOP_WORDS` in
`common/arabic-search.util.ts`: check what a word finds in the live catalogue before adding it.

**What the assistant may do.** For a signed-in CUSTOMER / TRADER / CABIN_MANUFACTURER it calls
the same services as the REST endpoints, as that user (`chat/agent/account-tools.ts` lists the
tools, their roles and risk). Reads run at once; anything that spends money, notifies other
people or cannot be undone (place/cancel order, post/close request, reveal a trader, technician
request/cancel, support ticket, send offer) only creates a **pending action** (10 minutes, bound
to the user, stored in `chat_market_drafts` with kind `ACTION`) and a confirm card; it runs only
on `POST /chat/actions/:id/confirm` by that user. ADMIN/FINANCE get no account tools in chat.

**Turn limits:** ≤ 5 model↔tool steps, ≤ 10 tool calls, 60 s per turn; tool results are capped
before they reach the model. **LLM down:** web replies fall back to catalog matches + links
(no 500); WhatsApp keeps its staff hand-over.

**Audit:** every tool call / confirm logs one `ChatToolAudit` line —
`chat.<event> tool=… user=<12-char hash> outcome=… risk=… role=… ms=…` — never arguments,
results, names, phones or addresses.

### Picture studio

`IMAGE_MODEL`, `IMAGE_CUTOUT_MODEL` (GitHub Variables), `IMAGE_RESOLUTION`, `IMAGE_TIMEOUT_MS`, `IMAGE_DAILY_LIMIT`:
see [IMAGE_STUDIO.md](IMAGE_STUDIO.md). Paid with `LLM_API_KEY`.

### Store-review sign-in (`REVIEW_LOGIN_PHONES` / `REVIEW_LOGIN_CODE`) — rotation

App Store / Google Play reviewers sign in with a fixed code on dedicated numbers. Rules (enforced in
`PhoneAuthService`, security audit 2026-12-07):

- A review number must belong to **no account, or to a plain CUSTOMER account**. A number that signs in
  to a trader, factory, staff (ADMIN/FINANCE…) or superadmin account never gets the fixed code: a real
  code is sent instead and the log shows `[SECURITY][review-login] … REVIEW_LOGIN_PHONES contains …`.
  Treat that line as an incident: remove the number at once.
- To review the business app, use a CUSTOMER account invited as a SALES member of a demo business
  (members sign in through their membership), never the owner's number.
- Rotation (after every review cycle, and at least every 90 days):
  1. Pick new numbers you control (never a real user's), and a new random 6-digit code.
  2. Update `REVIEW_LOGIN_PHONES` and `REVIEW_LOGIN_CODE` in the server `.env`, redeploy (they are read at boot).
  3. Update the review notes in App Store Connect / Play Console.
  4. Outside a review window, unset both variables (the boot warning disappears).
  5. Check the log for `[review-login]` lines: every use is logged.

## 4. Security headers and CORS

- `helmet` on every response: HSTS, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, no `X-Powered-By`, etc. CORP is `cross-origin` on purpose (the
  storefront embeds images served by the API host); COEP off.
- CORS: only the origins in `CORS_ORIGINS` (localhost twins added in dev), credentials on.
  `*` is refused in production at boot. Requests without an `Origin` (SSR, probes) pass
  without CORS headers.
- Cookie-authenticated writes must also come from an allow-listed Origin/Referer
  (`origin-check.middleware.ts`).
- Swagger is off unless `ENABLE_SWAGGER=true`.

## 5. Logs

- Every line the Nest logger prints is scrubbed: phone numbers, e-mails, bearer/JWT/push
  tokens and secret query parameters become `[phone]`, `[email]`, `[Filtered]`
  (`backend/src/monitoring/log-format.ts`, same rules as error reports). Object fields named
  like `phone`, `email`, `token`, `password`, `otp`, `code` are `[Filtered]`.
  Upload keys (`uploads/…`, `private-uploads/…`) and UUIDs are kept intact; a bare 8+ digit number
  elsewhere in a log text may show as `[phone]` (log UUIDs or PR-/SJ- references).
- `LOG_FORMAT=json` (default when `NODE_ENV=production`) prints one JSON object per line:
  `{"time","level","context","msg","pid","stack?"}`. `LOG_FORMAT=pretty` keeps Nest's lines.
- Container logs are capped by compose (`json-file`, 10 MB × 3 per service).
- Read: `docker compose logs --tail 200 backend` (add `| jq -r .msg` in json mode).

## 6. Error reporting (Sentry)

Off unless `SENTRY_DSN` is set; no SDK (plain HTTP, `monitoring/sentry-lite.ts`). Reports
5xx answers, `Logger.error` lines, unhandled rejections and crashes, PII scrubbed and rate
limited (`SENTRY_MAX_EVENTS_PER_MINUTE`, default 20). Details: `docs/MONITORING.md`.

## 7. Disk

Each deploy pulls four images. After a successful release `scripts/deploy/deploy-release.sh`:

1. `prune_superseded_images`: removes untagged Montra app images except the live release
   and the release it replaced (the rollback target). Tagged images (`rollback-prod`,
   `pre-redesign-*`, …) are never touched.
2. `free_disk`: build cache older than 7 days and **this stack's** containers that exited more
   than a day ago (filtered by `label=com.docker.compose.project=<project>`, so the production
   deploy never touches staging's containers and vice versa); then logs
   `disk usage after cleanup: N%` and warns (also as a GitHub Actions warning) at
   `DISK_WARN_PCT` (default 85).

   There is deliberately **no `docker image prune`**: images pulled by digest are untagged, so
   Docker cannot tell the rollback target from a superseded image, and a prune could delete the
   image `scripts/rollback.sh` needs. Step 1 already removes every superseded app image by id.
   Do not run `docker image prune -a` / `docker system prune -a` by hand on the VPS either; if
   you must, tag the rollback images first (`docker tag <ref> elevator-<svc>:rollback-prod`).
3. `.release/history` keeps the newest 30 manifests.

Nothing deletes volumes (database, uploads) or backups. If the disk is still full:
`docker system df`, `du -sh /var/backups/montra`, `journalctl --vacuum-size=200M`.

## 8. Database backups — runbook

Script: `scripts/backup-db.sh` (consistent `mysqldump --single-transaction`, gzip, encrypted,
rotated, optional off-site copy with rclone). Read its header for every option.

### 8.1 One-time setup (VPS, as root)

```bash
apt install -y age rclone
# Encryption key: generate on YOUR machine, keep the private key OFF the VPS.
age-keygen -o montra-backup.key          # prints the public key: age1...
# Off-site remote (Backblaze B2 / S3 / R2):
rclone config                            # name it e.g. b2

cat >/root/montra-backup.env <<'EOF'
MYSQL_CONTAINER=elevator-mysql
DB_NAME=elevator
BACKUP_DIR=/var/backups/montra
KEEP_DAYS=14
RCLONE_REMOTE=b2:montra-backups
RCLONE_KEEP_DAYS=60
BACKUP_AGE_RECIPIENT=age1...your-public-key...
EOF
chmod 600 /root/montra-backup.env

# Daily 02:30 Cairo
crontab -e
30 2 * * * set -a; . /root/montra-backup.env; set +a; /opt/elevator/scripts/backup-db.sh >> /var/log/montra-backup.log 2>&1
```

Use the real container and database names of the stack (`docker ps`, `MYSQL_DATABASE` in `.env`).

### 8.2 Daily check (1 minute)

```bash
tail -5 /var/log/montra-backup.log                 # "Local backup OK (…)" today
ls -lh /var/backups/montra | tail -3                # today's file, size close to yesterday's
rclone ls b2:montra-backups | tail -3               # same file off-site
```

A run fails loudly (non-zero exit, `ERROR:` line) on a dump under 10 KB, a missing tool or
a failed upload. Put the log line into the uptime monitor if it supports it.

### 8.3 Before a risky change (manual backup)

Deploys apply migrations automatically. Before a deploy with a data migration, or before any
manual SQL:

```bash
set -a; . /root/montra-backup.env; set +a
/opt/elevator/scripts/backup-db.sh                  # note the file name it prints
```

### 8.4 Restore (drill monthly on staging; for real only after deciding to lose newer data)

1. Stop writers so nothing changes under the restore:
   `docker compose stop backend` (frontends may stay up; they will show errors).
2. Take a backup of the current state first (8.3), even if it is broken.
3. Fetch the file (local `/var/backups/montra/` or `rclone copy b2:montra-backups/<file> .`).
4. Restore into the database (password read from the container, never typed on the command line):

   ```bash
   FILE=montra-YYYYMMDD-HHMMSS.sql.gz.age
   age -d -i montra-backup.key "$FILE" | gunzip | \
     docker exec -i elevator-mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$0"' elevator
   ```

   (openssl backups: `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_ENCRYPTION_PASSPHRASE -in "$FILE" | gunzip | …`)
5. Bring the app back: `docker compose up -d backend`. Startup applies nothing by itself;
   if the backup is older than the current release's migrations, run
   `docker compose run --rm -T backend npx prisma migrate deploy`.
6. Check: `/api/v1/health/readiness` is `ok`, sign in as admin, open the commission ledger
   reconcile (`GET /admin/commissions/ledger/reconcile`) — zero differences expected.
7. Write what happened and the data window lost in the ops log.

Restoring into a scratch database for a drill: create `montra_restore_test`, restore into it
with the same pipe, compare row counts of `orders`, `commission_ledger_entries`, `users`,
then drop it.

### 8.5 Retention

14 days on the VPS, 60 days off-site (`KEEP_DAYS`, `RCLONE_KEEP_DAYS`). Archive tables
(`archive_*`) contain personal data; deletion requests are handled by hand (`docs/ARCHIVE.md`),
and old backups age out within the retention window.
