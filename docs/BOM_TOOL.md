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
| `POST /projects/bom/export-excel` | public, 10/min | Guest export. Body `{ name?, lang?: 'ar'\|'en', lines: [{ productRole \| name, itemName?, category?, quantity, unit?, specs?, requiredAttributes? }] }` (1–500 lines) → `.xlsx`. |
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
  guest tool (specs → preview → local edit in `localStorage` `montra.bomTool.guest` → Excel / tender after
  sign-in). `/projects/new` saves a project (signed in). Linked from the header «الخدمات» menu, the mobile drawer,
  the footer and the home «اعرف سعر أسانسيرك» card (which no longer promises a Montra quote).
- **Admin**: `projects/[id]/offers` is read-only history (regenerate/publish hidden behind
  `MANAGED_AWARDING_RETIRED`). BOM patterns/coverage are unchanged.
- **Trader web / business app**: project screens are order history; copy updated.
- **Customer app**: `project/[id]` = the tool (edit, Excel via share sheet, convert to tender);
  `project/[id]/offers` = earlier quotation + orders, read-only. Guest preview is not in the app
  (the projects area needs sign-in there).
