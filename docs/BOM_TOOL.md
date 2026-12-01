# BOM tool (أداة قوائم المواد) — free, spec → BOM → Excel / tender

Owner decision 2026-11-30 (services plan, section C). Projects are no longer a
Montra-managed RFQ: they are a **free** tool, like Cabin Studio. The customer
enters building/elevator specs, gets a bill of materials from the admin's BOM
patterns (`backend/src/projects/bom/*`, unchanged), edits the lines, exports
them to Excel, or turns them into a tender (مناقصة, `backend/src/tenders`).
Excel *import* with column mapping/catalog matching was dropped (owner update
18:40): tenders take any attachment in any template.

## Backend (`backend/src/projects`)

| Route | Auth | What |
| --- | --- | --- |
| `POST /projects/bom/preview` | public, 20/min | Guest preview. Body = `CreateProjectDto` (same as `POST /projects`). Returns `{ lines: [{ key, category, productRole, quantity, unit, requiredAttributes, itemId, item: { id, name, nameAr, image, category } \| null }] }`. Nothing is saved. |
| `POST /projects/bom/export-excel[?format=base64]` | public, 10/min | Guest export. Body `{ name?, lang?: 'ar'\|'en', lines: [{ itemId?, productRole \| name, itemName?, category?, quantity, unit?, specs?, requiredAttributes? }] }` (1–500 lines) → `.xlsx` (with the «تقديري» columns), or `{ filename, mime, size, base64 }` with `format=base64` (app share sheet). |
| `POST /projects/bom/estimate` | public, 20/min | «تقديري» of guest lines. Body `{ lines: [{ key, itemId?, quantity }] }` (≤ 500) → `BomEstimate` (below). |
| `GET /projects/:id/bom-estimate` | owner, 30/min | Same for the saved BOM; `lines[].key` = bom item id, `itemId` = RAW catalog id (as in the tender hand-over), so the client can fill the cart. |
| `GET /projects/:id/bom.xlsx?lang=` | owner | The saved project's BOM as `.xlsx` (web download). |
| `GET /projects/:id/bom-export?lang=` | owner | Same sheet as `{ filename, mime, size, base64 }` (mobile share sheet). |
| `POST /projects/:id/tender-prefill` | owner, 10/min | Body `{ includeLines?: boolean = true, lang? }` → `TenderPrefill` (below). |
| `POST /projects`, `GET/PATCH/DELETE /projects/:id`, `POST/PUT/DELETE /projects/:id/bom-items…` | owner | Unchanged: save a project, edit lines. |
| `POST /projects/:id/confirm-bom` | owner | Now only stamps `bomConfirmedAt`; the project stays `DRAFT` (no admin queue, no offers). The UIs no longer use it. |

Sheet (`excel.service.ts` → `buildBomWorkbook`): sheet 1 «قائمة المواد»/«BOM»
with `# · line · item · category · qty · unit · specs · unit price · total ·
notes` (price columns empty for bidders to fill), sheet 2 with the project and
spec summary; RTL view in Arabic. Every user-supplied text cell goes through
`sanitizeSheetText` (leading `= + - @ \t \r` → prefixed with `'`), no formula
is ever written, and an export is capped at 500 lines.

### Estimated cost («تقديري», `bom-tool/bom-estimate.ts`)

```ts
BomEstimate = {
  lines: [{ key, itemId: string|null, source: 'CATALOG'|'NONE', unitPrice: number|null, total: number|null, inStock: boolean }],
  summary: { currency: 'EGP', subtotal, low, high, spread: 0.1, pricedLines, unpricedLines, totalLines, marketHistory: 'UNAVAILABLE' }
}
```

- Per line: matched catalog item → the pricing engine's **regular public customer price** (`getItemPrice(itemId)` without a
  client: no pro discount, never a supplier price) × quantity; `inStock` = store stock ≥ quantity. No match / not purchasable → `NONE` («غير متاح»).
- Open-market offer history is **not** used: the open-market module has no public or admin-safe price aggregate (offers are
  private to their request's customer). `marketHistory: 'UNAVAILABLE'` says so; a future aggregate (e.g. a median per
  category/part, owned by the open-market module) can fill `NONE` lines without changing the contract.
- Total range = priced subtotal ± `ESTIMATE_SPREAD` (10 %, rounded to whole units); unpriced lines are excluded and counted.
- Excel: exports add two columns after the bidder columns — «سعر الوحدة (تقديري)», «الإجمالي (تقديري)» («غير متاح» when
  missing) — and a «التكلفة التقديرية» row + note on the project sheet (`BomSheetMeta.estimate`). The sheet attached to a
  **tender** is built without them (`exportProject(…, { withEstimate: false })`): bidders price from scratch.

### The four outputs (result screen, web + app)

| Output | Cost | How |
| --- | --- | --- |
| تصدير إلى Excel | free | as above (web download; app share sheet; guests too). |
| اشترِ البنود المتوفرة من المتجر | store prices | Lines with `source: CATALOG` go to the cart in one action (whole units, `ceil`), via `GET /items/:id` → web `useCartStore.addItem` / app `useCart.add`. Hidden behind the store-country check (`useStoreAvailability`); unmatched / unpriced / vanished lines (and short-stock lines, added but flagged) are listed under the action. |
| اطلب عروض أسعار للبنود | free | All lines or the picked ones → an open-market multi-line request draft: line 1 = title, the rest `PART` lines, ≤ 30 (`MAX_LINES`), extra lines dropped with a notice. Opens the **existing** form pre-filled by writing its own draft: web sessionStorage `montra.market.draft` then `/market` (`stashMarketDraft`); app `MarketKeys.draft` then `/request/new` (`seedMarketDraft`). Asks before replacing an unsent draft. The customer picks the delivery country and sends (sign-in asked there). |
| حوّلها إلى مناقصة | creation fee may apply | unchanged (below). |

