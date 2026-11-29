/**
 * The part-request draft: everything the customer entered, kept in memory
 * and mirrored to the device so it survives the sign-in modal, the app being
 * killed by Android on a cheap phone, or a restart. Cleared after sending.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_REQUEST_IMAGES } from '@montra/core';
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
};

let keySeq = 0;
export function newPhotoKey(): string {
  keySeq += 1;
  return `p${Date.now().toString(36)}${keySeq}`;
}

/** True when the draft holds something worth offering to continue (place alone is not). */
export function hasContent(d: RequestDraft | null | undefined): boolean {
  if (!d) return false;
  return !!(d.title.trim() || d.description.trim() || d.photos.length || d.voiceUri || d.brand.trim());
}

function sanitize(raw: Partial<RequestDraft> | null): RequestDraft {
  if (!raw || typeof raw !== 'object') return EMPTY_DRAFT;
  const photos = Array.isArray(raw.photos)
    ? raw.photos.filter((p): p is DraftPhoto => !!p && typeof p.localUri === 'string' && typeof p.key === 'string')
    : [];
  return { ...EMPTY_DRAFT, ...raw, photos: photos.slice(0, MAX_REQUEST_IMAGES) };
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
