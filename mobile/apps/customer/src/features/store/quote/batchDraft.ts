/**
 * v11 batch quote request («طلب عرض سعر» from the cart): what the customer adds
 * on top of the cart's «اطلب عروض أسعار» lines, kept on the device (it survives
 * the sign-in modal and restarts) and turned into POST /market/requests/batch.
 *
 * Decision 4: a cart line is catalog-linked — its name, catalog photos and
 * category are locked (sent as `storeItemId` only). The customer may set the
 * quantity (the cart line's), the condition, a note and extra photos. A free
 * item («+ أضف قطعة أخرى») has an editable title, photos and a note.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_BATCH_ITEMS, MAX_BATCH_QUANTITY, MAX_LINE_IMAGES, type BatchItemInput } from '@montra/core';
import type { DraftPhoto } from '../../market/draft';
import { getChunkedJson, setChunkedJson } from '../../market/storage';

export type Condition = 'NEW' | 'ANY';

/** What the customer adds to a catalog-linked cart line (keyed by itemId). */
export interface LineExtras {
  condition: Condition;
  note: string;
}

export interface FreeItem {
  key: string;
  title: string;
  note: string;
  quantity: number;
  condition: Condition;
}

/** A photo and the line it belongs to (a cart itemId or a free item key). */
export interface BatchPhoto extends DraftPhoto {
  owner: string;
}

export interface BatchDraft {
  extras: Record<string, LineExtras>;
  free: FreeItem[];
  photos: BatchPhoto[];
  voiceUri: string | null;
  countryCode: string;
  regionId: string;
  city: string;
}

export const EMPTY_BATCH: BatchDraft = { extras: {}, free: [], photos: [], voiceUri: null, countryCode: '', regionId: '', city: '' };

export const MAX_PHOTOS_PER_ITEM = MAX_LINE_IMAGES;
const KEY = 'montra.market.batch';
const MAX_NOTE = 1000;

let seq = 0;
export function newKey(prefix: string): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq}`;
}

export const extrasOf = (d: BatchDraft, itemId: string): LineExtras => d.extras[itemId] ?? { condition: 'NEW', note: '' };
export const photosOf = (d: BatchDraft, owner: string): BatchPhoto[] => d.photos.filter((p) => p.owner === owner);

const clampQty = (q: number) => Math.min(MAX_BATCH_QUANTITY, Math.max(1, Math.round(Number(q) || 1)));

/** A free item is sendable with a title (≥ 2) or at least one photo, as a single request. */
export function freeItemValid(d: BatchDraft, f: FreeItem): boolean {
  return f.title.trim().length >= 2 || photosOf(d, f.key).length > 0;
}

export interface CartQuoteLine {
  itemId: string;
  name: string;
  quantity: number;
}

/**
 * The POST body items: cart lines first (catalog-linked: only `storeItemId`
 * identifies the part; the server ignores a client title for those), then the
 * free items. Photos must be uploaded (only `url`s are sent).
 */
export function buildBatchItems(lines: CartQuoteLine[], d: BatchDraft): BatchItemInput[] {
  const urls = (owner: string) =>
    photosOf(d, owner)
      .map((p) => p.url)
      .filter((u): u is string => !!u)
      .slice(0, MAX_PHOTOS_PER_ITEM);
  const items: BatchItemInput[] = lines.map((l) => {
    const x = extrasOf(d, l.itemId);
    const images = urls(l.itemId);
    const note = x.note.trim().slice(0, MAX_NOTE);
    return {
      storeItemId: l.itemId,
      quantity: clampQty(l.quantity),
      condition: x.condition,
      ...(note ? { customerNote: note } : {}),
      ...(images.length ? { images } : {}),
    };
  });
  for (const f of d.free) {
    const images = urls(f.key);
    const title = f.title.trim().slice(0, 200);
    const note = f.note.trim().slice(0, MAX_NOTE);
    items.push({
      ...(title ? { title } : {}),
      ...(note ? { description: note } : {}),
      ...(images.length ? { images } : {}),
      quantity: clampQty(f.quantity),
      condition: f.condition,
    });
  }
  return items.slice(0, MAX_BATCH_ITEMS);
}

function sanitize(raw: Partial<BatchDraft> | null): BatchDraft {
  if (!raw || typeof raw !== 'object') return EMPTY_BATCH;
  const cond = (c: unknown): Condition => (c === 'ANY' ? 'ANY' : 'NEW');
  const extras: Record<string, LineExtras> = {};
  if (raw.extras && typeof raw.extras === 'object') {
    for (const [k, v] of Object.entries(raw.extras)) {
      if (v && typeof v === 'object') extras[k] = { condition: cond(v.condition), note: String(v.note ?? '').slice(0, MAX_NOTE) };
    }
  }
  const free = Array.isArray(raw.free)
    ? raw.free
        .filter((f): f is FreeItem => !!f && typeof f.key === 'string')
        .map((f) => ({ key: f.key, title: String(f.title ?? ''), note: String(f.note ?? ''), quantity: clampQty(f.quantity), condition: cond(f.condition) }))
        .slice(0, MAX_BATCH_ITEMS)
    : [];
  const photos = Array.isArray(raw.photos)
    ? raw.photos.filter((p): p is BatchPhoto => !!p && typeof p.key === 'string' && typeof p.localUri === 'string' && typeof p.owner === 'string')
    : [];
  return {
    extras,
    free,
    photos,
    voiceUri: typeof raw.voiceUri === 'string' ? raw.voiceUri : null,
    countryCode: String(raw.countryCode ?? ''),
    regionId: String(raw.regionId ?? ''),
    city: String(raw.city ?? ''),
  };
}

export function useBatchDraft() {
  const [draft, setDraft] = useState<BatchDraft>(EMPTY_BATCH);
  const [ready, setReady] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    getChunkedJson<Partial<BatchDraft>>(KEY)
      .then((d) => {
        if (alive && d) setDraft(sanitize(d));
      })
      .catch(() => undefined)
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  // Debounced write: typing must not hit the keystore on every character.
  useEffect(() => {
    if (!ready) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void setChunkedJson(KEY, draft), 600);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [draft, ready]);

  const update = useCallback((patch: Partial<BatchDraft> | ((d: BatchDraft) => Partial<BatchDraft>)) => {
    setDraft((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  }, []);

  /** After sending: keep only the place (the next request very likely goes to the same one). */
  const clear = useCallback(() => {
    setDraft((d) => ({ ...EMPTY_BATCH, countryCode: d.countryCode, regionId: d.regionId, city: d.city }));
    void setChunkedJson(KEY, null);
  }, []);

  return { draft, ready, update, clear };
}
