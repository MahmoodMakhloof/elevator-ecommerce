# File storage

Uploads (product images, part-request photos, voice notes, payment receipts,
verification documents, tender and market files) go through `StorageService` (`backend/src/storage/`).
There are two drivers, and you switch between them with `STORAGE_DRIVER`.

| | `local` (default) | `s3` (production) |
|---|---|---|
| Public files (images, voice notes) | `./uploads` (volume `uploads_data` → `/app/uploads`), served at `https://api…/uploads/…` | public bucket behind a CDN domain, e.g. `https://media.montralift.com/uploads/…` |
| Private files (receipts, ID documents, tender and market files) | `./private-uploads` (volume `private_uploads_data` → `/app/private-uploads`), streamed by `/files/…` after the permission check | private bucket. `/files/…` checks permission, then redirects (302) to a signed link that expires after 5 minutes |
| Old `/uploads/…` URLs in the database | served from disk | redirected (301) to the same path on the CDN domain |

The object keys keep the old paths, so no stored URL has to be rewritten:

| Folder | Bucket | What |
|---|---|---|
| `uploads/` | public | product and request photos, logos, support attachments (any sub-folder is copied as it is) |
| `uploads/voice/` | public | voice notes recorded with `POST /upload/voice-note` |
| `receipts/` | private | payment receipts |
| `verification/` | private | identity and business verification documents |
| `tenders/` | private | tender attachments |
| `market-files/` | private | part-request and offer files (sheets, PDFs, private voice notes) |

The private folders are one list, `PRIVATE_STORAGE_DIRS` in `backend/src/storage/storage.service.ts`.
The key check, the readiness probe and the migration script all read it, so a new folder
added there is validated, probed and copied without touching anything else.

Public objects get `Cache-Control: public, max-age=31536000, immutable`, because
they have random names and never change.

S3 requests are signed with a small SigV4 implementation (`s3-signer.ts`, no SDK).
It is tested against the worked examples in AWS's documentation. It works with
Cloudflare R2, AWS S3, Backblaze B2 and MinIO.

## Switching production to Cloudflare R2

The buckets `montra-public` and `montra-private` already exist.

1. On `montra-public`, go to Settings → Custom domains and connect `media.montralift.com`.
   Leave `montra-private` with no public access.
2. Create an R2 API token with **Object Read & Write** on both buckets. Note the access key,
   the secret key and the S3 endpoint (`https://<account-id>.r2.cloudflarestorage.com`).
3. In GitHub (Settings → Secrets and variables → Actions, at repository level or on the
   `production` environment), add:

   | Kind | Name | Value |
   |---|---|---|
   | Secret | `S3_ACCESS_KEY_ID` | the R2 token's access key |
   | Secret | `S3_SECRET_ACCESS_KEY` | the R2 token's secret key |
   | Variable | `S3_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` |
   | Variable | `S3_PUBLIC_BUCKET` | `montra-public` |
   | Variable | `S3_PRIVATE_BUCKET` | `montra-private` |
   | Variable | `STORAGE_PUBLIC_URL` | `https://media.montralift.com` |

   Every deploy, and the workflow below, writes the ones that are set into the VPS `.env`
   (`ENV_SCRIPT_VARS` in `scripts/deploy/vps.sh`). `STORAGE_DRIVER` is never synced: it stays
   `local` until you switch. For staging, use buckets of its own and set the variables on the
   `test` environment, so staging never writes into the production buckets.
4. Run **Actions → Storage migration (R2) → Run workflow** with `environment: production`:
   1. `mode: dry-run`: lists what would be copied per folder and fails if the keys or bucket
      names are wrong. Nothing is written.
   2. `mode: switch`: copies every file, sets `STORAGE_DRIVER=s3` in `.env`, recreates only the
      backend container, waits for `/api/v1/health/readiness` (storage is a required check), then
      copies once more to catch files uploaded in between. If readiness fails, the workflow puts
      `STORAGE_DRIVER=local` back, recreates the backend and fails.
   `mode: copy` copies without switching (safe to repeat; files already in a bucket are skipped).
5. Check that old product images still load (they redirect to the CDN), that a new upload
   lands in R2, and that an admin can open a receipt.
6. After a week with no problems, delete the local `uploads/` and `private-uploads/` folders
   (the two Docker volumes) to free the disk. Neither the workflow nor the script ever deletes
   a local file.

To go back, run the workflow with `mode: rollback-local`: it sets `STORAGE_DRIVER=local` and
recreates the backend. Files uploaded while on R2 stay in the buckets. Public ones keep loading
(their URLs point at `STORAGE_PUBLIC_URL`). Private ones are only readable again after the next
switch.

The workflow shares the `deploy-<environment>` concurrency group with deploys and rollbacks, so
they never overlap. It needs a deployed release that includes the full migration script; it
refuses with a clear message otherwise.

### By hand on the VPS

The script is compiled into the production image (`dist/scripts/migrate-uploads-to-s3.js`;
`tsconfig.json` builds `scripts/` too, and ts-node is not in the image):

```
docker compose exec -T backend npm run -s storage:migrate -- --dry-run
docker compose exec -T backend npm run -s storage:migrate
```

It needs the `S3_*` and `STORAGE_PUBLIC_URL` variables in the running container
(`STORAGE_DRIVER` may still be `local`). It prints keys and counts, never a credential, and
warns about any folder under `private-uploads/` that is not in `PRIVATE_STORAGE_DIRS`.

If an S3 variable is missing, the backend refuses to start with `STORAGE_DRIVER=s3`, so a
misconfiguration shows up at deploy time, not at the first upload.

## Where media can be loaded from

- nginx CSP: `img-src` allows any `https:` source; `media-src` lists `https://media.montralift.com`
  and `https://*.r2.cloudflarestorage.com` (signed links to private voice notes).
- Next.js `images.remotePatterns` (client, trader, admin) already allow
  `https://media.montralift.com/uploads/**`. The mobile apps load absolute URLs as they are.
- Part-request media must be under `STORAGE_PUBLIC_URL`, `BACKEND_URL` or `MARKET_MEDIA_EXTRA_BASES`
  (`backend/src/open-market/media-url.ts`). Support attachments accept the same storage base.

## Size on the way in

- **Photos** are resized in the browser to a longest side of 1600 px and saved as WebP
  (`frontend-client/lib/market/compress.ts`). Verification documents use 2200 px.
  A 4–5 MB camera photo becomes about 200–400 KB.
- **Voice notes** are recorded as Opus at 32 kbps, about 240 KB a minute.
- The server still checks the real format from the file bytes and enforces the 5 MB cap and
  the per-user quota (`UploadedAsset`).
