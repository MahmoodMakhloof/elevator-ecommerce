# Picture studio («توليد صورة احترافية»)

Professional pictures for products and categories, made in the admin panel: the part on a transparent
background, framed the same way every time, with Montra's watermark. Owner decision 2026-12-24: through
OpenRouter, with Meta's Muse.

## What the admin does

Open a product (`/dashboard/items/[id]`) or a category (`/dashboard/categories/[id]`) → «توليد صورة احترافية»:

1. Choose what to do. «تصوير استوديو» photographs the part again in a studio; «إزالة الخلفية فقط» keeps the photo as
   it is and removes its background.
2. Choose the photo to work from: one of the current pictures, a new upload, or the name alone (a generic part).
3. Compare the result with the photo, then accept it, try again, or change the photo. Nothing is saved before that.

An accepted picture becomes the main one. For a product, the old picture can stay after it, and the new one can also be
set on every product whose main picture was the same (sizes of one part usually share it). The list of products has a
filter for those still without a professional picture (`items.studioImage` is null), and a product opened from the list
has «السابق» / «التالي».

## How it works

| Step | Where |
|---|---|
| Draw: `meta/muse-image-2`, the photo as a reference | server, `backend/src/image-studio/openrouter-images.ts` |
| Remove the background: `recraft/remove-background` (Muse has no transparent output) | server |
| Trim, centre, 1200 × 1200, 6% margin, watermark | browser, `frontend-admin/lib/pictures/compose.ts` (the server has no image library) |
| Save: the picture in `uploads/`, the same without the watermark in the private `studio/` folder under the same name | server, `UploadService.uploadStudioPicture` |

- A picture takes 15 to 60 seconds, longer than the proxy waits, so the panel starts a job and asks for it
  (`POST /admin/image-studio/jobs`, `GET …/jobs/:id`). Finished pictures wait 15 minutes in memory; a restart loses them.
- What the model is asked for is in `studio-prompts.ts`: with a photo it may only photograph the same part again.
- The watermark's ink follows what is under it: white on dark parts, navy on light ones.
- The clean copies are there so a new watermark can be stamped without drawing and checking everything again.
- The photo goes inside the request. This server only reads our own uploads; any other link is refused, except an old
  picture of the same product, which is passed on as its link.

## Cost and limits

About one US cent per model call, so two cents for a studio picture and one for a background only, from the OpenRouter
credit. A failed call is not billed. The real cost of every picture is shown before accepting it and written in «سجل النشاط»
(`action = picture_generated`). At most 300 pictures per 24 hours for all admins together.

## Settings

Paid with the assistant's key: `LLM_API_KEY` must be an OpenRouter key (`sk-or-…`), nothing else is needed.

| Variable | Default |
|---|---|
| `IMAGE_MODEL` | `meta/muse-image-2` (GitHub Variable) |
| `IMAGE_CUTOUT_MODEL` | `recraft/remove-background` (GitHub Variable) |
| `IMAGE_RESOLUTION` | `1K` |
| `IMAGE_TIMEOUT_MS` | `120000` per call |
| `IMAGE_DAILY_LIMIT` | `300` per 24 hours |

If the panel says the model is not available for the account, OpenRouter's privacy settings for that account block its
provider: allow it at openrouter.ai → Settings → Privacy.

## Showing pictures without a background

Catalogue pictures sit on white in both themes (`bg-photo`, `theme.colors.photo`). Give every new frame that color. The
site's `/trimmed/...` route puts them on white itself, so link previews in WhatsApp and Facebook do not turn black.
