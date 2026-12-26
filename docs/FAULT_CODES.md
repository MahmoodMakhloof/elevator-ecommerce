# Fault-code library (growth item 3)

An SEO library of elevator **control-board and inverter fault codes**. It brings in technicians who
search for a code, and every code page has «اطلب القطعة», which opens an open-market part request.

A technician in front of a card often sees a **shape on a seven-segment display, not a number**. So the
library is read the way the card is: press the bars that are lit, and the meaning appears beside them.
Number, words and groups work too.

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
- **Never generate or "fill in" code meanings with AI**, and never paste tables found online. A code
  without causes or steps stays without them; the page links to reviewed maintenance guides instead.
  Test fixtures are deliberately fake (`TEST-BRAND`, `X-00`).
- The meaning of a code is the catalogue's. Causes and check steps use only what the catalogue says about the
  code's inputs, settings and monitoring; Montra puts them in order, and the source note says so.
- The repo ships four cards (below), each from a catalogue the owner supplied. Any other card is added the
  same way («Adding a card»), or from the admin panel.

## The first card: KAS (migration `20261224200500_kas_fault_codes`)

26 codes and notices of the KAS (كاس) control cards, from the poster «التنبيهات والأعطال» of their maker,
Egytronix, which the owner supplied on 2026-12-24 and asked to publish. Meanings are the poster's own
words with their spelling corrected. The bars were read by measuring each drawing on the poster (25 of
the 26; code 02 is a floor number that appears and disappears, so it has a note instead of bars), and
`backend/src/fault-codes/kas-codes.spec.ts` keeps every shape, meaning and guide as loaded. The poster
does not say which KAS models it covers: if some differ, add them as models of their own.

## The cards of 2026-12-25 (`backend/fault-cards/*.json`)

| Card | Codes | Source | Notes |
| --- | --- | --- | --- |
| KAS 2020 (كارت كاس 2020) | 26, 25 shapes | Egytronix catalogue «كارت كاس 2020» | Same shapes as the poster; **13, 15 and 24 mean something else**, so it is a model of its own. |
| Vega VEG2000 (فيجا) | 55 | VEG2000 manual, V4.3.115K | `0-31` is one code: the floor where the lift did not start. A search for «5» finds it (`codeCovers`, `inRun`). |
| ArtroNIC Sahab (كارت حسين) | 8 | Sahab catalogue, p. 23 | Known in the market as «حسين». The screen text is the display note. |

**Card sheets** («بطاقة الكارت», `packages/fault-reader/cards.ts`): inputs, reading and clearing the log, and the
settings the codes speak of, under the codes on the site and in both apps. No passwords.

## Codes and guides

The code page is in the order a technician works in: the meaning and what to ask for, «مكانه في المصعد» (the part the
code names, marked on the lift, from `guideSlugs` and `packages/guides/places.ts`; it opens the part's lesson on its
faults), causes, steps, then the other guides, the parts, the source, the neighbouring codes, and all the card's codes
folded. The app's page has the same order.

Migration `20261226050000_fault_code_guides` points 20 codes at better guides (the hydraulic lift, the pit, the safety
chain). It changes only guide links that are still as they were shipped.

Each code names up to 4 guides, and each guide lists the codes that lead to it, card by card
(`GET /public/fault-codes/by-guide/:slug`). A code whose catalogue gives no steps shows the order of checks of its
first guide, named as such. The order of checks («ترتيب الفحص للفني») and the visit checklist are
`packages/guides/tech.ts`; the guide screens are shared by both apps (`mobile/packages/core/src/guides`).

## Data (migrations `20261209950000_fault_codes` and `20261224200000_fault_code_display`, additive)

| Model | Notes |
| --- | --- |
| `FaultCodeBrand` | `slug` (unique), `name`, `nameAr`, `kind` CONTROL / INVERTER. Slugs `search`, `paths` and `by-guide` are reserved. |
| `FaultCodeModel` | `brandId`, `slug` (unique per brand; the version is part of it), `name`, `nameAr` (the card as people call it, «كارت كاس»), `version`. |
| `FaultCode` | `code` (upper-case, as on the display), `codeSlug` (URL), meaning ar/en, `causes*` / `checkSteps*` (JSON string arrays), `relatedItemIds` / `relatedCategoryIds` (catalog ids), `segments`, `displayNoteAr/En`, `topic`, `guideSlugs` (below), `sourceType`, `sourceNote` (required), `sourceUrl`, `status`, reviewer and editor ids. Unique per (model, code) and (model, codeSlug). |

Brands and models can only be deleted when empty (FK `RESTRICT`).

What the display shows:

- `segments`: the lit bars as letters in order, e.g. `ABF`. A top, B and C right (upper, lower), D bottom,
  E and F left (lower, upper), G middle. Empty when the display writes the code itself (`E21`).
- `displayNoteAr/En`: what happens when it is not a fixed shape («رقم الدور يظهر ويختفي»).
- `topic`: `SAFETY`, `TRAVEL`, `POWER`, `NOTICE` or `LINK`; the groups above the list.
- `guideSlugs`: up to 4 reviewed maintenance guides (`packages/guides`) on the part the code names. They
  are general guides, not the maker's procedure for the code.

## API

Public (no login, reviewed only) — `backend/src/fault-codes/fault-codes.controller.ts`:

- `GET /public/fault-codes` — brands and models that have reviewed codes, with counts
  (every code below comes with `segments`, `displayNote*` and `topic`; the code page adds `guides` and `siblings`)
