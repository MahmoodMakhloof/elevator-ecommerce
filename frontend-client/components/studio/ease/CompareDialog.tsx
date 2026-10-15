"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Loader2 } from "lucide-react";
import { CabinIllustration } from "@/components/cabin/CabinIllustration";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { diffDesigns, type DiffDesign } from "@/lib/cabin/design-diff";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { CabinCatalog, CabinDesign, CabinOption } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { fill } from "../tools";

/** The design on screen, in the comparison's shape. */
export function currentDiffDesign(): DiffDesign {
  const s = useCabinDesignStore.getState();
  return { ...s.buildInput(), name: s.designName };
}

/** A saved design from the API, in the comparison's shape. */
export function diffDesignOf(d: CabinDesign): DiffDesign {
  return {
    name: d.name ?? null,
    elevatorType: d.elevatorType ?? "PASSENGER",
    ratedLoadKg: d.ratedLoadKg ?? null,
    widthMm: d.widthMm,
    depthMm: d.depthMm,
    heightMm: d.heightMm,
    doorPlacements: (d.doorPlacements ?? []).map((door) => {
      const rest: Partial<typeof door> = { ...door };
      delete rest.id;
      return rest as DiffDesign["doorPlacements"][number];
    }),
    copPlacement: d.copPlacement ?? null,
    layout: d.layout ?? null,
    optionIds: (d.selections ?? []).map((x) => x.optionId),
  };
}

function Preview({ design, catalog, label }: { design: DiffDesign; catalog: CabinCatalog | null; label: string }) {
  const pick = (slot: Parameters<typeof groupForSlot>[1]): CabinOption | null => {
    const g = groupForSlot(catalog, slot);
    return g?.options.find((o) => design.optionIds.includes(o.id)) ?? null;
  };
  return (
    <figure className="min-w-0 space-y-1.5">
      <div className="overflow-hidden rounded-md border border-border bg-muted">
        <CabinIllustration
          widthMm={design.widthMm}
          depthMm={design.depthMm}
          heightMm={design.heightMm}
          wall={pick("WALL")}
          floor={pick("FLOOR")}
          ceiling={pick("CEILING")}
          handrail={pick("HANDRAIL")}
          mirror={pick("MIRROR")}
          className="block aspect-[16/10] w-full"
        />
      </div>
      <figcaption className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground" dir="ltr">
          {design.widthMm} × {design.depthMm}
        </span>
      </figcaption>
    </figure>
  );
}

/** "Compare with saved": the last saved design beside the one on screen, and what changed. */
export function CompareDialog() {
  const t = useStudioText();
  const { locale } = useI18n();
  const open = useStudioEaseStore((s) => s.compareOpen);
  const setOpen = useStudioEaseStore((s) => s.setCompareOpen);
  const lastSaved = useStudioEaseStore((s) => s.lastSaved);
  const savedId = useCabinDesignStore((s) => s.savedDesignId);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const [fetched, setFetched] = useState<{ id: string; design: DiffDesign | null } | null>(null);

  const local = lastSaved && lastSaved.id === savedId ? lastSaved.design : null;
  const remote = fetched && fetched.id === savedId ? fetched : null;
  const saved = local ?? remote?.design ?? null;
  const loading = open && !!savedId && !local && !remote;

  // No local copy (saved on another device, or before this feature): read it from the account.
  useEffect(() => {
    if (!open || !savedId || local) return;
    let live = true;
    apiClient
      .getCabinDesign(savedId)
      .then((d) => live && setFetched({ id: savedId, design: diffDesignOf(d) }))
      .catch(() => live && setFetched({ id: savedId, design: null }));
    return () => {
      live = false;
    };
  }, [open, savedId, local]);

  const current = useMemo(() => (open ? currentDiffDesign() : null), [open]);
  const diff = useMemo(() => (saved && current ? diffDesigns(saved, current, catalog) : []), [saved, current, catalog]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl max-sm:w-[calc(100%-1.5rem)] max-sm:p-4">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowLeftRight className="size-4 text-primary" aria-hidden />
            {t("compare.title")}
          </DialogTitle>
          <DialogDescription>{saved ? (diff.length ? fill(t("compare.changes"), { n: diff.length }) : t("compare.same")) : t("compare.none")}</DialogDescription>
        </DialogHeader>
        {!savedId ? null : !saved ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {loading ? t("compare.loading") : t("compare.none")}
          </p>
        ) : (
          <div className="min-w-0 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Preview design={saved} catalog={catalog} label={t("compare.saved")} />
              {current && <Preview design={current} catalog={catalog} label={t("compare.current")} />}
            </div>
            {diff.length > 0 && (
              <div className="max-h-[38vh] overflow-y-auto rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted text-[11px] text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-2.5 py-1.5 text-start font-medium" />
                      <th scope="col" className="px-2.5 py-1.5 text-start font-medium">{t("compare.saved")}</th>
                      <th scope="col" className="px-2.5 py-1.5 text-start font-medium">{t("compare.current")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {diff.map((d) => (
                      <tr key={d.key} data-diff={d.key}>
                        <th scope="row" className="px-2.5 py-1.5 text-start font-medium text-foreground">{d.label[locale]}</th>
                        <td className="px-2.5 py-1.5 text-muted-foreground line-through decoration-muted-foreground/40">{d.before[locale]}</td>
                        <td className="px-2.5 py-1.5 font-medium text-foreground">{d.after[locale]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
