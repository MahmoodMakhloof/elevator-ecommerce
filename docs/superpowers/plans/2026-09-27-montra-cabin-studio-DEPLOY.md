# Montra Cabin Studio: production deploy runbook

Branch `feature/montra-cabin-studio`. Spec: `docs/superpowers/specs/2026-09-27-montra-cabin-studio-design.md`.
Ops context: VPS `ssh elevator@158.220.116.112`, live dir `/var/www/elevator-ecommerce`. Never rename that directory, because the compose project and the `mysql_data` volume are named after it. Never `source .env`.

## What ships

- **One migration**, `backend/prisma/migrations/20260927100000_cabin_studio`. It is additive only:
  - `cabin_option_groups.renderSlot` (enum, default `NONE`)
  - `cabin_models.elevatorType` (default `PASSENGER`), `styleCode`, `isFeatured` (default false), `ratedLoadKg`, plus an index on `elevatorType`
  - `cabin_designs.name`, `elevatorType` (default `PASSENGER`), `ratedLoadKg`, `shareToken` (unique), `sharedAt`

  No existing column is changed or dropped. Existing rows read as passenger lifts.
- **New public endpoints**: `GET /api/v1/cabin/elevator-types`, `GET /api/v1/cabin/styles`, `GET /api/v1/cabin/models?type=`, `GET /api/v1/cabin/shared/:token`, and share on/off under `/cabin/designs/:id/share`.
- **Client**: `/studio` (plus `/studio/designs`, `/studio/print`, `/studio/shared/[token]`). `/design-cabin` and `/design-cabin/configure` redirect to `/studio`. `/design-cabin/review` is still the order step.
- **Admin**: studio fields on cabin option groups (render slot) and reference designs (type, style, featured, rated load).
- **One new seeder**, `backend/prisma/seed-cabin-studio.ts`, built to `dist/prisma/seed-cabin-studio.js`. The deploy does **not** run it automatically (same policy as `seed-cabin-catalog-content`).

No new environment variables.

## 1. Deploy

Merge to `master` and push. `.github/workflows/deploy.yml` builds the images, pulls them on the VPS, runs `docker compose up -d`, and then runs:

```sh
docker compose exec -T backend sh -c 'npx prisma migrate deploy'
```

That applies `20260927100000_cabin_studio`. The same workflow then re-runs `seed-cabin-standard-catalog.js`, which is idempotent.

Confirm the migration landed:

```sh
cd /var/www/elevator-ecommerce
docker compose exec -T backend npx prisma migrate status
# expect: "Database schema is up to date!" and 20260927100000_cabin_studio listed as applied
```

If the workflow's migrate step failed, it stops the deploy. Fix the cause, then run the same `migrate deploy` command by hand. Never use `migrate dev` or `db push` against prod.

## 2. Seed the studio catalog data (manual, once)

