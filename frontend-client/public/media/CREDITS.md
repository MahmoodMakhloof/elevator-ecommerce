# Media credits

Every file in this folder is listed below. The manifest that uses them is
`frontend-client/lib/media.ts`. When a placeholder is replaced, save the new
file under a new name (caches keep `/media` for 30 days), update its alt text
in `lib/media.ts`, and update or remove its line here.

## AI-generated (owner-approved picks)

Generated with OpenAI gpt-image-2 (`MEDIA_IMAGE_MODEL=gpt-image-2`, now the script's
default) from `scripts/media/brief.ts`. Candidates live in `scripts/media/_candidates/`
(git-ignored, outside `public/`). Converted with
`npx tsx scripts/media/generate.ts --pick ...` (2026-10-06):

hero=1, intent-parts=2, intent-install=2, intent-maintenance=2, intent-cabin=1,
install-site=2, install-lobby=1, maint-technician=1, maint-machine-room=2,
maint-control=2, cabin-luxury=1, cabin-residential=1.

## Placeholders

| Shot | Source | Photographer | Photo page | License | Status |
|---|---|---|---|---|---|
| `cabin-panoramic` | Unpicked AI candidate `cabin-luxury-2`, centre-cropped to 4:3 (`--placeholder`) | — (gpt-image-2) | — | Generated for Montra | TEMPORARY placeholder — regenerate with gpt-image-2 |
| `empty-state` | Unpicked AI candidate `cabin-residential-2`, centre-cropped to 1:1 (`--placeholder`) | — (gpt-image-2) | — | Generated for Montra | TEMPORARY placeholder — regenerate with gpt-image-2 |
| `about-team` | Unsplash, centre-cropped to 16:9 | Daniel McCullough | https://unsplash.com/photos/person-drafting-on-blueprint--FPFq_trr2Y | Unsplash License | TEMPORARY placeholder — regenerate with gpt-image-2 |
| `about-hq` | Unsplash, centre-cropped to 16:9 | Egor Komarov | https://unsplash.com/photos/a-tall-glass-building-io5clS15h9Q | Unsplash License | TEMPORARY placeholder — regenerate with gpt-image-2 |
| `contractors-site` | Unsplash, centre-cropped to 16:9 | Zulfugar Karimov | https://unsplash.com/photos/silhouetted-cityscape-with-construction-cranes-against-a-fiery-orange-sunset-q-epcX2nf-I | Unsplash License | TEMPORARY placeholder — regenerate with gpt-image-2 |
| `help` | Unsplash, cropped to 16:9 around the headset (phone, watch and magazine left out) | Workperch | https://unsplash.com/photos/silver-imac-on-brown-wooden-table-sKEnCyjEM_o | Unsplash License | TEMPORARY placeholder — regenerate with gpt-image-2 |

Unsplash photos were downloaded from images.unsplash.com and converted with the
same pipeline as the AI stills (crop, at most 2400 px wide, WebP quality 82).
The Unsplash License needs no attribution; it is recorded here for provenance.
