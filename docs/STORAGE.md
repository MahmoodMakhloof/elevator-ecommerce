# File storage

Uploads (product images, part-request photos, voice notes, payment receipts and
verification documents) go through `StorageService` (`backend/src/storage/`).
There are two drivers, and you switch between them with `STORAGE_DRIVER`.

| | `local` (default) | `s3` (production) |
|---|---|---|
| Public files (images, voice notes) | `./uploads`, served at `https://api…/uploads/…` | public bucket behind a CDN domain, e.g. `https://media.montralift.com/uploads/…` |
| Private files (receipts, ID documents) | `./private-uploads`, streamed by `/files/…` after the permission check | private bucket. `/files/…` checks permission, then redirects (302) to a signed link that expires after 5 minutes |
| Old `/uploads/…` URLs in the database | served from disk | redirected (301) to the same path on the CDN domain |

The object keys keep the old paths (`uploads/<file>`, `uploads/voice/<file>`,
`receipts/<file>`, `verification/<file>`), so no stored URL has to be rewritten.
Public objects get `Cache-Control: public, max-age=31536000, immutable`, because
they have random names and never change.

S3 requests are signed with a small SigV4 implementation (`s3-signer.ts`, no SDK).
It is tested against the worked examples in AWS's documentation. It works with
Cloudflare R2, AWS S3, Backblaze B2 and MinIO.

## Switching production to Cloudflare R2

1. In Cloudflare, go to R2 and create two buckets: `montra-public` and `montra-private`.
2. On `montra-public`, go to Settings → Custom domains and connect `media.montralift.com`.
   Leave `montra-private` with no public access.
3. Create an R2 API token with **Object Read & Write** on both buckets. Note the access key,
   the secret key and the S3 endpoint (`https://<account-id>.r2.cloudflarestorage.com`).
4. Set `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BUCKET`,
   `S3_PRIVATE_BUCKET` and `STORAGE_PUBLIC_URL` in the backend environment. Keep
   `STORAGE_DRIVER=local` for now.
5. Copy the existing files. The script is safe to re-run, and files already in a bucket are skipped:
   ```
   docker compose exec backend npx ts-node scripts/migrate-uploads-to-s3.ts --dry-run
   docker compose exec backend npx ts-node scripts/migrate-uploads-to-s3.ts
   ```
6. Set `STORAGE_DRIVER=s3`, restart the backend, then run the script once more to catch
   files uploaded in between.
7. Check that old product images still load (they redirect to the CDN), that a new upload
   lands in R2, and that an admin can open a receipt.
8. After a week with no problems, delete the local `uploads/` and `private-uploads/` folders
   to free the disk.

If an S3 variable is missing, the backend refuses to start with `STORAGE_DRIVER=s3`, so a
misconfiguration shows up at deploy time, not at the first upload.

## Size on the way in

- **Photos** are resized in the browser to a longest side of 1600 px and saved as WebP
  (`frontend-client/lib/market/compress.ts`). Verification documents use 2200 px.
  A 4–5 MB camera photo becomes about 200–400 KB.
- **Voice notes** are recorded as Opus at 32 kbps, about 240 KB a minute.
- The server still checks the real format from the file bytes and enforces the 5 MB cap and
  the per-user quota (`UploadedAsset`).
