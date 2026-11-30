/**
 * Free BOM tool (docs/BOM_TOOL.md) — shared types, the guest's local draft,
 * and the hand-over to the tender form.
 *
 * Hand-over contract with the tenders module (read by /tenders/new):
 * - `/tenders/new?fromProject=<projectId>` — signed-in, saved project. The
 *   form calls `apiClient.getTenderPrefill(projectId)` (POST
 *   /projects/:id/tender-prefill) and pre-fills title, description, services
 *   (['SUPPLY']), optional items and attachments (the BOM sheet).
 * - `/tenders/new?fromDraft=<token>` — a pre-fill kept in this browser
 *   (sessionStorage key `montra.tenderDraft.<token>`, see
 *   `stashTenderDraft` / `readTenderDraft`), used when the guest BOM tool
 *   hands its lines over after sign-in. Same TenderPrefill shape, without
 *   sourceProjectId/attachments.
 */


export interface BomPreviewLine {
  key: string;
  category: string;
  productRole: string;
  quantity: number;
  unit: string;
  requiredAttributes: Record<string, unknown>;
  itemId: string | null;
  item: {
    id: string;
    name: string;
    nameAr: string | null;
    image: string | null;
    category?: { id: string; name: string; nameAr?: string | null } | null;
  } | null;
}

/** A line the guest edits locally and sends to POST /projects/bom/export-excel. */
export interface GuestBomLine {
  productRole: string;
  itemName?: string;
  category?: string;
  quantity: number;
  unit: string;
  specs?: string;
  requiredAttributes?: Record<string, unknown>;
}

export interface TenderAttachmentRef {
  /** TenderFile id (tenders module). */
  id?: string;
  url: string;
  name: string;
  size: number;
  mime: string;
}

export interface TenderPrefill {
  sourceProjectId?: string;
  title: string;
  description: string;
  services: string[];
  items: Array<{ itemId?: string; name: string; specs?: string; quantity: number; unit?: string }>;
  attachments: TenderAttachmentRef[];
  bomExcel?: { downloadPath: string; name: string; mime: string };
}

export const TENDER_NEW_ROUTE = "/tenders/new";

export function tenderFromProjectHref(projectId: string): string {
  return `${TENDER_NEW_ROUTE}?fromProject=${encodeURIComponent(projectId)}`;
}

const DRAFT_PREFIX = "montra.tenderDraft.";

/** Keeps a pre-fill in this tab's session and returns the token for `?fromDraft=`. */
export function stashTenderDraft(prefill: TenderPrefill): string {
  const token = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  try {
    window.sessionStorage.setItem(DRAFT_PREFIX + token, JSON.stringify(prefill));
  } catch {
    /* storage full / disabled: the form simply opens empty */
  }
  return token;
}

export function tenderFromDraftHref(token: string): string {
  return `${TENDER_NEW_ROUTE}?fromDraft=${encodeURIComponent(token)}`;
}

/** For the tender form: the stashed pre-fill (removed once read), or null. */
export function readTenderDraft(token: string | null | undefined): TenderPrefill | null {
  if (!token || typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_PREFIX + token);
    if (!raw) return null;
    window.sessionStorage.removeItem(DRAFT_PREFIX + token);
    return JSON.parse(raw) as TenderPrefill;
  } catch {
    return null;
  }
}

// ── Guest BOM draft (local only) ──

const GUEST_KEY = "montra.bomTool.guest";

export interface GuestBomDraft {
  name: string;
  lines: GuestBomLine[];
  updatedAt: string;
}

export function loadGuestDraft(): GuestBomDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(GUEST_KEY);
    return raw ? (JSON.parse(raw) as GuestBomDraft) : null;
  } catch {
    return null;
  }
}

export function saveGuestDraft(draft: GuestBomDraft | null): void {
  if (typeof window === "undefined") return;
  try {
    if (draft) window.localStorage.setItem(GUEST_KEY, JSON.stringify(draft));
    else window.localStorage.removeItem(GUEST_KEY);
  } catch {
    /* ignore */
  }
}

/** Preview lines → editable guest lines (names in the UI language). */
export function previewToGuestLines(lines: BomPreviewLine[], locale: "ar" | "en"): GuestBomLine[] {
  return lines.map((l) => ({
    productRole: l.productRole,
    itemName: l.item ? (locale === "ar" ? l.item.nameAr || l.item.name : l.item.name) : undefined,
    category: l.category,
    quantity: l.quantity,
    unit: l.unit,
    requiredAttributes: l.requiredAttributes,
  }));
}

/** Guest lines → tender items for a `?fromDraft=` hand-over. */
export function guestLinesToTenderItems(lines: GuestBomLine[]): TenderPrefill["items"] {
  return lines
    .filter((l) => l.quantity > 0 && (l.itemName || l.productRole))
    .map((l) => ({
      name: (l.itemName || l.productRole).slice(0, 200),
      ...(l.itemName && l.productRole && l.itemName !== l.productRole ? { specs: l.productRole } : {}),
      quantity: Math.max(1, Math.round(l.quantity)),
      unit: l.unit,
    }));
}

export function downloadBlobFile(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
