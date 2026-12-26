# Cabin studio

The customer configurator at `/design-cabin/configure` starts with a lazy-loaded Three.js cutaway. The existing catalog, saved design payload, quote API and ordering flow remain authoritative. Size presets are dimensions, not certified passenger capacities.

Features: orbit/pinch controls with damping, outside and inside views (inside stands you by the door at a wide angle: drag to look around, scroll to widen, and OrbitControls is switched off because orbiting a point inside a 1.4 m cabin only presses the camera into a wall), see-through walls (walls facing the camera fade; the ceiling is never hidden), animated assembled/exploded views with reduced-motion support, required finish defaults, image swatches, Arabic/English layout, 2D fallback when WebGL is unavailable.

Doors are real openings: each wall is cut around its doors, framed in the door finish with a sill, and the leaves are parked open inside the cabin. Doors can be added from the per-wall buttons, by tapping a wall in 3D (a green/red preview shows whether a door fits) or in the top view; a tapped door is selected. Placement rules live in `lib/cabin/geometry.ts` (`findDoorSlot`, `doorRange`, `fitDoors`): doors never overlap, keep 100 mm between neighbours, shrink to the free span, slide only within it, and are re-seated when the cabin is resized.

Performance: one renderer, scene and PMREM environment per mount; a design edit rebuilds only the cabin group (geometries disposed, materials cached by appearance). Textures are cached across mounts and only bound once decoded. Frames render on demand, so an idle studio uses no GPU time. Pixel ratio is capped at 1.75 and MSAA is skipped on high-DPI screens.

## Editing on the cabin itself

- A tap on any part (wall, floor, ceiling, door, control panel, mirror, handrail, feature panel) opens its **quick editor** (`components/studio/quick/QuickEditor.tsx`): the part's finishes plus the few things people change on it. Desktop: a card beside the cabin, with the full panel open in the inspector. Phones (and the customer app's WebView): a low strip in the sheet's place; «كل الاختيارات» opens the full panel.
- **Edit points** (`EditPoints.tsx`) mark what can be tapped. The pointer goes through them to the canvas, which asks `dotAt` first, so orbiting and dragging can start on one; for the keyboard and screen readers they are buttons. «نقط التعديل» hides them.
- The **selected** door, control panel, mirror or feature panel slides along its wall when dragged, by mouse or finger. A drag anywhere else still turns the cabin. One undo step per drag; it settles on the wall's middle within 35 mm (`lib/cabin/quick-parts.ts`).
- A wall's finish goes to that wall or to all of them (`setAllWallsFinish`, one undo step).
- On phones the sheet rests on its tool chips only (`lib/studio/sheet-snap.ts`), so the cabin has the screen; asking for a panel (`panelAsks`) raises it to half.

## From the first screen to the order

- Simple mode asks two things (the type, a ready design), then shows the cabin. Nothing is laid over the tools: one line on
  the cabin says to tap a part, until the first tap. The tour runs on request only (shortcuts, search, the phone's «المزيد»).
- The tools carry their names (a rail on desktop, chips on phones) and, in Simple mode, a tick when their step is done.
- One bar under the panel (`NextBar`, `components/studio/ease/Guidance.tsx`): how many the car takes, how far the design is,
  and the one next step; when all five are done its button is the order.
- Phones: undo, redo and «اطلب» are on the top row, never in a menu; the price is on the sheet's line; Simple / Pro is in «…».
- **The price** (`StudioPrice.tsx`) is the amount, «being priced», «couldn't, retry», or, when no factory prices the design
  automatically, «السعر من عروض المصانع». The server's own sentence for that last case is never shown.
- **The review** (`/design-cabin/review`) shows the design with or without a price: a picture taken from the customer's own
  3D view as they press «اطلب» (`lib/cabin/design-look.ts`, kept for the session, only for that very design; otherwise the
  design is drawn from its finishes), its facts, every finish, then the way to order or to ask the factories.
- Numbers with a unit follow the page's direction («1.54 م²»); only the number itself is isolated left to right.

## Material assets

`frontend-client/public/materials/cabin/` contains walnut, brushed steel, Carrara marble and granite WebP textures (about 386 KB combined). Generated with the built-in imagegen tool, then resized and compressed. Representative visual samples, not supplier-certified photographs. Gold and rose-gold are tinted brushed-metal previews; reflective finishes use a studio environment, not ray-traced interior reflections. Unknown catalog options remain selectable and priced, with a neutral visual fallback.

Prompt set: “Use case: product-mockup. Generate a square seamless PBR base-color texture of [material]. Orthographic flat surface filling the entire image, uniform diffuse lighting, physically realistic material detail. No objects, borders, text, labels, perspective, cast shadows or lighting gradients. Intended for elevator cabin 3D material and swatch. Return saved local file.”

Materials: brushed stainless steel with fine vertical hairlines, neutral silver; warm walnut wood veneer with elegant vertical grain; white Carrara marble with subtle irregular grey veins; dark charcoal granite with small mineral flecks.

An option's `image` is a catalog photo, so it is used in the palette, not stretched onto the mesh. A real seamless texture can be supplied separately as `specs.textureUrl`; cross-origin texture hosts must permit CORS. Missing textures leave a solid finish instead of blocking design.

## Image-only catalog seed

Deploy the client assets first. From `backend`, run:

```sh
CABIN_ASSET_ORIGIN=https://your-client-domain.example npm run prisma:seed:cabin-images
```

For local development use `http://localhost:3004`. The seed uses the backend's configured database. It only fills empty images on matching existing material options, is safe to repeat, preserves uploaded images and never changes prices or creates speculative stock. The UI also uses local texture fallbacks immediately without a database seed.

Do not run the broad catalog-content seed just to add pictures: it has unrelated catalog and indicative-price behavior.

## Verification

From `frontend-client`: `npm test`, `npx tsc --noEmit`, `npm run build`.
From `e2e`, against a running client: `CLIENT_URL=http://localhost:3004 npx playwright test tests/cabin-studio.spec.ts`.
The studio browser suite uses intercepted catalog/quote fixtures and covers finish persistence, size presets, parts toggle, RTL mobile containment, and no-WebGL fallback. It does not certify live manufacturer pricing, payment or fabrication.

## Local database prerequisite observed during implementation

The configured `localhost:3306/elevator_dev` database has not applied `20260819000000_standard_cabin_catalog`. The image-only seed was attempted and stopped with Prisma P2021 (`cabin_options` missing), before writing any images. Apply the existing catalog migration through your normal migration workflow and ensure the standard catalog is populated, then run the image-only seed. Other pending order/shipping migrations were not applied as part of this UI change.