The studio seeder needs all eight standard groups (WALL_MATERIAL, CEILING_DESIGN, FLOOR_MARBLE, DOOR_STYLE, CONTROL_PANEL, HANDRAIL, MIRROR, LIGHTING). It checks the groups, every reference design (against its type's engineering limits) and every option a design names before its first write, so if any of those fail it throws with nothing written. That makes it safe to run first as a check. CONTROL_PANEL, HANDRAIL, MIRROR and LIGHTING come from `seed-cabin-catalog-content`, which is not run on deploy. If prod has never had it, run it first:

```sh
cd /var/www/elevator-ecommerce
# only if the studio seeder complains about a missing group:
docker compose exec -T backend node dist/prisma/seed-cabin-catalog-content.js

docker compose exec -T backend node dist/prisma/seed-cabin-studio.js
docker compose exec -T backend node dist/prisma/seed-cabin-library.js   # phase C: materials & references library
```

What `seed-cabin-studio.js` does. Re-running it is safe and never undoes admin curation, but it is not a strict no-op (step 2 re-applies the seed's appearance keys):
1. Sets `renderSlot` on the eight groups.
2. Merges appearance specs (`colorHex`, `finish`, metalness, roughness and so on) into existing options' `specs`. It merges rather than replaces, so an admin's own keys survive.
3. Creates the new finish options the reference designs need (an existing one keeps its name; only its appearance keys are merged). For every manufacturer that already prices the group, it prices each new option at that manufacturer's median for the group. It never overwrites an entered price.
4. Creates the reference designs that do not exist yet (about 12 across the four types and seven styles) and gives three existing models (ECONOMY_PAINTED, CLASSIC_STAINLESS, LUXURY_GOLD_MIRROR) a style if they have none. A reference design that already exists is left as the admin has it: active/featured flags, names, descriptions, dimensions, doors, type and option picks are never touched. Only a missing (null) style or rated load is filled in.

Precedent: production catalog data is never seeded by the deploy (see the catalog/brand seeding notes). This is a deliberate manual step, run from the compiled `dist/` because the prod image has no ts-node.

## 3. Verify the API

```sh
curl -s https://api.montralift.com/api/v1/cabin/elevator-types | jq 'map({code, maxW: .limits.maxWidthMm})'
# expect 4 rows: PASSENGER 2500, BED 2000, FREIGHT 4000, HOME 1400

curl -s https://api.montralift.com/api/v1/cabin/styles | jq 'map(.code)'
# expect ["MODERN","CLASSIC","LUXURY","MINIMAL","NATURE","HEALTHCARE","INDUSTRIAL"]

curl -s 'https://api.montralift.com/api/v1/cabin/models?type=BED' | jq 'length'
# expect >= 1 after the seeder; 0 means step 2 did not run

curl -s https://api.montralift.com/api/v1/cabin/catalog | jq '[.groups[] | {code, renderSlot}]'
# expect every standard group to have a renderSlot other than NONE
```

Anonymous access is intended: all of these are public, and none of them carries a manufacturer's name or price.

## 4. Verify the UI (montralift.com)

- `/studio` in a private window shows the start screen. Choose **Passenger lift**, then a reference. The 3D cabin renders and the price pill shows an amount (not "—").
- Switch the type in the top bar to Hospital (bed), Freight and Home. Each one shows its own references, and in Pro mode the Size panel's width limit changes (Home tops out at 1400 mm).
- Pro mode (`/studio?mode=pro`): set a width that is too large for the rated load. The status bar shows "N to fix" and Order is disabled. Ctrl/Cmd+Z undoes it.
- Signed out, Save, Share or Export opens the sign-in dialog. Signed in, Save puts the design in `/studio/designs`, and Share gives a `/studio/shared/<token>` link that opens read-only with no price. The PDF spec sheet and DXF/SVG/PNG exports download.
- Order goes to `/design-cabin/review`. Submitting creates the order as before.
- `/design-cabin` and `/design-cabin/configure` land on `/studio`.
- Arabic (default) on a phone: RTL, the tool strip scrolls sideways, and the page has no horizontal scroll.
- Admin → cabin catalog: groups show a render slot, and reference designs show type, style, featured and rated load.

## 5. Manufacturer pricing bounds (action for admins)

A design is only quotable by a factory whose `CabinPricingProfile` bounds (max width, depth and height, max doors) cover it. Real factories' profiles predate the studio and are sized for passenger cars. Until an admin widens them, **BED and FREIGHT designs (for example the featured `FRT_INDUSTRIAL_PALLET`, 2700 mm deep) return 422 "no manufacturer can build this"**, and the price pill shows the warning state.

- The demo `seed-cabin.ts` manufacturer was widened (`STUDIO_PRICING_BOUNDS`, commit a7435516). That covers dev and staging only.
- In prod, an admin must widen the pricing-profile bounds of every real factory that can build hospital or goods lifts, or onboard one that can. Check a BED and a FREIGHT reference in `/studio` afterwards and confirm each shows a price.

## 6. Rollback

- **Code**: run the `Rollback` workflow (`.github/workflows/rollback.yml`, Actions tab, choose production). It re-tags the previous images (`rollback-<tag>`). The old client brings back the old `/design-cabin/configure` designer.
- **Schema**: leave the migration in place. It is purely additive, with defaults on every new NOT NULL column, so the previous backend runs unchanged against the new columns. Do not hand-drop columns. If a real reversal is ever needed, write a new forward migration.
- **Seeded data**: harmless to the old code. New options and models are ordinary catalog rows, render slots and specs are ignored by the old UI, and new option prices are create-only. To hide reference designs, deactivate them in the admin rather than deleting rows.
- **Share links** created before a rollback stop resolving, because the old client has no `/studio/shared` route. They start working again after a re-deploy.


## Phase C — materials & references library (2026-09-29)

Run after `seed-cabin-studio.js` (the command above already lists it):

```bash
docker compose exec -T backend node dist/prisma/seed-cabin-library.js
```

What it does:

- It gives the 25 standard finishes a generated material and removes the shared stock photos from them. It never touches a photo an admin uploaded.
- It adds 75 options: about 28 floors, 19 walls, 24 perforated ceilings, 2 door frames and 2 handrails.
- It prices each new option for every factory that already prices its group, at that factory's median for the group. This is create-only.
- It adds 20 reference designs.
- Re-running it keeps admin names, photos, prices and curated references.

This phase needs no migration.

`seed-cabin-catalog-content` no longer deletes any option that carries appearance data (`colorHex`, `category` or `procedural`), so re-running it is safe for the library.

Check afterwards:

- `/studio` → **Floor** shows about 35 finishes, with the search box, category chips and colour dots.
- **Ceiling** → a "سقف مفرّغ" option renders lit in 3D.
- Admin → **كتالوج الكبائن**: the option editor shows «الخامة في الاستوديو», with a preview link to `/studio/material-lab`. Unpriced options show «غير مسعّر».

## Phase D — fixture placement (2026-09-29)

The pipeline applies migration `20260929120000_cabin_layout` (`cabin_designs.layout JSON NULL`) automatically. Phase D needs no seed. Existing designs keep `layout = NULL`, which means "Montra's recommended placement".

Check afterwards:

- `/studio` → **Accessories**: pick a mirror and a handrail. Then **Placement** (التوزيع) should show «كل حاجة في مكانها الصح».
- Move the mirror to the front (door) wall. It should be flagged in red, **Order** should be blocked, and «صلّح» should clear it.
- A saved or shared design keeps its placement, and the plan and elevation drawings show a FIXTURES layer.
