/**
 * Outputs of the free BOM tool (docs/BOM_TOOL.md) — pure helpers plus the
 * hand-over to the open-market request form. Mirrors the web
 * frontend-client/lib/projects/bom-tool.ts (planStoreLines, toMarketRequest).
 *
 * - planStoreLines: which lines «اشترِ البنود المتوفرة من المتجر» can add
 *   (catalog-matched AND priced; quantities rounded up to whole units).
 * - toMarketRequest: BOM (or selected lines) → a multi-line request draft,
 *   line 1 = title, the rest PART lines, ≤ MAX_REQUEST_LINES (30) in total.
 * - seedMarketDraft: writes the request form's own stored draft
 *   (features/market/draft.ts, read on mount by /request/new), so the
 *   existing form opens pre-filled; the customer picks the country and sends.
 */

import { MAX_REQUEST_LINES, type projectsApi } from '@montra/core';
import { clearStoredDraft, EMPTY_DRAFT, hasContent, loadDraft, newPhotoKey, type RequestDraft } from '../../market/draft';
import { getChunkedJson, setChunkedJson, MarketKeys } from '../../market/storage';

export interface OutputLine {
  key: string;
  name: string;
  quantity: number;
  /** Unit label already localized (e.g. «متر»). */
  unitLabel?: string;
  specs?: string;
}

export interface StorePlan {
  add: Array<{ key: string; itemId: string; quantity: number; name: string; limitedStock: boolean }>;
  skipped: Array<{ key: string; name: string; reason: 'noMatch' | 'noPrice' }>;
}

export function planStoreLines(lines: OutputLine[], estimate: projectsApi.BomEstimate | null): StorePlan {
  const byKey = new Map((estimate?.lines ?? []).map((l) => [l.key, l]));
  const plan: StorePlan = { add: [], skipped: [] };
  for (const line of lines) {
    const est = byKey.get(line.key);
    if (!est?.itemId) plan.skipped.push({ key: line.key, name: line.name, reason: 'noMatch' });
    else if (est.source !== 'CATALOG' || !(Number(est.unitPrice) > 0)) plan.skipped.push({ key: line.key, name: line.name, reason: 'noPrice' });
    else
      plan.add.push({
        key: line.key,
        itemId: est.itemId,
        quantity: Math.max(1, Math.ceil(Number(line.quantity) || 1)),
        name: line.name,
        limitedStock: !est.inStock,
      });
  }
  return plan;
}

export interface MarketRequestPrefill {
  title: string;
  quantity: number;
  lines: Array<{ name: string; quantity: number; notes: string }>;
  dropped: number;
}

export function toMarketRequest(lines: OutputLine[], max: number = MAX_REQUEST_LINES): MarketRequestPrefill | null {
  const usable = lines.filter((l) => l.name.trim() && Number(l.quantity) > 0);
  if (!usable.length) return null;
  const kept = usable.slice(0, max);
  const qty = (q: number) => Math.min(100_000, Math.max(1, Math.ceil(Number(q) || 1)));
  const [first, ...rest] = kept;
  return {
    title: first.name.trim().slice(0, 200),
    quantity: qty(first.quantity),
    // The app's line has no unit field: the unit label leads the notes.
    lines: rest.map((l) => ({
      name: l.name.trim().slice(0, 200),
      quantity: qty(l.quantity),
      notes: [l.unitLabel ?? '', (l.specs ?? '').trim()].filter(Boolean).join(' — ').slice(0, 1000),
    })),
    dropped: usable.length - kept.length,
  };
}

/** Is there an unsent request draft on the device (ask before replacing it)? */
export async function hasStoredMarketDraft(): Promise<boolean> {
  return hasContent(await loadDraft().catch(() => null));
}

/** Replaces the request form's stored draft with the BOM lines (keeps the last place). */
export async function seedMarketDraft(prefill: MarketRequestPrefill, description: string): Promise<void> {
  const previous = await loadDraft().catch(() => null);
  const draft: RequestDraft = {
    ...EMPTY_DRAFT,
    countryCode: previous?.countryCode ?? '',
    regionId: previous?.regionId ?? '',
    city: previous?.city ?? '',
    title: prefill.title,
    quantity: prefill.quantity,
    description: description.slice(0, 1000),
    lines: prefill.lines.map((l) => ({ key: newPhotoKey(), kind: 'PART', name: l.name, quantity: l.quantity, notes: l.notes })),
  };
  await clearStoredDraft();
  await setChunkedJson(MarketKeys.draft, draft);
}

// ── Guest BOM (local state, survives the sign-in modal and restarts) ──

const GUEST_KEY = 'montra.bomTool.guest';

export interface GuestBomDraft {
  name: string;
  /** Specs used to generate the lines: saving as a project re-uses them. */
  input: projectsApi.CreateProjectInput;
  lines: projectsApi.GuestBomLine[];
  updatedAt: string;
}

/** Guest lines are keyed by position for the estimate call (same as the web). */
export const guestKey = (index: number) => `g${index}`;

export function previewToGuestLines(lines: projectsApi.BomPreviewLine[], locale: string): projectsApi.GuestBomLine[] {
  return lines.map((l) => ({
    itemId: l.item?.id ?? l.itemId ?? null,
    productRole: l.productRole,
    itemName: l.item ? (locale === 'ar' ? l.item.nameAr || l.item.name : l.item.name) : undefined,
    category: String(l.category ?? ''),
    quantity: l.quantity,
    unit: String(l.unit ?? 'PCS'),
    requiredAttributes: l.requiredAttributes,
  }));
}

/** Guest lines → tender items for a `?fromDraft=` hand-over. */
export function guestLinesToTenderItems(lines: projectsApi.GuestBomLine[]): projectsApi.TenderPrefill['items'] {
  return lines
    .filter((l) => l.quantity > 0 && (l.itemName || l.productRole))
    .map((l) => ({
      ...(l.itemId ? { itemId: l.itemId } : {}),
      name: (l.itemName || l.productRole).slice(0, 200),
      ...(l.itemName && l.productRole && l.itemName !== l.productRole ? { specs: l.productRole } : {}),
      quantity: Math.max(1, Math.round(l.quantity)),
      unit: l.unit,
    }));
}

export function loadGuestBom(): Promise<GuestBomDraft | null> {
  return getChunkedJson<GuestBomDraft>(GUEST_KEY);
}

export function saveGuestBom(draft: GuestBomDraft | null): Promise<void> {
  return setChunkedJson(GUEST_KEY, draft);
}
