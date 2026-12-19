"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { Check, MapPinned } from "lucide-react";

import { ErrorState, LoadingState, SearchInput, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useSaveAllSection } from "./SaveAllBar";

interface Zone {
  id: string;
  name: string;
  nameAr?: string | null;
  ordersEnabled?: boolean;
}

interface MySection {
  sectionId: string;
  isActive: boolean;
}

/**
 * «مناطق التغطية»: the governorates this store serves for store orders — the business
 * app's trader/coverage screen on the portal. GET /traders/me/sections, saved with
 * POST /traders/me/sections (replaces the list, all active); an empty list means
 * "every governorate", as on the backend. Open-market countries are separate.
 */
export function CoverageCard() {
  const { t, locale } = useI18n();
  const c = t.settings.coverage;
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    Promise.all([apiClient.getDeliveryZones("EG"), apiClient.getMySections() as Promise<MySection[]>]).then(
      ([all, mine]) => {
        if (cancelled) return;
        const ids = new Set((Array.isArray(mine) ? mine : []).filter((s) => s.isActive).map((s) => s.sectionId));
        setZones((Array.isArray(all) ? all : []).filter((z) => z.isActive !== false));
        setSelected(ids);
        setSaved(new Set(ids));
      },
      (err: unknown) => !cancelled && setError(err),
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const label = (z: Zone) => (locale === "ar" ? z.nameAr || z.name : z.name || z.nameAr || "");
  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (zones ?? []).filter((z) => !q || z.name.toLowerCase().includes(q) || (z.nameAr ?? "").includes(search.trim()));
  }, [zones, search]);

  const dirty = selected !== null && (selected.size !== saved.size || [...selected].some((id) => !saved.has(id)));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const rows = (await apiClient.updateMySections([...selected])) as MySection[] | undefined;
      const ids = Array.isArray(rows) ? new Set(rows.filter((s) => s.isActive).map((s) => s.sectionId)) : new Set(selected);
      setSelected(ids);
      setSaved(new Set(ids));
      toast.success(c.saved);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  useSaveAllSection("coverage", dirty, save);

  return (
    <Section
      collapsible
      defaultOpen={false}
      title={c.title}
      description={c.intro}
      icon={<MapPinned />}
      actions={
        selected ? (
          <Button size="sm" variant="electric" onClick={() => void save()} disabled={saving || !dirty} aria-busy={saving}>
            {saving ? <ButtonLoading /> : <Check aria-hidden="true" />}
            {interpolate(c.save, { count: selected.size })}
          </Button>
        ) : undefined
      }
    >
      {error ? (
        <ErrorState compact error={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : !zones || !selected ? (
        <LoadingState variant="list" count={4} />
      ) : (
        <div className="flex flex-col gap-4">
          <p className={cn("text-sm", selected.size ? "text-muted-foreground" : "font-medium text-warning")} aria-live="polite">
            {selected.size ? interpolate(c.count, { count: selected.size }) : c.all}
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border bg-card px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={selected.size === 0}
              onChange={(e) => setSelected(e.target.checked ? new Set() : new Set(zones.map((z) => z.id)))}
            />
            {c.allToggle}
          </label>
          <SearchInput value={search} onChange={setSearch} placeholder={c.search} />
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((z) => {
              const on = selected.has(z.id);
              return (
                <li key={z.id}>
                  <label
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 text-sm transition-colors duration-200 focus-within:ring-2 focus-within:ring-ring",
                      on ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-surface",
                    )}
                  >
                    <input type="checkbox" className="size-4 accent-primary" checked={on} onChange={() => toggle(z.id)} />
                    <span className="flex-1">{label(z)}</span>
                    {z.ordersEnabled === false ? <span className="text-xs text-muted-foreground">{c.closed}</span> : null}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Section>
  );
}
