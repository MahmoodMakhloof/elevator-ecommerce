import sharp from "sharp";

/**
 * GET /trimmed/uploads/... — the upload at /uploads/... with its plain
 * (white) border cut off. See lib/media/trimmed.ts for why.
 *
 * A picture without a background (the admin's picture studio) is put on white
 * first: product photos sit on white in both themes, and link previews in
 * WhatsApp and Facebook would otherwise paint its transparent parts black.
 *
 * The file is fetched from the backend over the internal network (API_URL),
 * never from a caller-supplied host, and only under /uploads. next/image sits
 * in front of this route and keeps the optimised variants on disk, so each
 * photo is trimmed once per size, not once per visit.
 */
export const runtime = "nodejs";

const MAX_BYTES = 15 * 1024 * 1024;

const uploadOrigin = (() => {
  for (const value of [process.env.API_URL, process.env.NEXT_PUBLIC_API_URL]) {
    try {
      if (value) return new URL(value).origin;
    } catch {
      // try the next one
    }
  }
  return null;
})();

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  if (!uploadOrigin || path[0] !== "uploads" || path.some((p) => p === ".." || p === "." || p === "")) {
    return new Response("Not found", { status: 404 });
  }

  const upstream = await fetch(`${uploadOrigin}/${path.map(encodeURIComponent).join("/")}`, {
    cache: "no-store",
  }).catch(() => null);
  const type = upstream?.headers.get("content-type") ?? "";
  if (!upstream?.ok || !type.startsWith("image/")) {
    return new Response("Not found", { status: 404 });
  }
  const original = Buffer.from(await upstream.arrayBuffer());
  if (original.byteLength > MAX_BYTES) return new Response("Too large", { status: 413 });

  let body: Buffer = original;
  let contentType = type;
  try {
    // Two passes: within one, sharp trims before it flattens and finds no white border to cut.
    const source = sharp(original);
    const photo = (await source.metadata()).hasAlpha
      ? sharp(await source.flatten({ background: "#ffffff" }).png({ compressionLevel: 1 }).toBuffer())
      : source;
    body = await photo
      .trim({ background: "#ffffff", threshold: 25 })
      .webp({ quality: 90 })
      .toBuffer();
    contentType = "image/webp";
  } catch {
    // Nothing to trim (or an image sharp cannot read): serve the original.
  }

  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=2592000, stale-while-revalidate=86400",
    },
  });
}