- `GET /public/fault-codes/search?q=` — by code, model, brand or meaning (max 20; throttled). Every word must
  match («كاس 16»); words around a code («كود», «عطل», «كارت») are dropped, and «E 35» also reads as `E35`
- `GET /public/fault-codes/paths` — every public path (sitemap)
- `GET /public/fault-codes/:brand`, `/:brand/:model`, `/:brand/:model/:code`

Admin (`ADMIN` role) — `/admin/fault-codes/...`: `options` (groups and guides for the form); brands and models CRUD; `codes` list (filters:
status, brand, model, q; `drafts` = review-queue size), get, create (always draft), update, delete
(drafts only), `codes/:id/review`, `codes/:id/unpublish`; `import/template` (xlsx) and
`POST import?dryRun=true|false` (multipart `file`).

## Excel import

Columns (row 1 is the header; the template has one fake example row and a help sheet):
`brand, brand_kind, model, version, code, meaning_ar, meaning_en, causes_ar, causes_en,
check_steps_ar, check_steps_en, related_item_slugs, related_category_slugs, source_type,
source_note, source_url, model_ar, segments, display_note_ar, display_note_en, topic, guide_slugs`
(the last six are optional, so older files still import). Lists split on new lines or `;`. Brands and models that do not exist are
created. Every imported code is a **draft**. Up to 2000 codes per file; the workbook limits of
`excel.service.ts` (size, zip bomb, rows) apply.

`dryRun=true` returns a per-row report (`CREATE`, `UPDATE` of an existing draft, `SKIP_REVIEWED`,
`ERROR` with problem codes) and writes nothing; the admin then commits the same file.

## Surfaces

- **Reading the display** is one module for every surface: `packages/fault-reader/reader.ts` (the bars and
  their touch areas, which codes a shape can be, the closest shapes, the search), copied by
  `scripts/sync-shared.mjs` to the site, the admin and the apps' core. The site and the admin also share the
  drawing (`packages/fault-reader/SegmentDisplay.tsx`). Every bar has a touch area of at least 44 px.
- **Admin** `/dashboard/fault-codes` (nav: محتوى الموقع → أكواد الأعطال): review queue, all codes, brands
  and models, Excel import with preview. A code's shape is drawn by pressing the bars.
- **Website**: `/fault-codes` opens the card with the most shapes (`components/fault-codes/FaultReader.tsx`:
  the display, the codes that share the pressed bars, the list with search and groups), with the other
  cards above it when there are more; `/fault-codes/<brand>`, `/fault-codes/<brand>/<model>`,
  `/fault-codes/<brand>/<model>/<code>` (shape, meaning, guides, parts, source, previous / next, share).
  «لم تجد الكود؟» sends a missing code to the team on WhatsApp. The parts search (`/items?search=`, and the
  app's) shows the code above the products when the text looks like one («كود 16», `E21`) or no product
  matches. Server-rendered, 5-minute revalidation, canonical,
  hreflang ar / en / x-default (English is the same page with `?lang=en`, rendered in English),
  FAQPage + HowTo + BreadcrumbList JSON-LD, sitemap entries (none while the library is empty),
  `noindex` for search results and for the empty library. Links to the guides and the article.
- **«اطلب القطعة»** opens `/market?from=fault&title=…&brand=…&categoryId=…&note=…`
  (`frontend-client/lib/fault-codes/request.ts`): the part (first related item or category, else
  "part for <board>"), the board brand, and a note naming the model, version and code. Each related
  part also has its own button. Everything stays editable in the form.
- **Both apps** (`mobile/packages/core/src/faults`): the same reader, list and code page. In the customer
  app (home, «دليل الصيانة», the parts search) the code page has «اطلب القطعة», opening `/request/new` with
  `from=fault`, and «اطلب فنيًا». In the business app (حسابي → أكواد الأعطال) a trader reads what the code a
  customer sent means; it has no request buttons, and the guides open in the app.
- **Assistant** (site, apps, WhatsApp): `backend/src/chat/agent/fault-request.ts` finds the code in a message
  («كارت كاس كود 16», «fault OC», «رقم الدور بيظهر ويختفي», or the card named after «كارتك نوعه إيه؟»). When the
  message is only about the code, `fault-reply.ts` answers with the library's own words and its page, with no
  model call: another card, or a code that is not there, gets «مش في مكتبتنا», never a meaning. A longer message
  goes to the model, and its answer reaches the customer only if it carries the library's meaning (or says there
  is none); causes and fixes it adds are taken out. The model's own lookups (tool `find_fault_code`) go by the
  customer's words for the card's name.

## Adding a card

1. Admin → أكواد الأعطال → الماركات والطرازات: add the brand and the exact model/version, with the name
   technicians use for the card in Arabic.
2. Add codes one by one (press the lit bars, or leave them off when the display writes the code), or download the template, fill it **from the manufacturer's manual** (or
   with a verified technician), preview, then save. Everything lands in the review queue.
3. A second person checks each draft against the source and presses «تمت المراجعة». Only then the
   page, the sitemap entry and the app result appear.

**From a catalogue the owner sends** (the usual way): write `backend/fault-cards/<card>.json` (copy one that is
there), run `node scripts/fault-card-migration.mjs` to get its migration, add its sheet to
`packages/fault-reader/cards.ts`, then `node scripts/sync-shared.mjs`. `fault-cards.spec.ts` checks every rule of
this page for the new file. A migration that has run is never edited: correct a published code in the admin panel.
