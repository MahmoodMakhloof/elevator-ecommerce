import type { CabinDesign, CabinDesignInput } from "./types";

/**
 * Pure helpers behind "Save to account" and the My designs page.
 */

/** JSON with object keys sorted at every level, so key order never changes the text. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
        .map((k) => [k, canonical((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/**
 * A stable fingerprint of what Save would send: the design plus its name.
 *
 * Option ids are sorted because their order follows the catalog's group order,
 * which is rebuilt when the catalog reloads — the same picks must hash the same
 * after a reload. Door order is kept: it is meaningful (the first door seats
 * the control panel). The name is trimmed, as Save trims it.
 */
export function designHash(input: CabinDesignInput, name: string): string {
  const { name: _ignored, ...design } = input;
  void _ignored;
  return JSON.stringify(
    canonical({
      ...design,
      optionIds: [...(design.optionIds ?? [])].sort(),
      name: name.trim(),
    }),
  );
}

/**
 * The create payload for a copy of a saved design. Only fields the backend DTO
 * declares are sent: it rejects unknown properties, and a stored door
 * placement may carry extras (such as an `id`).
 */
export function designToInput(design: CabinDesign, name?: string): CabinDesignInput {
  return {
    elevatorType: design.elevatorType ?? "PASSENGER",
    ...(design.ratedLoadKg != null ? { ratedLoadKg: design.ratedLoadKg } : {}),
    widthMm: design.widthMm,
    depthMm: design.depthMm,
    heightMm: design.heightMm,
    doorPlacements: (design.doorPlacements ?? []).map((d) => ({
      wall: d.wall,
      offsetMm: d.offsetMm,
      widthMm: d.widthMm,
      ...(d.heightMm != null ? { heightMm: d.heightMm } : {}),
      ...(d.opening ? { opening: d.opening } : {}),
      ...(d.doorStyleId ? { doorStyleId: d.doorStyleId } : {}),
    })),
    ...(design.copPlacement
      ? { copPlacement: { wall: design.copPlacement.wall, offsetMm: design.copPlacement.offsetMm } }
      : {}),
    // The fixtures' placement and the design choices (wall finishes, lighting…) are one JSON.
    ...(design.layout ? { layout: design.layout } : {}),
    optionIds: (design.selections ?? []).map((s) => s.optionId),
    ...(design.modelId ? { modelId: design.modelId } : {}),
    ...(name ? { name } : {}),
  };
}

/** The saved copy is gone for editing: already ordered (400) or deleted (404). */
export function isStaleDesignError(err: unknown): boolean {
  const res = (err as { response?: { status?: number; data?: { message?: unknown } } })?.response;
  if (!res) return false;
  if (res.status === 404) return true;
  const message = res.data?.message;
  const text = Array.isArray(message) ? message.join(" ") : String(message ?? "");
  return res.status === 400 && /only draft designs/i.test(text);
}

/** HTTP status of an axios-style error, if any. */
export function errorStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status;
}

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** "3 hours ago" / "منذ ٣ ساعات" — under a minute reads as "now". */
export function relativeTime(iso: string | undefined, locale: "ar" | "en", now = Date.now()): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.round((then - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en", { numeric: "auto" });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, "second");
}

/**
 * Whether replacing the studio's design would throw work away: a saved design
 * that changed since its save, or a never-saved one the customer edited or named.
 */
export function hasUnsavedWork(s: {
  savedHash: string | null;
  currentHash: string;
  edited: boolean;
  designName: string;
}): boolean {
  if (s.savedHash) return s.savedHash !== s.currentHash;
  return s.edited || s.designName.trim() !== "";
}

/**
 * What a gated action does now: go ahead, show the login gate, or first ask
 * the server who this is (session not checked yet, or the check failed).
 */
export function authDecision(
  sessionState: "unknown" | "authenticated" | "anonymous" | "unreachable",
  hasUser: boolean,
): "allow" | "gate" | "check" {
  if (sessionState === "authenticated" && hasUser) return "allow";
  if (sessionState === "anonymous") return "gate";
  return "check";
}

/** The public page a share token opens. */
export function shareUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/studio/shared/${encodeURIComponent(token)}`;
}

/** A WhatsApp "send to…" link carrying `text` (the link is inside the text). */
export function whatsappShareHref(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Name for a shared design opened as the visitor's own copy (kept within the 120-char name limit). */
export function sharedCopyName(name: string | null | undefined, untitled: string, suffix: string): string {
  const base = name?.trim() || untitled;
  return `${base.slice(0, Math.max(0, 120 - suffix.length))}${suffix}`;
}