Pure logic: web `lib/projects/bom-tool.ts` (`planStoreLines`, `toMarketRequest`; spec `bom-tool.test.ts`), app
`features/projects/project/bomOutputs.ts` (same functions; the app line has no unit field, so the unit leads the notes),
backend `bom-estimate.ts` (spec in `bom-tool.spec.ts`).

Tender lines use **raw catalog item ids** (`bom-tool/bom-lines.ts`
`toTenderItems`): the pre-award masking in `project-privacy.ts` existed to
protect Montra's awarding and still applies to `GET /projects/:id`, but there
is nothing left to protect once the customer takes the BOM to a tender.

### Montra-managed awarding is retired (410)

`projects/managed-awarding.ts` — `410 Gone`, body `{ statusCode: 410, code: 'PROJECT_AWARDING_RETIRED', message }`:

- `POST /projects/:id/quote/accept`, `POST /projects/:id/quote/reject`, `POST /projects/:id/accept-offer`
- `POST /projects/:id/generate-offers` (admin)
- `POST /admin/projects/:id/quote` (admin publish) — via `ProjectQuotesService.publish`
- service level too: `OffersService.generateOffers`, `ProjectQuotesService.publish/reject`, `ProjectsService.acceptOffer`.

Still readable (history): `GET /projects/:id` (incl. project orders), `GET /projects/:id/quote`,
`GET /projects/:id/orders`, `GET /projects/:id/offers` + `GET /admin/projects/:id/offers` (admin),
trader `GET /traders/projects/my-projects[/:id]`, and `/trader/project-orders/*` — the trader can still
fulfil project orders that already exist. No table was dropped. Legacy specs re-enable the old path with
`__setManagedAwardingRetiredForTests(false)`.

Push routing: a notification with `projectId` + `quoteId` now maps to `screen: 'project'` (was
`project-quote`); both apps still map a legacy `project-quote` push to the project screen.

## Tender hand-over (contract with the tenders module)

`TenderPrefill` (`POST /projects/:id/tender-prefill`):

```ts
{
  sourceProjectId: string,
  title: string,                 // project name (≤150)
  description: string,           // project description, or a generated supply sentence with the PRJ- reference
  services: ['SUPPLY'],          // the user may add INSTALLATION etc. in the form
  items: [{ itemId?, name, specs?, quantity, unit? }],   // [] when includeLines=false; unit = PCS|SET|M|KG
  attachments: [{ url, name, size, mime }],              // the BOM .xlsx, see below
  bomExcel: { downloadPath, name, mime }                 // always: authenticated download of the same sheet
}
```

The sheet is stored through the tenders module, `TenderFilesService.storeBuffer(userId, buffer, name)`
(private `tenders/<file>`, the user's daily upload quota, attachable only by its uploader), so
`attachments[0]` is a regular tender file: `{ id, url: '/api/v1/tender-files/<file>', name, size, mime }`,
ready for `POST /tenders`. If storing fails, `attachments` is `[]` and the form may fetch
`bomExcel.downloadPath` and upload it through `POST /tender-files` itself. Each prefill call stores a new
file (throttled 10/min); unattached files are the tenders module's to sweep.

Routes that open the tender form pre-filled:

| Client | Route | Source of the pre-fill |
| --- | --- | --- |
| web (`frontend-client`) | `/tenders/new?fromProject=<projectId>` | `apiClient.getTenderPrefill(projectId)` |
| web | `/tenders/new?fromDraft=<token>` | `readTenderDraft(token)` from `lib/projects/bom-tool.ts` (sessionStorage `montra.tenderDraft.<token>`, read once). Used by the guest tool; no `sourceProjectId`/attachments. Guests go through `/login?redirect=…` first. |
| customer app | `/tender/new?fromProject=<projectId>` | `projectsApi.tenderPrefill(projectId)` |
| customer app | `/tender/new?fromDraft=<token>` | `takeTenderDraft(token)` from `apps/customer/src/features/projects/project/tenderHandoff.ts` (in memory, read once) |

`POST /tenders` then receives `{ title, description, services, countryCode, regionId?, deadline, attachments?, items?, sourceProjectId? }`.

## Clients

- **Web**: `/projects/[id]` = the tool for a saved project (edit lines, «تصدير إلى Excel», «حوّلها لمناقصة»;
  lifecycle, earlier quotation and orders only for projects awarded before the change). `/projects/tool` =
  guest tool (specs → preview → local edit in `localStorage` `montra.bomTool.guest`, lines keep the public catalog
  `itemId` → estimate + the four outputs; tender after sign-in). `/projects/new` saves a project (signed in). Linked from the header «الخدمات» menu, the mobile drawer,
  the footer and the home «اعرف سعر أسانسيرك» card (which no longer promises a Montra quote).
- **Admin**: `projects/[id]/offers` is read-only history (regenerate/publish hidden behind
  `MANAGED_AWARDING_RETIRED`). BOM patterns/coverage are unchanged.
- **Trader web / business app**: project screens are order history; copy updated.
- **Customer app**: `project/[id]` = the tool (edit, per-line estimate, the four outputs);
  `project/[id]/offers` = earlier quotation + orders, read-only. `project/tool` = guest tool (same three spec steps →
  `POST /projects/bom/preview` → lines on the device, chunked SecureStore key `montra.bomTool.guest` → edit quantities /
  remove → estimate + outputs). Sign-in only for «احفظها مشروعًا» (POST /projects with the same specs; the BOM is
  regenerated, local edits are not carried) and «حوّلها إلى مناقصة» (`?fromDraft=`). The Projects tab's «مشروع جديد» opens
  `project/tool` for guests, and `project/new` offers it under its sign-in prompt.
