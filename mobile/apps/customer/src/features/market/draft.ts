/**
 * The part-request draft: everything the customer entered, kept in memory
 * and mirrored to the device so it survives the sign-in modal, the app being
 * killed by Android on a cheap phone, or a restart. Cleared after sending.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_REQUEST_FILES, MAX_REQUEST_IMAGES, MAX_REQUEST_LINES, type MarketFileRef } from '@montra/core';
import { getChunkedJson, MarketKeys, setChunkedJson } from './storage';

export interface DraftPhoto {
  /** Stable id for React keys and upload tracking. */
  key: string;
  /** Device file (camera cache / picker copy). */
  localUri: string;
  width?: number;
  height?: number;
  /** Set once uploaded; the request is sent with these. */
  url?: string;
}

/**
 * v11 decision 4: the catalog item a request is for. Its identity is locked
 * (shown as a catalog card, sent as `storeItemId`; the server takes the name,
 * photos and category from the catalog). Null for a free request.
 */
export interface DraftCatalog {
  storeItemId: string;
  name: string;
  image: string | null;
  categoryId: string;
  brand: string;
}

/** One more item in the same request (the main item is the title/photos above). */
export interface DraftLine {
  key: string;
  kind: 'PART' | 'SERVICE';
  name: string;
  quantity: number;
  notes: string;
}

export interface RequestDraft {
  title: string;
  description: string;
  brand: string;
  categoryId: string;
  quantity: number;
  horsepower: string;
  speed: string;
  agentOnly: boolean;
  withInstallation: boolean;
  photos: DraftPhoto[];
  voiceUri: string | null;
  countryCode: string;
  regionId: string;
  city: string;
  /** Extra lines; with any, the request is sent as a multi-line quote request. */
  lines: DraftLine[];
  /** Private files already uploaded (POST /market/files); sent as `attachments`. */
  files: MarketFileRef[];
  /** «أقبل قطعًا مستعملة» (optional for older stored drafts). */
  acceptUsed?: boolean;
  /** v11: catalog-linked request (locked identity); absent/null = free request. */
  catalog?: DraftCatalog | null;
  /** v11: the customer's note on a catalog-linked request (size, model, spec) → `customerNote`. */
  note?: string;
}

export const EMPTY_DRAFT: RequestDraft = {
  title: '',
  description: '',
  brand: '',
  categoryId: '',
  quantity: 1,
  horsepower: '',
  speed: '',
  agentOnly: false,
  withInstallation: false,
  photos: [],
  voiceUri: null,
  countryCode: '',
  regionId: '',
  city: '',
  lines: [],
  files: [],
  acceptUsed: false,
  catalog: null,
  note: '',
};

let keySeq = 0;
export function newPhotoKey(): string {
  keySeq += 1;
  return `p${Date.now().toString(36)}${keySeq}`;
}

/** True when the draft holds something worth offering to continue (place alone is not). */
export function hasContent(d: RequestDraft | null | undefined): boolean {
  if (!d) return false;
  return !!(d.catalog || d.note?.trim() || d.title.trim() || d.description.trim() || d.photos.length || d.voiceUri || d.brand.trim() || d.lines?.some((l) => l.name.trim()) || !!d.files?.length);
}

function sanitize(raw: Partial<RequestDraft> | null): RequestDraft {
  if (!raw || typeof raw !== 'object') return EMPTY_DRAFT;
  const photos = Array.isArray(raw.photos)
    ? raw.photos.filter((p): p is DraftPhoto => !!p && typeof p.localUri === 'string' && typeof p.key === 'string')
    : [];
  const lines = Array.isArray(raw.lines)
    ? raw.lines
        .filter((l): l is DraftLine => !!l && typeof l.key === 'string' && typeof l.name === 'string')
        .map((l) => ({ ...l, kind: l.kind === 'SERVICE' ? ('SERVICE' as const) : ('PART' as const), quantity: Math.max(1, Number(l.quantity) || 1), notes: String(l.notes ?? '') }))
        .slice(0, MAX_REQUEST_LINES - 1)
    : [];
  const files = Array.isArray(raw.files)
    ? raw.files.filter((f): f is MarketFileRef => !!f && typeof f.url === 'string' && typeof f.name === 'string').slice(0, MAX_REQUEST_FILES)
    : [];
  const c = raw.catalog;
  const catalog =
    c && typeof c === 'object' && typeof c.storeItemId === 'string' && c.storeItemId && typeof c.name === 'string'
      ? { storeItemId: c.storeItemId, name: c.name, image: typeof c.image === 'string' ? c.image : null, categoryId: String(c.categoryId ?? ''), brand: String(c.brand ?? '') }
      : null;
  return { ...EMPTY_DRAFT, ...raw, photos: photos.slice(0, MAX_REQUEST_IMAGES), lines, files, catalog, note: typeof raw.note === 'string' ? raw.note : '' };
}

export function loadDraft(): Promise<RequestDraft | null> {
  return getChunkedJson<Partial<RequestDraft>>(MarketKeys.draft).then((d) => (d ? sanitize(d) : null));
}

export function clearStoredDraft(): Promise<void> {
  return setChunkedJson(MarketKeys.draft, null);
}

export interface UseDraft {
  draft: RequestDraft;
  /** False until the stored draft has been read (avoid acting on an empty form). */
  ready: boolean;
  update: (patch: Partial<RequestDraft> | ((d: RequestDraft) => Partial<RequestDraft>)) => void;
  clear: () => void;
}

export function useRequestDraft(): UseDraft {
  const [draft, setDraft] = useState<RequestDraft>(EMPTY_DRAFT);
  const [ready, setReady] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    loadDraft()
      .then((d) => {
        // Merge, in case the user already changed something while it loaded.
        if (alive && d) setDraft((cur) => (hasContent(cur) ? cur : { ...d, countryCode: cur.countryCode || d.countryCode }));
      })
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  // Debounced write: typing must not hit the keystore on every character.
  useEffect(() => {
    if (!ready) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void setChunkedJson(MarketKeys.draft, hasContent(draft) ? draft : null);
    }, 600);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [draft, ready]);

  const update = useCallback((patch: Partial<RequestDraft> | ((d: RequestDraft) => Partial<RequestDraft>)) => {
    setDraft((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  }, []);

  const clear = useCallback(() => {
    // Keep the place: the next request is very likely delivered to the same country.
    setDraft((d) => ({ ...EMPTY_DRAFT, countryCode: d.countryCode, regionId: d.regionId, city: d.city }));
    void clearStoredDraft();
  }, []);

  return { draft, ready, update, clear };
}
