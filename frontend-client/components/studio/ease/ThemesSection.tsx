"use client";

import { useMemo } from "react";
import { Check, Dices } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { designFieldsOf, normalizeDesign } from "@/lib/cabin/layout";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { resolveSurprise, resolveTheme, THEMES, type ThemeDef, type ThemeResult } from "@/lib/cabin/themes";
import type { CabinCatalog, CabinOption } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { applyThemeResult } from "@/lib/store/designTransactions";
import { useStudioEaseStore } from "@/lib/store/studioEase.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { undoToast } from "../panels/shared";
import { fill } from "../tools";
import { ThemePreview, type ThemePreviewLook } from "./ThemePreview";

function optionById(catalog: CabinCatalog | null, id: string | null | undefined): CabinOption | null {
  if (!id || !catalog) return null;
  for (const g of catalog.groups) {
    const o = g.options.find((x) => x.id === id);
    if (o) return o;
  }
  return null;
}

/** What a resolved theme looks like, for its card. */
export function lookOf(theme: ThemeDef, r: ThemeResult | null, catalog: CabinCatalog | null): ThemePreviewLook {
  const pick = (role: keyof ThemeResult["picks"]) => optionById(catalog, r?.picks[role] ?? null);
  const split = theme.split;
  return {
    wall: pick("wall"),
    accent: pick("accentWall"),
    lower: split ? pick("lowerBand") : null,
    splitAt: split ? split.heightMm / 2400 : 0.4,
    floor: pick("floor"),
    ceiling: pick("ceiling"),
    handrail: pick("handrail"),
    mirror: theme.mirror,
    temperature: theme.lighting.temperature,
    cove: theme.lighting.cove,
    palette: theme.palette,
  };
}

/** Applies a resolved theme as one undo step, with an Undo toast. */
export function useApplyTheme() {
  const t = useStudioText();
  const { locale } = useI18n();
  return (theme: ThemeDef, result: ThemeResult) => {
    if (!applyThemeResult(result)) return;
    // A style chooses the walls, floor and ceiling: those steps count as done.
    const ease = useStudioEaseStore.getState();
    for (const tool of ["walls", "floor", "ceiling"] as const) ease.markVisited(tool);
    const msg = theme.id.startsWith("surprise") ? t("themes.surprised") : fill(t("themes.applied"), { name: theme.name[locale] });
    undoToast(result.skipped.some((r) => r === "wall" || r === "floor") ? `${msg} ${t("themes.partial")}` : msg, t("action.undo"));
  };
}

/** Resolve «فاجئني» with a fresh seed against the design in the store. */
export function surpriseNow() {
  const s = useCabinDesignStore.getState();
  if (!s.catalog) return null;
  const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  return resolveSurprise(seed, { catalog: s.catalog, selections: s.selections, doors: s.doors, cop: s.cop });
}

/**
 * «ستايلات جاهزة»: a strip of ready styles drawn as little cabins, and
 * «فاجئني». Simple mode shows it first in References; Pro shows it too.
 */
export function ThemesSection({ className }: { className?: string }) {
  const t = useStudioText();
  const { locale } = useI18n();
  const catalog = useCabinDesignStore((s) => s.catalog);
  const selections = useCabinDesignStore((s) => s.selections);
  const doors = useCabinDesignStore((s) => s.doors);
  const cop = useCabinDesignStore((s) => s.cop);
  const layout = useCabinDesignStore((s) => s.layout);
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const apply = useApplyTheme();

  const resolved = useMemo(
    () => THEMES.map((theme) => ({ theme, result: catalog ? resolveTheme(theme, { catalog, selections, doors, cop }) : null })),
    [catalog, selections, doors, cop],
  );
  const current = useMemo(() => {
    const dims = useCabinDesignStore.getState().dimensions;
    const mine = JSON.stringify([selections, normalizeDesign(designFieldsOf(useCabinDesignStore.getState().effectiveLayout()), dims)]);
    return resolved.find(
      ({ result }) => result && JSON.stringify([result.selections, normalizeDesign(result.design, dims)]) === mine,
    )?.theme.id;
    // layout drives effectiveLayout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved, selections, layout]);

  return (
    <section aria-labelledby="studio-themes-title" data-studio-themes className={cn("space-y-2.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 id="studio-themes-title" className="text-sm font-semibold text-foreground">
            {t("themes.title")}
          </h3>
          {!pro && <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{t("themes.hint")}</p>}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          // Phones: a full 44px target, beside the title where the thumb reaches it.
          className="h-8 shrink-0 gap-1.5 px-2.5 text-xs max-lg:h-11 max-lg:rounded-full max-lg:px-4 max-lg:text-sm"
          disabled={!catalog}
          title={t("themes.surpriseHint")}
          onClick={() => {
            const r = surpriseNow();
            if (r) apply(r.theme, r);
          }}
        >
          <Dices aria-hidden className="size-4" />
          {t("themes.surprise")}
        </Button>
      </div>
      <ul
        // The phone inspector pads 16px, desktop 20px: bleed to the sheet's edges on both.
        className="-mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1.5 [scrollbar-width:thin] max-lg:-mx-4 max-lg:scroll-px-4 max-lg:px-4 max-lg:[scrollbar-width:none]"
        aria-label={t("themes.title")}
      >
        {resolved.map(({ theme, result }) => {
          const on = current === theme.id;
          return (
            <li key={theme.id} className="w-[136px] shrink-0 snap-start max-lg:w-[44%] max-lg:min-w-[150px] max-lg:max-w-[180px]">
              <button
                type="button"
                aria-pressed={on}
                aria-label={fill(t("themes.apply"), { name: theme.name[locale] })}
                disabled={!result}
                onClick={() => result && apply(theme, result)}
                className={cn(
                  "group flex w-full flex-col overflow-hidden rounded-lg border bg-card text-start shadow-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                  on ? "border-primary ring-1 ring-primary max-lg:ring-2" : "border-border hover:border-border-strong",
                )}
              >
                <span className="relative block aspect-[16/10] w-full overflow-hidden bg-muted">
                  <ThemePreview look={lookOf(theme, result, catalog)} className="size-full transition-transform duration-300 group-hover:scale-105" />
                  {on && (
                    <span className="absolute end-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs max-lg:size-6">
                      <Check className="size-3" strokeWidth={3} aria-hidden />
                    </span>
                  )}
                </span>
                <span className="block px-2 py-1.5">
                  <span className="block truncate text-xs font-semibold text-foreground">{theme.name[locale]}</span>
                  <span className="line-clamp-2 block text-[10px] leading-snug text-muted-foreground max-lg:text-[11px]">{theme.blurb[locale]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
