# Cabin studio

The customer configurator at `/design-cabin/configure` starts with a lazy-loaded Three.js cutaway. The existing catalog, saved design payload, quote API and ordering flow remain authoritative. Size presets are dimensions, not certified passenger capacities.

Features: orbit/pinch controls and keyboard rotation buttons, animated assembled/exploded views with reduced-motion support, required finish defaults, larger image swatches, collapsed optional groups, advanced dimension/door controls, Arabic/English layout, 2D fallback when WebGL is unavailable. Rendering is on demand and GPU resources are released on cleanup.

## Material assets

`frontend-client/public/materials/cabin/` contains walnut, brushed steel, Carrara marble and granite WebP textures (about 386 KB combined). Generated with the built-in imagegen tool, then resized and compressed. Representative visual samples, not supplier-certified photographs. Gold and rose-gold are tinted brushed-metal previews; reflective finishes use a studio environment, not ray-traced interior reflections. Front doors are translucent and the ceiling cut away to expose the interior. Unknown catalog options remain selectable and priced, with a neutral visual fallback.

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
