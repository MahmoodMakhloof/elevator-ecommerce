# Lift prices — the price list behind the calculator

One list, written by the owner on the admin's **أسعار المصاعد** page (`/dashboard/lift-prices`), prices the calculator on the
site and in the app, the price tables on `/elevator-price/*`, the two price articles and the figures in their search titles.

## What is written

| On the page | In the list | Meaning |
|---|---|---|
| سعر المصعد كاملًا | `packages.<tier>.prices.<kg>` | The lift supplied and installed in a building of **five floors above the ground floor** (six stops). Blank: not offered |
| كل دور زيادة | `packages.<tier>.perFloor` | One floor more, or one less |
| ماذا تشمل كل فئة؟ | `packages.<tier>.doors`, `.machine` | The doors and the machine the package's price is for |
| إذا غيّر العميل الأبواب أو الماكينة | `automaticDoors.cabin`, `.perStop`, `gearless` | What automatic doors add (the cabin's, and each stop's) and what a gearless machine adds; taken off where a package has them and the customer does not want them |
| الصيانة الشهرية | `packages.<tier>.maintenance.<band>` | A month of maintenance: up to 5 stops, 6–10, 11 or more |
| حدود العرض | `maxFloors`, `gearedMaxFloors`, `spreadPercent` | How high each cabin goes; above which floor every package gets a gearless machine; how far above the price the shown range ends |

What the list does not price is said to need a quotation, on every surface. Nothing is estimated in its place.

A price = the package's price for the cabin + (floors − 5) × its floor price ± the doors' and the machine's difference, shown
from that figure to `spreadPercent` above it, rounded outward to a thousand.

## Helping the owner

- **ما يراه العميل** redraws the customer's table with every digit, before anything is saved.
- **عندك عرض سعر حقيقي؟** compares one real quotation with the calculator, and moves its package (or all three, by the same
  ratio) so that it comes out as it was written.
- **قارن بالمقترح** shows a proposed amount under each field; pressing one takes it. The proposal (`SUGGESTED` in
  `frontend-admin/lib/calculator/editor.ts`, dated) was worked out from published Egyptian prices of parts, installation and
  whole lifts. It is never shown to a customer until the owner saves it. Work it out again when the market moves.
- What a customer would find odd is marked and explained: a larger cabin or a better package that is not dearer, a package with
  no floor price, a difference left blank (`liftWarnings`).
- **راجعتها، ما زالت صحيحة** saves the same list again. A list nobody has reviewed for 60 days gives no figures to search
  titles (docs/SEO_SEARCH_CONSOLE.md); the pages go on showing their table with its date.

## Where the code is

- `packages/elevator-price/price.ts`: the list's shape and all the arithmetic, copied by `scripts/sync-shared.mjs` into the
  server, the admin, the site and the app, so every screen says the same number. `wish.ts` (site and app): the lift a visitor's
  choices come to (the usual cabin and doors of each kind of building), and a lift in an address
  (`#floors=6&cabin=450&package=STANDARD`), which a table's price and a shared price use.
- `backend/src/calculator`: checks what is saved and publishes the list at `GET /client/calculator/price-list`. `config` and
  `estimate` answer apps that have not been updated. A card of the version before (cost items × factors) is read into a list
  that gives the same prices (`version2-rates.ts`) and stays under `legacy` when a new list replaces it.
- Site `components/calculator`, app `src/features/calculator`: the interactive building and its choices.
