# Fault-code library (growth item 3)

An SEO library of elevator **control-board and inverter fault codes**. It brings in technicians who
search for a code, and every code page has «اطلب القطعة», which opens an open-market part request.

## Accuracy rules (non-negotiable)

- Every code belongs to **one specific model** (and optional version) of one brand. There are no
  generic tables: the same number means different faults on different boards. The blog article
  `/blog/اعطال-الاسانسير` explains why, and every library page links to it.
- Every code carries a **source**: `MANUFACTURER_MANUAL` (manual title, edition, page) or
  `VERIFIED_TECHNICIAN` (which verified technician checked it). The source note is required by the
  API, the admin form and the Excel import.
- Status is `DRAFT` or `REVIEWED`. **Only `REVIEWED` codes are public** (pages, search, sitemap, app).
  Marking a code reviewed records who and when (`reviewedById`, `reviewedAt`).
- Editing the content of a reviewed code (meaning, causes, steps, related parts, source, code, model)
  sends it **back to draft**: it disappears from the site until it is reviewed again.
- Reviewed codes cannot be deleted (unpublish first). The Excel import never touches a reviewed code.
- **Never generate or "fill in" code meanings with AI**, and never paste tables found online. The
  repo ships no codes at all; test fixtures are deliberately fake (`TEST-BRAND`, `X-00`).

## Data (migration `20261209950000_fault_codes`, additive)

| Model | Notes |
| --- | --- |
| `FaultCodeBrand` | `slug` (unique), `name`, `nameAr`, `kind` CONTROL / INVERTER. Slugs `search` and `paths` are reserved. |
| `FaultCodeModel` | `brandId`, `slug` (unique per brand; the version is part of it), `name`, `version`. |
| `FaultCode` | `code` (upper-case, as on the display), `codeSlug` (URL), meaning ar/en, `causes*` / `checkSteps*` (JSON string arrays), `relatedItemIds` / `relatedCategoryIds` (catalog ids), `sourceType`, `sourceNote` (required), `sourceUrl`, `status`, reviewer and editor ids. Unique per (model, code) and (model, codeSlug). |

Brands and models can only be deleted when empty (FK `RESTRICT`).

## API

Public (no login, reviewed only) — `backend/src/fault-codes/fault-codes.controller.ts`:

- `GET /public/fault-codes` — brands and models that have reviewed codes, with counts
- `GET /public/fault-codes/search?q=` — by code, model, brand or meaning (max 20; throttled)
- `GET /public/fault-codes/paths` — every public path (sitemap)
- `GET /public/fault-codes/:brand`, `/:brand/:model`, `/:brand/:model/:code`

Admin (`ADMIN` role) — `/admin/fault-codes/...`: brands and models CRUD; `codes` list (filters:
status, brand, model, q; `drafts` = review-queue size), get, create (always draft), update, delete
(drafts only), `codes/:id/review`, `codes/:id/unpublish`; `import/template` (xlsx) and
`POST import?dryRun=true|false` (multipart `file`).

## Excel import

Columns (row 1 is the header; the template has one fake example row and a help sheet):
`brand, brand_kind, model, version, code, meaning_ar, meaning_en, causes_ar, causes_en,
check_steps_ar, check_steps_en, related_item_slugs, related_category_slugs, source_type,
source_note, source_url`. Lists split on new lines or `;`. Brands and models that do not exist are
created. Every imported code is a **draft**. Up to 2000 codes per file; the workbook limits of
`excel.service.ts` (size, zip bomb, rows) apply.

`dryRun=true` returns a per-row report (`CREATE`, `UPDATE` of an existing draft, `SKIP_REVIEWED`,
`ERROR` with problem codes) and writes nothing; the admin then commits the same file.

## Surfaces

- **Admin** `/dashboard/fault-codes` (nav: المحتوى → أكواد الأعطال): review queue, all codes, brands
  and models, Excel import with preview.
- **Website**: `/fault-codes` (search + brands), `/fault-codes/<brand>`, `/fault-codes/<brand>/<model>`,
  `/fault-codes/<brand>/<model>/<code>`. Server-rendered, 5-minute revalidation, canonical,
  hreflang ar / en / x-default (English is the same page with `?lang=en`, rendered in English),
  FAQPage + HowTo + BreadcrumbList JSON-LD, sitemap entries (none while the library is empty),
  `noindex` for search results and for the empty library. Links to the guides and the article.
- **«اطلب القطعة»** opens `/market?from=fault&title=…&brand=…&categoryId=…&note=…`
  (`frontend-client/lib/fault-codes/request.ts`): the part (first related item or category, else
  "part for <board>"), the board brand, and a note naming the model, version and code. Each related
  part also has its own button. Everything stays editable in the form.
- **Customer app**: «دليل الصيانة» → «أكواد الأعطال» (`app/fault-codes/index.tsx`, search) → code
  screen (`app/fault-codes/[brand]/[model]/[code].tsx`) with the same button, opening
  `/request/new` with `from=fault`.

## Loading the first codes

1. Admin → أكواد الأعطال → الماركات والطرازات: add the brand and the exact model/version.
2. Add codes one by one, or download the template, fill it **from the manufacturer's manual** (or
   with a verified technician), preview, then save. Everything lands in the review queue.
3. A second person checks each draft against the source and presses «تمت المراجعة». Only then the
   page, the sitemap entry and the app result appear.
