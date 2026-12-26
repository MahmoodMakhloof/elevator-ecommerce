# دليل الصيانة / The maintenance guide

A reference for the technician, built on one idea: **understand the part, then you can work out its fault.**
Every part has its own 3D model that can be turned, taken apart and run, on the website and in both apps.
An owner or a rider finds what they need first, wherever they arrive.

## What a guide is

34 guides, four kinds. All of it is repo content (`packages/guides`), copied by `scripts/sync-shared.mjs` to the site
(`frontend-client/content/guides`) and the apps (`mobile/packages/core/src/guides/content`). No database, no admin.

| Kind | What it opens with | Where it is written |
| --- | --- | --- |
| A part (25) | Its lesson: كيف يعمل / الأجزاء / الأعطال / الفحص / اختبر نفسك, all on the part's model | `lessons/{machine,panel,shaft}.ts` |
| A complaint (5) | One question at a time on the whole lift, each with how to check it and why it is asked | `trees.ts` |
| The safety chain | Its own lesson, and a drill: find the open contact with the fewest measurements | `lessons/safety.ts`, `chain.ts` |
| The maintenance visit, and the owners' two pages | The visit walked place by place on the lift; plain text for the owners | `tech.ts`, `*.data.ts` |

Under each: the owner's part, the fault codes that lead here, questions, the long explanation, the sources (folded,
but in the page's HTML). On a complaint the owner's part comes first and open; the entrapment guide starts with what a
trapped rider does (`hub.ts`, `TRAPPED_NOW`).

`places.ts` is the map of the lift: which part is where (`GUIDE_PLACES`), what a tapped piece belongs to (`partAt`), the
reading order (`PART_ORDER`), where each check of the visit happens (`VISIT_PLACES`). The hub, the fault codes' «مكانه في
المصعد» card and «السابق / التالي» all read it.

### Rules for the text

- Teach the reason. A fault says what is seen, why it happens, and how to be sure of it; a question's answer explains itself.
- Simple standard Arabic, market names where the trade uses them (الكالون، الكامة، الفاز سيكونز), Latin digits, no emoji.
- Never bridge a safety contact, never tell an owner to open, reset or move anything (`quick.test.ts`, `lessons.test.ts` check).
- Standards are quoted as facts in our own words, with the source in the guide's list. No pages, drawings or tables copied.
- The maker's manual always comes first, and the page says so.

## The 3D models (`tools/guide-models`)

Drawn in code for Montra (Blender as a Python module), so they are ours to publish. See the README there to build them.
Each model gives:

| File | Used for |
| --- | --- |
| `public/models/guides/<key>.glb`, `-ao.webp`, `.json` | the live model: mesh, soft shading, parts, movements, camera |
| `public/images/guides/3d/<key>.webp`, `-parts.webp`, `-m.webp`, `-s.webp` | the first picture, taken apart, each at a phone's size (`-m`), and the small one in lists |
| `public/images/guides/og/<key>.jpg` | the picture a shared link shows (`cards.py`) |
| `packages/guides/views.ts` | the files' version, and where each part's number sits on the pictures |

The page shows the picture at once with its numbers, and the live model takes its place when it is on screen and ready
(`lib/guide3d/viewer.ts`). Without WebGL, or on a slow line, the pictures stay and everything still reads.

The model prepares in short steps and waits for the graphics chip without holding the page (`settled`, `pause`), so a tap or
a scroll in the meantime is answered. Which numbers are hidden behind something is asked of `lib/guide3d/occluder.ts`, not of
three's raycast: that one costs a phone more than the drawing. Numbers on pieces that touch step aside for each other
(`packages/guides/apart.ts`), on the picture, on the model and in the apps.
The files carry their version (`?v=`) and are cached for a year (`next.config.ts`).

**Adding a part:** write `tools/guide-models/parts/<name>.py`; build it; write its lesson (the item keys are the model's
part names); place it in `places.ts`; `node scripts/sync-shared.mjs`; `python3 tools/guide-models/cards.py`;
`npx tsx scripts/generate-chatbot-kb.ts` (the assistant and the fault codes know the guide from that file).
`frontend-client/content/guides/lessons.test.ts` checks that every piece, movement and moment named in the text is in the model.

## The website

`/guides` (search, the lift as a map, complaints, tools, owners) and `/guides/<slug>` (`components/guides`): `lift/` holds
what happens on the whole lift, `lesson/` the parts' tabs, `stage/` the model and its controls. Tabs are links (`#faults`), so
a fault code opens the right one. Structured data: `TechArticle` with the 3D model, `FAQPage`, `BreadcrumbList`; the
sitemap lists each part's two pictures.

**From the store:** a product whose part is taught carries a card to its lesson (`PartGuideCard`, site and customer app).
`packages/guides/store.ts` says which: by the product's first words («كونتاكتور…», «كالون…»), then by its shelf. A shelf's own
page carries the same card.

**To the store:** every fault, every end of a complaint and every fault code shows the parts that mend it, with the store's own
products, or a request to the traders for what it does not list (`buy.ts`). A place of the lift leads to its spare parts. The
catalogue itself is divided by the same places: `docs/CATALOGUE.md`.

## On the home screens

Every role meets the guide on its home, in one block worded for it (`HomeGuide` in the apps, `GuideSection` on the site,
`GuideCard` on the traders' site): an owner starts from what he sees, a technician or a company from the lift itself, a
trader or a factory from what a part does. `HOME_PARTS` (`packages/guides/hub.ts`) are the parts it shows.

## The apps

Both apps show the same screens (`mobile/packages/core/src/guides`): everything that is read is native; only the model is
the website's page `/guides/3d/<key>` in a WebView. They talk in small messages, described once on each side:
`frontend-client/components/guides/stage/app-stage.ts` and `mobile/packages/core/src/guides/stage/protocol.ts`. **Change
both together**, and keep the old messages working: installed apps update later than the site.

The hub has one bar (`HubBar`: back, the three ways in, a search that takes their place) and opens on the parts. The lift
stands in the same list as its parts: a finger moving up or down scrolls, one moving sideways turns the lift (`free`
false in the protocol), and full screen gives the lift every drag. A lesson keeps its model in place while its tabs move.

The WebView is handed in by each app (`GuideNav.webView`). An install from before it was built in gets `null`, keeps the
pictures with their numbers, and a button opens the live model in the browser. The customer app also shows the parts for a
fault (`BuyParts`), and asks for a part or a technician from a guide; the business app has none of these.
