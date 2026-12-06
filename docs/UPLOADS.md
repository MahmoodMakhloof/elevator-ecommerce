# Uploads — every path, limit and type

All routes are under `/api/v1` (`EXPO_PUBLIC_API_URL` / `NEXT_PUBLIC_API_URL` already end in
`/api/v1`; client paths start at `/upload/…`, never `/api/v1/upload/…`). Every route takes
**multipart/form-data** with the file in the field **`file`** (the assistant uses `image`), needs a
session (Bearer token in the apps, cookie on the web) unless noted, and checks the **bytes**, not the
declared type or the file name. Storage is described in [STORAGE.md](./STORAGE.md)
(`STORAGE_DRIVER=local` disk volumes, or `s3` = Cloudflare R2 + `STORAGE_PUBLIC_URL` CDN).

## Endpoints

| Route | Used for | Max | Accepted (by bytes) | Stored as / URL returned |
| --- | --- | --- | --- | --- |
| `POST /upload/image` | request & line photos, support attachments, used-market photos, provider logo/portfolio, technician job photos, contract photos, item requests, company logo | 5 MB | JPEG, PNG, WebP, GIF (HEIC refused with its own message; SVG never) | public `uploads/<ts>-<hex>.<ext>` → absolute URL (`BACKEND_URL/uploads/…` or `STORAGE_PUBLIC_URL/uploads/…`) |
| `POST /upload/voice-note` | part-request & technician-request voice notes | 5 MB (≈ 3 min at 32 kbps; apps stop at 180 s) | M4A/MP4 (expo-audio, iOS, Safari), 3GP, ADTS AAC, WebM, Ogg, MP3, WAV | public `uploads/voice/<ts>-<hex>.<ext>` → absolute URL |
| `POST /upload/receipt` | wallet top-ups, cabin deposits, shop/service/maintenance receipts, dues | 5 MB, ≤ 20 unattached | JPEG, PNG, WebP, GIF | private `receipts/…` → `/api/v1/files/receipts/<name>` (owner + finance/admin) |
| `POST /upload/verification-doc` | ID / commercial register for verification | 5 MB | JPEG, PNG, WebP, GIF | private `verification/…` → `/api/v1/files/verification/<name>` (uploader + admin) |
| `POST /market/files` | quote-request attachments (≤ 5), offer file (≤ 1), used-market documents | 10 MB; 40 files / 150 MB per user per day | PDF, XLSX, XLS, CSV, DOCX, DOC, JPG, PNG, WebP (extension must match the bytes) | private `market-files/…` → `{ url, name, size, mime }`; opened via `POST /market/files/:name/link` (5-min signed link) |
| `POST /tender-files` | tender & bid attachments | 15 MB; 300 MB/day | PDF, Excel, CSV, Word, DWG/DXF, ZIP, images | private `tenders/…`; signed links |
| `POST /chat/image` (field `image`, public) | assistant photo question | 6 MB | JPEG, PNG, WebP, GIF | not stored |
| `POST /items/import` (admin) | catalogue Excel import | 5 MB | XLSX | not stored |
| `POST /supplier-listings/upload/excel` (trader) | bulk prices | 5 MB | XLSX | not stored |

Shared limits: per-user storage quota `UPLOAD_USER_QUOTA_BYTES` (200 MB; admins exempt);
`/upload/*` rate `UPLOAD_RATE_LIMIT` (20/min per IP); nginx `client_max_body_size 50M` on the API
host; JSON bodies `JSON_BODY_LIMIT` (100 kb — multipart is not affected). Errors from `/upload/*`
come in the caller's language (`Accept-Language`, keys `upload.*`); multer's 413 is English, so the
apps show their own localized fallback for it.

Part requests, technician requests and support tickets only accept media URLs we issued
(`open-market/media-url.ts`: `STORAGE_PUBLIC_URL`, `BACKEND_URL`, `MARKET_MEDIA_EXTRA_BASES`).

## Mobile apps (`@montra/core`)

- **Transport**: every FormData body goes through `XMLHttpRequest` (`api/multipart.ts`), never
  `fetch`: since Expo SDK 57 the global `fetch` is `expo/fetch`, which throws on React Native's
  `{ uri, name, type }` file parts. No `Content-Type` header (the platform adds the boundary), no
  cookies, Bearer token, 120 s timeout, upload progress via `onUploadProgress`.
  `normalizeUploadFile` adds `file://` to bare paths, fixes MIME aliases (`image/jpg`, `audio/m4a`…)
  and adds a missing extension. Guarded by `node scripts/check-uploads.mjs` (in `npm run check`).
- **Photos**: `takePhoto` / `pickImages` (expo-image-picker `assets[]`) → `compressImage`
  (longest side 1600 px, 2200 for documents; WebP on Android, JPEG on iOS — also converts HEIC) →
  `uploadCompressedImage` / `uploadDocumentImage` / the API module's receipt upload.
- **Documents**: `pickDocuments` (expo-document-picker, copied to cache, `mimeType` or guessed from
  the extension, size pre-checked) → `uploadDocument(path, doc)` (`marketApi.uploadMarketFile`,
  tenders, used market).
- **Voice**: `useVoiceRecorder` (expo-audio, AAC mono 32 kbps in `.m4a`, auto-stop at 180 s).
  `start()` → `'started' | 'denied' | 'failed'`; `denied` → `explainPermissionDenied('mic')`
  (explanation + «فتح الإعدادات»). `uploadVoice(uri)`; playback `<VoiceNotePlayer uri/>`
  (relative paths resolved with `assetUrl`, plays with the silent switch on).
- **Permissions** (`apps/*/app.config.ts`, need a new native build): `RECORD_AUDIO` declared, the
  expo-image-picker plugin's `microphonePermission` is text (never `false`: that *blocks*
  `RECORD_AUDIO`), expo-audio `recordAudioAndroid: true`; iOS `NSMicrophoneUsageDescription`,
  camera and photo texts in `infoPlist` and `locales/*.json`. Only `RECORD_AUDIO_BACKGROUND` is blocked.

## Web

- `frontend-client` / `frontend-trader` / `frontend-admin` `lib/api/client.ts`: axios with
  `FormData`, `Content-Type` left to the browser (the storefront also raises the timeout for multipart).
- Voice on the storefront: `components/market/VoiceNoteRecorder.tsx` (MediaRecorder WebM/Opus or
  MP4 on Safari). Needs `Permissions-Policy: microphone=(self)` on the storefront host (nginx);
  a refusal shows how to allow it plus «إعادة المحاولة».
- `<audio>`/`<img>` sources go through the app's asset helper (`resolveAssetUrl`, `assetUrl`,
  `fullImageUrl`) so legacy relative `/uploads/…` paths load from the API host. CSP `media-src`
  allows the API host and `media.montralift.com`.

## Operations

- Local driver: `/app/uploads` and `/app/private-uploads` **and their sub-folders** must be owned by
  uid 1000. Readiness (`/health/readiness`) and the deploy warning check them; fix with
  `chown -R 1000:1000 /app/uploads /app/private-uploads` (docs/OPERATIONS.md «Storage readiness»).
- `BACKEND_URL` must be the public API origin (`https://api.montralift.com`): it is written into
  every public upload URL and is what the media-URL check accepts.
