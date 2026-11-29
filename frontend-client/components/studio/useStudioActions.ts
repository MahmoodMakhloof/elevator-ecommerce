"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { authDecision, designHash, errorStatus, isStaleDesignError, shareUrl } from "@/lib/cabin/saved-designs";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { isInMontraApp, postToApp } from "@/lib/studio/app-bridge";

/** What a signed-out visitor was trying to do when the gate opened. */
export type GateReason = "save" | "share" | "export";

export interface StudioActions {
  /** Saves the design to the customer's account: creates it once, then updates it. */
  save(): Promise<void>;
  /**
   * Saves first when the design was never saved or changed since, then turns
   * on its share link. Null when signed out (the gate opens) or anything failed
   * (a toast says why).
   */
  share(): Promise<SharedLink | null>;
  /**
   * True when the visitor is signed in (and runs `onAllowed`). A known
   * signed-out visitor gets the login gate and false. If the session has not
   * been checked yet it returns false, awaits the check, then runs `onAllowed`
   * when signed in or opens the gate when not — so no click is lost.
   */
  requireAuth(reason: GateReason, onAllowed?: () => void): boolean;
  gate: { open: boolean; reason: GateReason; close(): void };
  /** A save is in flight (additive: lets the top bar show progress and ignore double clicks). */
  saving: boolean;
  /** A share (save + link) is in flight. */
  sharing: boolean;
  /**
   * Montra app only (lib/studio/app-bridge.ts): saves the design when it was
   * never saved or changed since, then posts `order-request` so the app
   * confirms and submits it natively. Does nothing on the website.
   */
  orderInApp(): Promise<void>;
}

/**
 * Inside the Montra app, what the studio's Order buttons run instead of
 * opening /design-cabin/review (StudioWorkspace provides it there). Null on
 * the website: the buttons keep navigating.
 */
export const StudioAppOrderContext = createContext<(() => void) | null>(null);

/** The app's order action, or null on the website. */
export function useStudioAppOrder(): (() => void) | null {
  return useContext(StudioAppOrderContext);
}

/** A design's public link, and which saved design it belongs to (for Stop sharing). */
export interface SharedLink {
  url: string;
  designId: string;
}

/** Studio notices sit bottom-centre, clear of the top bar's price and Order. */
const AT = { position: "bottom-center" } as const;

/** `designHash` of the design as it stands now — what Save would send. */
export function currentDesignHash(): string {
  const s = useCabinDesignStore.getState();
  return designHash(s.buildInput(), s.designName);
}

/**
 * Save / share / export behind a free-account gate. Anyone can design; saving,
 * sharing and exporting need a signed-in customer.
 */
