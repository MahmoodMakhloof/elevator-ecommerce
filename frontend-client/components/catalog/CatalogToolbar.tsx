"use client";

import { useI18n } from "@/lib/i18n";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Search, X, SlidersHorizontal, LayoutGrid, Rows3, Filter } from "lucide-react";

export type CatalogSort = "latest" | "price-asc" | "price-desc";
export type CatalogViewMode = "grid" | "list";

export interface CatalogToolbarProps {
  search: string;
  onSearchChange: (search: string) => void;
  sort: CatalogSort;
  onSortChange: (sort: CatalogSort) => void;
  view: CatalogViewMode;
  onViewChange: (view: CatalogViewMode) => void;
  /** Refinements in effect (category, stock, brand, price) — badge on the phone trigger. */
  activeFilterCount: number;
  onOpenFilters: () => void;
}

/**
 * Search + sort + view toggle. On phones the row also carries the trigger for
 * the filter sheet; from `lg` the filters live in the sticky sidebar instead.
 */
export function CatalogToolbar({
  search,
  onSearchChange,
  sort,
  onSortChange,
  view,
  onViewChange,
  activeFilterCount,
  onOpenFilters,
}: CatalogToolbarProps) {
  const { t, locale } = useI18n();

  const viewButton = (mode: CatalogViewMode) =>
    cn(
      "h-9 w-9 rounded",
      view === mode
        ? "bg-card text-foreground shadow-xs hover:bg-card"
        : "text-muted-foreground hover:text-foreground"
    );

  return (
    <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap lg:gap-3">
      {/* Search */}
      <div className="relative basis-full lg:basis-auto lg:flex-1">
        <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground start-3.5" />
        <Input
          placeholder={t.items.searchPlaceholder}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label={t.items.searchPlaceholder}
          className="ps-10 pe-12"
        />
        {search && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onSearchChange("")}
            className="absolute top-1/2 h-11 w-11 -translate-y-1/2 text-muted-foreground end-0 hover:bg-transparent hover:text-foreground"
            aria-label={locale === "ar" ? "مسح البحث" : "Clear search"}
          >
            <X />
          </Button>
        )}
      </div>

      {/* Phone/tablet filter trigger */}
      <Button
        variant="outline"
        className="h-11 min-w-0 flex-1 lg:hidden"
        onClick={onOpenFilters}
      >
        <Filter />
        {t.items.filters}
        {activeFilterCount > 0 && (
          <Badge variant="primary" className="min-w-5 justify-center px-1.5 tabular-nums">
            {activeFilterCount}
          </Badge>
        )}
      </Button>

      {/* Sort */}
      <Select value={sort} onValueChange={(value: CatalogSort) => onSortChange(value)}>
        <SelectTrigger
          aria-label={t.items.sortBy}
          className="min-w-0 flex-1 gap-2 px-3 lg:w-56 lg:flex-none"
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="latest">{t.items.sortOptions.newest}</SelectItem>
          <SelectItem value="price-asc">{t.items.sortOptions.priceAsc}</SelectItem>
          <SelectItem value="price-desc">{t.items.sortOptions.priceDesc}</SelectItem>
        </SelectContent>
      </Select>

      {/* View toggle */}
      <div className="hidden h-11 shrink-0 items-center gap-1 rounded border border-border bg-surface p-1 sm:flex">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onViewChange("grid")}
          aria-label={locale === "ar" ? "عرض شبكي" : "Grid view"}
          aria-pressed={view === "grid"}
          className={viewButton("grid")}
        >
          <LayoutGrid />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onViewChange("list")}
          aria-label={locale === "ar" ? "عرض قائمة" : "List view"}
          aria-pressed={view === "list"}
          className={viewButton("list")}
        >
          <Rows3 />
        </Button>
      </div>
    </div>
  );
}
