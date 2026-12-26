import { trimmedSrc } from "./trimmed";

/**
 * A category's picture. The catalogue's own 3D pictures (tools/guide-models/shelves.py) are files of this site, square
 * and on white, each with a small twin for tiles: `<slug>.webp` and `<slug>-s.webp`. The database keeps their full
 * address, so the apps and the traders' site can show them too; here they are read as this site's own files. A picture
 * put in the admin panel instead is an upload, and is shown as it is.
 */
const OWN = /^(?:https?:\/\/(?:www\.)?montralift\.com)?(\/images\/categories\/[a-z0-9-]+?)(?:-s)?\.webp(\?[^#]*)?$/i;

export function shelfPicture(src: string | null | undefined, size: "tile" | "full" = "tile"): string | null {
  if (!src) return null;
  const own = OWN.exec(src.trim());
  if (!own) return trimmedSrc(src);
  return `${own[1]}${size === "tile" ? "-s" : ""}.webp${own[2] ?? ""}`;
}