export function useStudioActions(): StudioActions {
  const t = useStudioText();
  const [gateOpen, setGateOpen] = useState(false);
  const [reason, setReason] = useState<GateReason>("save");
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const sharingRef = useRef(false);
  const orderingRef = useRef(false);
  const inflight = useRef<Promise<void> | null>(null);

  // Know who is here before the first click, so the gate never flashes for a
  // signed-in customer.
  useEffect(() => {
    if (useAuthStore.getState().sessionState === "unknown") void useAuthStore.getState().fetchUser();
  }, []);

  const openGate = useCallback((r: GateReason) => {
    // In the Montra app the sign-in is native: the app opens it and reloads the
    // studio with the session (the design stays in local storage).
    if (isInMontraApp()) {
      postToApp({ type: "auth-required" });
      return;
    }
    setReason(r);
    setGateOpen(true);
  }, []);

  /** Resolves true for a signed-in visitor; otherwise gates (or explains) and resolves false. */
  const ensureAuth = useCallback(
    async (r: GateReason): Promise<boolean> => {
      const auth = useAuthStore.getState();
      const decision = authDecision(auth.sessionState, !!auth.user);
      if (decision === "allow") return true;
      if (decision === "check") await auth.fetchUser();
      const state = useAuthStore.getState().sessionState;
      if (state === "authenticated") return true;
      if (state === "unreachable") {
        // The session may be fine; the server just didn't answer. Don't ask them to sign in again.
        toast.error(t("save.offline"), AT);
        return false;
      }
      openGate(r);
      return false;
    },
    [openGate, t],
  );

  const requireAuth = useCallback(
    (r: GateReason, onAllowed?: () => void): boolean => {
      const auth = useAuthStore.getState();
      const decision = authDecision(auth.sessionState, !!auth.user);
      if (decision === "allow") {
        onAllowed?.();
        return true;
      }
      if (decision === "gate") openGate(r);
      else void ensureAuth(r).then((ok) => ok && onAllowed?.());
      return false;
    },
    [ensureAuth, openGate],
  );

  const runSave = useCallback(async () => {
    if (!(await ensureAuth("save"))) return;

    const s = useCabinDesignStore.getState();
    const startId = s.savedDesignId;
    const startEpoch = s.designEpoch;
    const name = s.designName.trim();
    const input = s.buildInput();
    // Hash what is sent, not the store afterwards: an edit made while the
    // request is in flight must still read as unsaved.
    const hash = designHash(input, name);

    try {
      let id = startId;
      let recreated = false;
      if (id) {
        try {
          await apiClient.updateCabinDesign(id, { ...input, name });
        } catch (err) {
          // Ordered (no longer a draft) or deleted: keep the work as a new design.
          if (!isStaleDesignError(err)) throw err;
          id = null;
          recreated = true;
        }
      }
      if (!id) {
        const created = await apiClient.createCabinDesign({ ...input, ...(name ? { name } : {}) });
        id = created.id;
      }
      // Another design was opened, or a new one started, meanwhile: this id isn't its.
      const now = useCabinDesignStore.getState();
      if (now.designEpoch !== startEpoch || now.savedDesignId !== startId) return;
      useCabinDesignStore.getState().markSaved(id, hash);
      if (isInMontraApp()) {
        postToApp({ type: "design-saved", designId: id });
        // The app confirms a plain save natively; only the "kept as a new copy" news is the page's to tell.
        if (recreated) toast.success(t("save.newCopy"), AT);
      } else {
        toast.success(t(recreated ? "save.newCopy" : "save.done"), AT);
      }
    } catch (err) {
      const status = errorStatus(err);
      if (status === 401) {
        void useAuthStore.getState().fetchUser();
        openGate("save");
      } else if (status === 403) {
        toast.error(t("save.customerOnly"), AT);
      } else if (!status) {
        toast.error(t("save.offline"), AT);
      } else {
        const message = (err as { response?: { data?: { message?: unknown } } }).response?.data?.message;
        toast.error(typeof message === "string" ? message : t("save.failed"), AT);
      }
    }
  }, [ensureAuth, openGate, t]);

  const save = useCallback(async () => {
    // One save at a time: a double click must not create two designs.
    if (inflight.current) return inflight.current;
    setSaving(true);
    const run = runSave().finally(() => {
      inflight.current = null;
      setSaving(false);
    });
    inflight.current = run;
    return run;
  }, [runSave]);

  /**
   * The saved design's id once what is on screen is saved: saves first when it
   * was never saved or changed since. Null when that save failed (its toast
   * already said why) or another design took over meanwhile. Call after the
   * auth check.
   */
  const ensureSaved = useCallback(async (): Promise<string | null> => {
    const before = useCabinDesignStore.getState();
    const hash = currentDesignHash();
    if (!before.savedDesignId || before.savedHash !== hash) {
      const epoch = before.designEpoch;
      await save();
      // A save already in flight when this was asked sent an older state: save once more.
      const mid = useCabinDesignStore.getState();
      const savedSomething = mid.savedHash !== before.savedHash; // false: that save failed
      if (mid.designEpoch === epoch && savedSomething && mid.savedHash !== hash) await save();
      const after = useCabinDesignStore.getState();
      // The save failed (its toast already said why), or another design took over meanwhile.
      const upToDate = after.savedHash === hash || after.savedHash === currentDesignHash();
      if (after.designEpoch !== epoch || !after.savedDesignId || !upToDate) return null;
    }
    return useCabinDesignStore.getState().savedDesignId;
  }, [save]);

  const share = useCallback(async (): Promise<SharedLink | null> => {
    if (sharingRef.current) return null;
    sharingRef.current = true;
    setSharing(true);
    try {
      if (!(await ensureAuth("share"))) return null;

      // The link shows what is saved, so save first when that isn't what's on screen.
      const designId = await ensureSaved();
      if (!designId) return null;
      try {
        const { token } = await apiClient.shareCabinDesign(designId);
        return { url: shareUrl(window.location.origin, token), designId };
      } catch (err) {
        const status = errorStatus(err);
        if (status === 401) {
          void useAuthStore.getState().fetchUser();
          openGate("share");
        } else {
          toast.error(t(status ? "share.failed" : "save.offline"), AT);
        }
        return null;
      }
    } finally {
      sharingRef.current = false;
      setSharing(false);
    }
  }, [ensureAuth, ensureSaved, openGate, t]);

  const orderInApp = useCallback(async () => {
    if (!isInMontraApp() || orderingRef.current) return;
    orderingRef.current = true;
    try {
      // Signed out: the gate posts `auth-required` and the app takes over.
      if (!(await ensureAuth("save"))) return;
      // The app orders what is saved, so save first when that isn't what's on screen.
      const designId = await ensureSaved();
      if (designId) postToApp({ type: "order-request", designId });
    } finally {
      orderingRef.current = false;
    }
  }, [ensureAuth, ensureSaved]);

  const close = useCallback(() => setGateOpen(false), []);

  return { save, share, requireAuth, gate: { open: gateOpen, reason, close }, saving, sharing, orderInApp };
}
