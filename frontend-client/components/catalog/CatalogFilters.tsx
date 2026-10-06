"use client";

import { useI18n } from "@/lib/i18n";
import type { Category } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { formatCurrency, cn } from "@/lib/utils";
import { Search, X, PackageCheck, Tag, Layers } from "lucide-react";

/* ---------- Filter rail (shared between the desktop sidebar + the phone sheet) ---------- */

export interface CatalogFiltersProps {
  categories: Category[];
  categoryId: string;
  onCategoryChange: (categoryId: string) => void;
  priceBounds: [number, number];
  activePrice: [number, number];
  onPriceChange: (range: [number, number]) => void;
  inStockOnly: boolean;
  onToggleInStock: () => void;
  brands: string[];
  selectedBrand: string;
  onBrandChange: (brand: string) => void;
  hasActiveFilters: boolean;
  onReset: () => void;
  /** The phone sheet carries its own reset in the footer. */
  showReset?: boolean;
}

const railRow =
  "h-auto min-h-11 w-full justify-between gap-2 px-3 py-2 text-start font-normal lg:min-h-9";

export function CatalogFilters({
  categories,
  categoryId,
  onCategoryChange,
  priceBounds,
  activePrice,
  onPriceChange,
  inStockOnly,
  onToggleInStock,
  brands,
  selectedBrand,
  onBrandChange,
  hasActiveFilters,
  onReset,
  showReset = true,
}: CatalogFiltersProps) {
  const { t, locale, dir } = useI18n();

  return (
    <div className="space-y-6">
      {/* Categories */}
      <div className="space-y-3">
        <h3 className="flex items-center gap-2 text-small font-semibold text-foreground">
          <Layers className="h-4 w-4 text-muted-foreground" />
          {t.items.category}
        </h3>
        <div className="space-y-1">
          <Button
            variant="ghost"
            aria-pressed={!categoryId}
            onClick={() => onCategoryChange("")}
            className={cn(
              railRow,
              !categoryId
                ? "bg-accent font-semibold text-accent-foreground hover:bg-accent"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t.items.allCategories}
          </Button>
          {categories.map((category) => {
            const children = category.children ?? [];
            const active = categoryId === category.id;
            const childActive = children.some((c) => c.id === categoryId);
            // Items hang off leaf categories, so a parent's own count is 0.
            // Roll the children up, or the whole tree reads as empty.
            const count =
              children.length > 0
                ? children.reduce((sum, c) => sum + (c._count?.items ?? 0), 0)
                : category._count?.items ?? 0;
            return (
              <div key={category.id} className="space-y-0.5">
                <Button
                  variant="ghost"
                  aria-pressed={active}
                  onClick={() => onCategoryChange(category.id)}
                  className={cn(
                    railRow,
                    active
                      ? "bg-accent font-semibold text-accent-foreground hover:bg-accent"
                      : childActive
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span className="min-w-0 truncate">
                    {locale === "ar" ? category.nameAr || category.name : category.name}
                  </span>
                  {count > 0 && (
                    <span className="shrink-0 text-caption font-normal text-muted-foreground tabular-nums">
                      {count}
                    </span>
                  )}
                </Button>

                {/* Subcategories, revealed once this branch is the active one. */}
                {(active || childActive) && children.length > 0 && (
                  <div className="ms-3 space-y-0.5 border-s border-border ps-2">
                    {children.map((child) => {
                      const childIsActive = categoryId === child.id;
                      return (
                        <Button
                          key={child.id}
                          variant="ghost"
                          aria-pressed={childIsActive}
                          onClick={() => onCategoryChange(child.id)}
                          className={cn(
                            railRow,
                            childIsActive
                              ? "bg-accent font-semibold text-accent-foreground hover:bg-accent"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <span className="min-w-0 truncate">
                            {locale === "ar" ? child.nameAr || child.name : child.name}
                          </span>
                          {typeof child._count?.items === "number" && (
                            <span className="shrink-0 text-caption font-normal text-muted-foreground tabular-nums">
                              {child._count.items}
                            </span>
                          )}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Price range */}
      {priceBounds[1] > priceBounds[0] && (
        <div className="space-y-4 border-t border-border pt-6">
          <h3 className="flex items-center gap-2 text-small font-semibold text-foreground">
            <Tag className="h-4 w-4 text-muted-foreground" />
            {t.items.priceRange}
          </h3>
          <Slider
            dir={dir}
            min={priceBounds[0]}
            max={priceBounds[1]}
            step={Math.max(1, Math.round((priceBounds[1] - priceBounds[0]) / 100))}
            value={[activePrice[0], activePrice[1]]}
            onValueChange={(val) => onPriceChange([val[0], val[1]] as [number, number])}
          />
          {/* Formatted with the context locale, not the module-level default:
              the module default can already be "en" while this boundary
              hydrates against Arabic server HTML (hydration mismatch). */}
          <div className="flex items-center justify-between text-caption font-medium text-muted-foreground tabular-nums">
            <span>{formatCurrency(activePrice[0], locale)}</span>
            <span>{formatCurrency(activePrice[1], locale)}</span>
          </div>
        </div>
      )}

      {/* Availability */}
      <div className="space-y-3 border-t border-border pt-6">
        <h3 className="flex items-center gap-2 text-small font-semibold text-foreground">
          <PackageCheck className="h-4 w-4 text-muted-foreground" />
          {t.items.availability}
        </h3>
        <Button
          variant="outline"
          role="switch"
          aria-checked={inStockOnly}
          onClick={onToggleInStock}
          className="h-auto min-h-11 w-full justify-between gap-3 px-3 py-2.5 shadow-none"
        >
          <span className="font-medium text-foreground">
            {locale === "ar" ? "المتوفر فقط" : "In stock only"}
          </span>
          <span
            aria-hidden
            className={cn(
              "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
              inStockOnly ? "bg-primary" : "bg-muted"
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 transform rounded-full bg-card shadow-sm transition-transform",
                inStockOnly ? "translate-x-4 rtl:-translate-x-4" : "translate-x-0.5 rtl:-translate-x-0.5"
              )}
            />
          </span>
        </Button>
      </div>

      {/* Brand */}
      {brands.length > 0 && (
        <div className="space-y-3 border-t border-border pt-6">
          <h3 className="flex items-center gap-2 text-small font-semibold text-foreground">
            <Tag className="h-4 w-4 text-muted-foreground" />
            {locale === "ar" ? "العلامة التجارية" : "Brand"}
          </h3>
          <div className="flex flex-wrap gap-2">
            {brands.map((brand) => {
              const active = selectedBrand === brand;
              return (
                <Button
                  key={brand}
                  size="sm"
                  variant={active ? "default" : "secondary"}
                  aria-pressed={active}
                  onClick={() => onBrandChange(active ? "" : brand)}
                  className="h-11 rounded-full font-medium lg:h-9"
                >
                  {brand}
                </Button>
              );
            })}
          </div>
        </div>
      )}

      {showReset && hasActiveFilters && (
        <div className="border-t border-border pt-6">
          <Button variant="outline" size="sm" onClick={onReset} className="w-full">
            <X />
            {t.items.clearFilters}
          </Button>
        </div>
      )}
    </div>
  );
}

/* ---------- Active filter chips (removable) ---------- */

export interface CatalogActiveFiltersProps {
  search: string;
  onClearSearch: () => void;
  categoryLabel?: string;
  onClearCategory: () => void;
  selectedBrand: string;
  onClearBrand: () => void;
  inStockOnly: boolean;
  onClearInStock: () => void;
  priceDirty: boolean;
  activePrice: [number, number];
  onClearPrice: () => void;
  onReset: () => void;
}

export function CatalogActiveFilters({
  search,
  onClearSearch,
  categoryLabel,
  onClearCategory,
  selectedBrand,
  onClearBrand,
  inStockOnly,
  onClearInStock,
  priceDirty,
  activePrice,
  onClearPrice,
  onReset,
}: CatalogActiveFiltersProps) {
  const { t, locale } = useI18n();
  const removeLabel = (label: string) =>
    locale === "ar" ? `إزالة: ${label}` : `Remove: ${label}`;

  const chip = "max-w-full rounded-full font-medium";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-caption font-medium text-muted-foreground">
        {locale === "ar" ? "التصفية الحالية:" : "Active:"}
      </span>

      {search && (
        <Button
          size="sm"
          variant="secondary"
          className={chip}
          onClick={onClearSearch}
          aria-label={removeLabel(search)}
        >
          <Search />
          <span className="min-w-0 truncate">
            {locale === "ar" ? "بحث: " : "Search: "}
            &ldquo;{search}&rdquo;
          </span>
          <X className="opacity-70" />
        </Button>
      )}

      {categoryLabel && (
        <Button
          size="sm"
          variant="secondary"
          className={chip}
          onClick={onClearCategory}
          aria-label={removeLabel(categoryLabel)}
        >
          <span className="min-w-0 truncate">{categoryLabel}</span>
          <X className="opacity-70" />
        </Button>
      )}

      {selectedBrand && (
        <Button
          size="sm"
          variant="secondary"
          className={chip}
          onClick={onClearBrand}
          aria-label={removeLabel(selectedBrand)}
        >
          <span className="min-w-0 truncate">{selectedBrand}</span>
          <X className="opacity-70" />
        </Button>
      )}

      {inStockOnly && (
        <Button size="sm" variant="secondary" className={chip} onClick={onClearInStock}>
          <span>{locale === "ar" ? "المتوفر فقط" : "In stock only"}</span>
          <X className="opacity-70" />
        </Button>
      )}

      {priceDirty && (
        <Button size="sm" variant="secondary" className={chip} onClick={onClearPrice}>
          <span className="tabular-nums">
            {formatCurrency(activePrice[0], locale)} – {formatCurrency(activePrice[1], locale)}
          </span>
          <X className="opacity-70" />
        </Button>
      )}

      <Button variant="ghost" size="sm" onClick={onReset} className="text-muted-foreground">
        <X />
        {t.items.clearFilters}
      </Button>
    </div>
  );
}
