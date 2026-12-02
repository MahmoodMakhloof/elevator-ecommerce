/**
 * Shrinks a phone photo before upload: a 4–5 MB camera picture becomes a
 * ~200–400 KB WebP (or JPEG where WebP encoding is unavailable). Faster on a
 * weak connection, cheaper to store, and still sharp enough to read a
 * nameplate. Files already small, GIFs and anything the browser cannot decode
 * are sent unchanged.
 */
export async function compressImage(
  file: File,
  { maxSide = 1600, quality = 0.8, skipBelowBytes = 400 * 1024 }: { maxSide?: number; quality?: number; skipBelowBytes?: number } = {},
): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/") || file.type === "image/gif") return file;
  if (file.size <= skipBelowBytes) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();

    const toBlob = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    let blob = await toBlob("image/webp");
    // Safari before 17 silently returns PNG for an unsupported type.
    if (!blob || blob.type !== "image/webp") blob = await toBlob("image/jpeg");
    if (!blob || blob.size >= file.size) return file;
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    const base = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: Date.now() });
  } catch {
    return file;
  }
}
