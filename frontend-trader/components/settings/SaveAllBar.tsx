"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ButtonLoading } from "@/components/ui/loading";
import { useI18n } from "@/lib/i18n";

/**
 * One sticky «احفظ الكل» bar for the «الشركة» tab. Every section keeps its own
 * save (its own API call and validation); a section registers here with its
 * dirty flag and its existing save handler, and the bar runs the dirty ones in
 * order. No API changes.
 */
interface Entry {
  dirty: boolean;
  save: () => Promise<unknown>;
}

interface Ctx {
  register: (id: string, entry: Entry) => void;
  unregister: (id: string) => void;
}

const SaveAllContext = createContext<Ctx | null>(null);

/** A section reports whether it has unsaved edits and how to save them. */
export function useSaveAllSection(id: string, dirty: boolean, save: () => Promise<unknown>) {
  const ctx = useContext(SaveAllContext);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    if (!ctx) return;
    ctx.register(id, { dirty, save: () => saveRef.current() });
    return () => ctx.unregister(id);
  }, [ctx, id, dirty]);
}

export function SaveAllProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const s = t.settings.split;
  const entries = useRef(new Map<string, Entry>());
  const [dirtyIds, setDirtyIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const sync = useCallback(() => {
    const next = [...entries.current].filter(([, e]) => e.dirty).map(([id]) => id);
    setDirtyIds((prev) => (prev.join("|") === next.join("|") ? prev : next));
  }, []);
  const register = useCallback(
    (id: string, entry: Entry) => {
      entries.current.set(id, entry);
      sync();
    },
    [sync],
  );
  const unregister = useCallback(
    (id: string) => {
      entries.current.delete(id);
      sync();
    },
    [sync],
  );
  const ctx = useMemo(() => ({ register, unregister }), [register, unregister]);

  const saveAll = async () => {
    setSaving(true);
    try {
      for (const id of dirtyIds) {
        const entry = entries.current.get(id);
        if (entry) await entry.save();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <SaveAllContext.Provider value={ctx}>
      {children}
      {dirtyIds.length > 0 ? (
        <div
          role="region"
          aria-label={s.unsaved}
          className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/85 sm:mx-0 sm:rounded-md sm:border"
        >
          <p className="text-sm font-medium text-foreground" aria-live="polite">
            {s.unsaved}
          </p>
          <Button variant="electric" onClick={() => void saveAll()} disabled={saving} aria-busy={saving}>
            {saving ? <ButtonLoading /> : <Save aria-hidden="true" />}
            {saving ? t.common.saving : s.saveAll}
          </Button>
        </div>
      ) : null}
    </SaveAllContext.Provider>
  );
}
