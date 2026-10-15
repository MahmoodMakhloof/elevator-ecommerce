"use client";

import { useMemo, useState } from "react";
import { Search, Star, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { MaterialCategory } from "@/lib/cabin/appearance";
import {
  categoriesOf,
  COLOR_FAMILY_SWATCH,
  familiesOf,
  filterOptions,
  type ColorFamily,
} from "@/lib/cabin/material-filter";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import type { CabinOptionGroup } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useMaterialFavorites } from "@/lib/store/materialFavorites.store";
import { cn } from "@/lib/utils";
import {
  OptionSwatchGrid,
  type OptionSwatchGridProps,
} from "./OptionSwatchGrid";
import { RecentFinishes } from "../ease/RecentFinishes";

/** Below this many finishes a plain grid reads better than a filter bar. */
const BROWSE_FROM = 10;
const PAGE = 24;

const chip = (active: boolean) =>
  cn(
    "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground",
  );

/**
 * A finish group as a browsable library: search (both languages and tags),
 * category and colour filters, favourites and paging. Small groups fall back
 * to the plain swatch grid. The selected finish stays selected when it is
 * filtered out of view.
 */
export function MaterialBrowser(
  props: Omit<OptionSwatchGridProps, "visibleIds" | "favorites"> & {
    group: CabinOptionGroup;
  },
) {
  const { group } = props;
  const t = useStudioText();
  const favIds = useMaterialFavorites((s) => s.ids);
  const toggleFav = useMaterialFavorites((s) => s.toggle);
  const stored = useCabinDesignStore((s) => s.selections[group.id]);
  // Controlled (a per-wall finish): the given value is the selection.
  const selected = props.onChoose ? (props.value ? [props.value] : []) : stored;
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<MaterialCategory | null>(null);
  const [family, setFamily] = useState<ColorFamily | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const favorites = useMemo(() => new Set(favIds), [favIds]);
  const categories = useMemo(
    () => categoriesOf(group.options),
    [group.options],
  );
  const families = useMemo(() => familiesOf(group.options), [group.options]);
  const matches = useMemo(
    () =>
      filterOptions(group.options, {
        query,
        category,
        family,
        favoritesOnly,
        favorites,
      }),
    [group.options, query, category, family, favoritesOnly, favorites],
  );
  const fav = { has: (id: string) => favorites.has(id), toggle: toggleFav };

  // "Recently used" sits on top of every finish picker (components/studio/ease).
  const recentRow = <RecentFinishes group={group} value={props.value} onChoose={props.onChoose} />;
  if (group.options.length < BROWSE_FROM)
    return (
      <div className="space-y-2.5">
        {recentRow}
        <OptionSwatchGrid {...props} favorites={fav} />
      </div>
    );

  const filtered = !!(query || category || family || favoritesOnly);
  const clear = () => {
    setQuery("");
    setCategory(null);
    setFamily(null);
    setFavoritesOnly(false);
    setLimit(PAGE);
  };
  // Keep the chosen finish on the first page so it is always visible and reachable.
  const chosenId = selected?.[0];
  const ordered =
    chosenId && matches.some((o) => o.id === chosenId)
      ? [
          matches.find((o) => o.id === chosenId)!,
          ...matches.filter((o) => o.id !== chosenId),
        ]
      : matches;
  const page = ordered.slice(0, limit);

  return (
    <div className="space-y-3">
      {recentRow}
      <label className="relative block">
        <span className="sr-only">{t("browser.search")}</span>
        <Search
          aria-hidden
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
          placeholder={t("browser.searchPlaceholder")}
          className="h-9 ps-9"
        />
      </label>

      <div
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5"
        role="toolbar"
        aria-label={t("browser.search")}
      >
        <button
          type="button"
          className={chip(!category && !favoritesOnly)}
          aria-pressed={!category && !favoritesOnly}
          onClick={() => {
            setCategory(null);
            setFavoritesOnly(false);
            setLimit(PAGE);
          }}
        >
          {t("browser.all")}
        </button>
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            className={chip(category === c)}
            aria-pressed={category === c}
            onClick={() => {
              setCategory(category === c ? null : c);
              setLimit(PAGE);
            }}
          >
            {t(`category.${c}` as StudioKey)}
          </button>
        ))}
        <button
          type="button"
          className={chip(favoritesOnly)}
          aria-pressed={favoritesOnly}
          onClick={() => {
            setFavoritesOnly(!favoritesOnly);
            setLimit(PAGE);
          }}
        >
          <Star
            aria-hidden
            className="size-3"
            fill={favoritesOnly ? "currentColor" : "none"}
          />
          {t("browser.favorites")}
        </button>
      </div>

      {families.length > 1 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={t("browser.colors")}
        >
          {families.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={family === f}
              aria-label={t(`color.${f}` as StudioKey)}
              title={t(`color.${f}` as StudioKey)}
              onClick={() => {
                setFamily(family === f ? null : f);
                setLimit(PAGE);
              }}
              className={cn(
                "size-6 rounded-full border border-border-strong/60 outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring",
                family === f &&
                  "ring-2 ring-ring ring-offset-2 ring-offset-card",
              )}
              style={{ backgroundColor: COLOR_FAMILY_SWATCH[f] }}
            />
          ))}
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span aria-live="polite">
          {t("browser.count").replace("{n}", String(matches.length))}
        </span>
        {filtered && (
          <button
            type="button"
            onClick={clear}
            className="inline-flex items-center gap-1 rounded font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X aria-hidden className="size-3" />
            {t("browser.clear")}
          </button>
        )}
      </div>

      {page.length ? (
        <OptionSwatchGrid
          {...props}
          visibleIds={page.map((o) => o.id)}
          favorites={fav}
        />
      ) : (
        <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
          {t("browser.noResults")}
        </p>
      )}

      {ordered.length > limit && (
        <button
          type="button"
          onClick={() => setLimit(limit + PAGE)}
          className="h-9 w-full rounded-lg border border-border text-xs font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("browser.showMore")} ({ordered.length - limit})
        </button>
      )}
    </div>
  );
}
