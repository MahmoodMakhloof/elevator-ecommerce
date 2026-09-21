"use client";

import { useCallback, useEffect, useState } from "react";
import type { CreateServiceRequestInput } from "@/lib/services/types";

const DRAFT_KEY = "montra.serviceBooking.v1";

/**
 * The wizard's in-progress form data plus `_step`, the last step the
 * customer was on. `_step` is what lets the wizard resume at step 4 after a
 * login round-trip (see `BookServiceContent`'s submit handler).
 *
 * Deliberately excludes anything non-serializable: no `File` objects and no
 * receipt data. Photos are only added here once `uploadImage` has returned a
 * URL (see `StepElevator`); the step-4 receipt file never touches the draft
 * at all — it stays in local component state until it's uploaded at submit
 * time, per the controller ruling.
 */
export interface BookingDraft extends Partial<CreateServiceRequestInput> {
  _step?: number;
}

function readDraft(): BookingDraft {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as BookingDraft) : {};
  } catch {
    return {};
  }
}

function writeDraft(draft: BookingDraft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // sessionStorage unavailable (private mode, quota, etc.) — the wizard
    // still works in-memory for this page view, it just won't survive a
    // reload or the login round-trip.
  }
}

function clearDraftStorage() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function useBookingDraft() {
  const [draft, setDraft] = useState<BookingDraft>({});
  // sessionStorage isn't available during SSR/first paint; `hydrated` tells
  // callers once the real (possibly restored) draft has loaded, so they
  // don't act on an empty draft that's about to be overwritten.
  const [hydrated, setHydrated] = useState(false);

  // sessionStorage is a browser-only external system with no change events
  // for same-tab writes, so there's no store to subscribe to (ruling out
  // useSyncExternalStore) and no way to seed useState's initializer without
  // breaking SSR (window/sessionStorage don't exist server-side). Reading it
  // once on mount, in an effect, is the correct escape hatch here.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(readDraft());
    setHydrated(true);
  }, []);

  const update = useCallback((patch: Partial<BookingDraft>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      writeDraft(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    clearDraftStorage();
    setDraft({});
  }, []);

  return { draft, hydrated, update, clear };
}
