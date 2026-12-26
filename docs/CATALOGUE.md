# كتالوج مونترا / The catalogue by part

The store is divided the way a lift is: seven places, and under each the parts that sit in it (44 shelves). It is the same
map the maintenance guide teaches (`docs/MAINTENANCE_GUIDE.md`), so a technician who finds a fault is one tap from the part.

| Place | Slug | Its shelves |
| --- | --- | --- |
| غرفة الماكينة | `machines-and-traction` | geared-machines, gearless-machines, sheaves-and-pulleys, steel-wire-ropes, rope-attachments, governors-and-safety-gear, oils-and-lubricants |
| لوحة التحكم | `control-systems` | control-panels, control-cards, inverters-and-drives, contactors, circuit-breakers, overload-relays, relays, phase-protection, transformers-and-bridges, emergency-rescue-devices, batteries-and-chargers |
| الأبواب | `doors` | semi-automatic-doors, automatic-doors, folding-doors, door-locks, door-cams, door-closers, photocells-and-light-curtains, door-parts |
| الكابينة والطلبات | `cabins-and-fixtures` | car-operating-panels, hall-call-stations, push-buttons-and-indicators, access-control, cabin-accessories |
| البئر والحفرة | `rails-and-frame` | guide-rails, rail-brackets-and-fishplates, guide-shoes-and-liners, counterweight-parts, limit-switches, magnetic-switches, buffers-and-pit |
| الكابلات والتركيب | `cables-and-wiring` | travelling-cables, wires-and-rolls, terminals-and-trunking, bolts-beams-and-fixings |
| مصاعد كاملة | `complete-lifts` | home-lifts, hydraulic-units |

Two levels only: a place groups, a shelf holds products.

## Where it is written

| What | Where |
| --- | --- |
| The rows in the database: names, order, pictures, and which product went where | `backend/prisma/migrations/20261226120000_catalogue_by_part/migration.sql` |
| The same, for a database loaded later from the workbook | `backend/prisma/catalogue-by-part.ts`, called at the end of `seed-catalog.ts` |
| Which place of the guide and which lesson each shelf belongs to | `packages/guides/shelves.ts` (`STORE_PLACES`, `PLACE_SHELF`) |
| What to buy for a fault | `packages/guides/buy.ts` (`WANTS`), named by each fault (`buy` in the lessons and `trees.ts`) |
| The text of each category page | `frontend-client/content/categories/*.data.ts` |
| Old addresses and where they lead | `frontend-client/content/categories/moved.ts` (a permanent redirect) |
| The pictures | `frontend-client/public/images/categories/<slug>.webp` and a small `-s` twin, drawn by `tools/guide-models/shelves.py` |

`frontend-client/content/categories/shelves.test.ts` holds all of them together: a shelf added in one place and forgotten in
another fails the test. After the migration the admin can still rename a shelf, replace its picture or move a product from
the dashboard; the page's text and the lesson follow the slug.

The migration deletes nothing. A shelf that still holds the same goods kept its row, so requests, traders' interests,
materials patterns and fault codes point at it as before. Every product that changed shelf has a line in `activity_logs`
(`category_changed`, `by: catalogue_by_part`) with both shelves. A trader's interest followed the goods he sells.

**Adding a shelf:** a migration for the row (name, place, order, picture address), `STORE_PLACES`, a text file, a scene in
`tools/guide-models/shelves/`, its line in `pictures.json`, `python3 tools/guide-models/shelves.py <slug>`,
`node scripts/sync-shared.mjs`.

## Parts for a fault

A fault names up to three parts (`buy: ['cam', 'bridge']`). Each is a shelf, or a shelf with words the product's name must
have («حساس» on `magnetic-switches`), or a name alone for what the store does not list (تيل فرامل): that one opens a request to
the traders instead. The products come from

```
GET /client/items/parts?want=door-cams,governors-and-safety-gear~سويتش&per=4
```

which answers in the order asked, `null` for a part it has nothing of (`backend/src/client-items/wanted-parts.ts`; sixteen at a
time). A page asks once for all the parts it names. Where they show, on the site and in the customer app: under each fault of a
lesson, at the end of a complaint's questions, at the foot of a part's guide, and on a fault code's page (the shelves its card
names first, then what its guides name: `codeBuy`). A trader's app has no shop, so there the guide only teaches.

The words with them are part of the feature: the row says to be sure of the fault first and to match the model with the old
part. Two faults name nothing on purpose, because nothing is bought for them (`buy.test.ts`).
