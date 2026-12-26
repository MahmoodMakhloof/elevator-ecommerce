/**
 * The cabin as the customer last saw it in the studio, carried to the review page: a real picture of their own
 * design (walls, lighting, where they put the mirror), not a drawing of a similar one. One picture, kept for the
 * browser session, and only shown for the very design it was taken of.
 */
const KEY = "montra-studio-look";

export function saveLook(hash: string, picture: string | null | undefined): void {
  try {
    if (picture) sessionStorage.setItem(KEY, JSON.stringify({ hash, picture }));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* Storage may be full or disabled: the review page draws the design instead. */
  }
}

export function readLook(hash: string): string | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { hash?: string; picture?: string } | null;
    return kept?.hash === hash && kept.picture?.startsWith("data:image/") ? kept.picture : null;
  } catch {
    return null;
  }
}
