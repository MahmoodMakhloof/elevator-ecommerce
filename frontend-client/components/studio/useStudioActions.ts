"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { designHash, errorStatus, isStaleDesignError } from "@/lib/cabin/saved-designs";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";

/** What a signed-out visitor was trying to do when the gate opened. */
export type GateReason = "save" | "share" | "export";

export interface StudioActions {
  /** Saves the design to the customer's account: creates it once, then updates it. */
  save(): Promise<void>;
  /** Task 15 turns this into a share link; until then it only gates and returns null. */
  share(): Promise<string | null>;
  /**
   * True when the visitor is signed in. Otherwise opens the login gate and
   * returns false. If the session has not been checked yet, it returns false,
   * checks it, and opens the gate only when the check says signed out.
   */
  requireAuth(reason: GateReason): boolean;
  gate: { open: boolean; reason: GateReason; close(): void };
  /** A save is in flight (additive: lets the top bar show progress and ignore double clicks). */
  saving: boolean;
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
  const inflight = useRef<Promise<void> | null>(null);

  // Know who is here before the first click, so the gate never flashes for a
  // signed-in customer.
  useEffect(() => {
    if (useAuthStore.getState().sessionState === "unknown") void useAuthStore.getState().fetchUser();
  }, []);

  const openGate = useCallback((r: GateReason) => {
    setReason(r);
    setGateOpen(true);
  }, []);

  /** Resolves true for a signed-in visitor; otherwise gates (or explains) and resolves false. */
  const ensureAuth = useCallback(
    async (r: GateReason): Promise<boolean> => {
      const auth = useAuthStore.getState();
      if (auth.sessionState === "authenticated" && auth.user) return true;
      if (auth.sessionState !== "anonymous") await auth.fetchUser();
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
    (r: GateReason): boolean => {
      const auth = useAuthStore.getState();
      if (auth.sessionState === "authenticated" && auth.user) return true;
      if (auth.sessionState === "anonymous") openGate(r);
      else void ensureAuth(r);
      return false;
    },
    [ensureAuth, openGate],
  );

  const runSave = useCallback(async () => {
    if (!(await ensureAuth("save"))) return;

    const s = useCabinDesignStore.getState();
    const startId = s.savedDesignId;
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
      // Another design was opened (or a new one started) meanwhile: this id isn't its.
      if (useCabinDesignStore.getState().savedDesignId !== startId) return;
      useCabinDesignStore.getState().markSaved(id, hash);
      toast.success(t(recreated ? "save.newCopy" : "save.done"), AT);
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

  const share = useCallback(async (): Promise<string | null> => {
    if (!(await ensureAuth("share"))) return null;
    return null; // Task 15: save if needed, then create the share link.
  }, [ensureAuth]);

  const close = useCallback(() => setGateOpen(false), []);

  return { save, share, requireAuth, gate: { open: gateOpen, reason, close }, saving };
}
