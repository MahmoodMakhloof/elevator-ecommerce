"use client";

import * as React from "react";
import { Check, Loader2, Search, X } from "lucide-react";

import { ItemThumb } from "@/components/listings/item-thumb";
import { Input } from "@/components/ui/input";
import { localizedBrand, localizedDescription, localizedName, secondaryName } from "@/lib/catalog";
import { interpolate, useI18n } from "@/lib/i18n";
import type { Item } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

/** Rendering all ~1,300 catalog items at once makes typing laggy on phones. */
const DEFAULT_MAX_RESULTS = 50;

type PickerItem = Item & { brandRef?: { name?: string | null; nameAr?: string | null } | null };

export interface ItemPickerProps {
  items: PickerItem[];
  value?: string;
  /** Called with the chosen item id, or "" when the selection is cleared. */
  onSelect: (itemId: string) => void;
  /** Items are still being fetched: shows a loading row instead of "no results". */
  loading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** id for the search input (bind a <Label htmlFor>). */
  id?: string;
  invalid?: boolean;
  /** Extra aria-describedby ids (hint/error text). */
  describedBy?: string;
  maxResults?: number;
}

/** Normalise for matching: lower-case, strip Arabic diacritics/tatweel, unify alef/yaa/taa marbuta. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .trim();
}

/**
 * Searchable catalog item combobox. Filters locally over a precomputed index
 * and renders at most `maxResults` matches with a "keep typing" hint.
 */
export function ItemPicker({
  items,
  value,
  onSelect,
  loading = false,
  disabled,
  placeholder,
  id,
  invalid,
  describedBy,
  maxResults = DEFAULT_MAX_RESULTS,
}: ItemPickerProps) {
  const { t, locale } = useI18n();
  const generatedId = React.useId();
  const inputId = id ?? `${generatedId}-input`;
  const listId = `${generatedId}-list`;
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const listRef = React.useRef<HTMLUListElement | null>(null);

  const index = React.useMemo(
    () =>
      items.map((item) => ({
        item,
        haystack: normalize(
          [
            item.name,
            item.nameAr,
            item.brand,
            item.brandAr,
            item.brandRef?.name,
            item.brandRef?.nameAr,
            item.category?.name,
            item.category?.nameAr,
            // Last, so a search by spec ("12 فولت") also finds the item.
            item.descriptionAr,
            item.description,
          ]
            .filter(Boolean)
            .join(" "),
        ),
      })),
    [items],
  );

  const { matches, total } = React.useMemo(() => {
    const terms = normalize(search).split(/\s+/).filter(Boolean);
    const all = terms.length
      ? index.filter((entry) => terms.every((term) => entry.haystack.includes(term)))
      : index;
    return { matches: all.slice(0, maxResults).map((e) => e.item), total: all.length };
  }, [index, search, maxResults]);

  // New search -> new result list: never keep pointing at a stale row.
  React.useEffect(() => {
    setActiveIndex(-1);
  }, [search]);

  React.useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const node = listRef.current.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const selectedItem = value ? items.find((i) => i.id === value) : undefined;

  const choose = (item: PickerItem) => {
    onSelect(item.id);
    setSearch("");
    setOpen(false);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!containerRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => Math.min(prev + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      if (open && activeIndex >= 0 && activeIndex < matches.length) {
        e.preventDefault();
        choose(matches[activeIndex]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const describe = (item: PickerItem) =>
    [localizedName(item.category, locale), localizedBrand(item, locale)].filter(Boolean).join(" · ");

  const optionId = (i: number) => `${generatedId}-opt-${i}`;

  return (
    <div ref={containerRef} className="relative flex w-full flex-col gap-3" onBlur={handleBlur}>
      <div className="relative">
        <Search
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          placeholder={placeholder ?? t.listings.searchItems}
          value={search}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="ps-9"
        />

        {open && !disabled ? (
          <div className="absolute inset-x-0 top-full z-40 mt-1.5 overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-lg">
            {loading ? (
              <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground" role="status">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                {t.listings.pickerLoading}
              </div>
            ) : matches.length === 0 ? (
              <div className="p-4 text-sm text-muted-foreground" role="status">
                {t.listings.pickerNoResults}
              </div>
            ) : (
              <>
                <ul
                  ref={listRef}
                  id={listId}
                  role="listbox"
                  aria-label={t.listings.pickerListLabel}
                  className="max-h-80 overflow-y-auto p-1"
                >
                  {matches.map((item, idx) => {
                    const selected = item.id === value;
                    const active = idx === activeIndex;
                    const name = localizedName(item, locale);
                    const meta = describe(item);
                    const about = localizedDescription(item, locale);
                    return (
                      <li
                        key={item.id}
                        id={optionId(idx)}
                        data-index={idx}
                        role="option"
                        aria-selected={selected}
                        tabIndex={-1}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => choose(item)}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-sm px-2 py-2 text-sm",
                          active && "bg-muted",
                          selected && "bg-accent text-accent-foreground",
                        )}
                      >
                        <ItemThumb images={item.images} className="size-10" />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-medium">{name}</span>
                          {about ? (
                            <bdi dir="auto" className="line-clamp-2 text-xs text-foreground/80">
                              {about}
                            </bdi>
                          ) : null}
                          {meta ? <span className="truncate text-xs text-muted-foreground">{meta}</span> : null}
                        </span>
                        {selected ? <Check className="size-4 shrink-0 text-primary" aria-hidden="true" /> : null}
                      </li>
                    );
                  })}
                </ul>
                {total > matches.length ? (
                  <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
                    {interpolate(t.listings.pickerRefine, {
                      shown: formatNumber(matches.length, locale),
                      total: formatNumber(total, locale),
                    })}
                  </p>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>

      {selectedItem ? (
        <div className="flex items-center gap-4 rounded-md border border-border bg-surface p-3 sm:p-4">
          <ItemThumb
            images={selectedItem.images}
            alt={localizedName(selectedItem, locale)}
            fit="contain"
            className="size-20 bg-card sm:size-28"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="font-semibold text-foreground">{localizedName(selectedItem, locale)}</span>
            {localizedDescription(selectedItem, locale) ? (
              <bdi dir="auto" className="line-clamp-4 whitespace-pre-line text-sm text-foreground/85">
                {localizedDescription(selectedItem, locale)}
              </bdi>
            ) : null}
            {secondaryName(selectedItem, locale) ? (
              <span className="text-sm text-muted-foreground">{secondaryName(selectedItem, locale)}</span>
            ) : null}
            {describe(selectedItem) ? (
              <span className="text-xs text-muted-foreground">{describe(selectedItem)}</span>
            ) : null}
          </div>
          {!disabled ? (
            <button
              type="button"
              onClick={() => onSelect("")}
              aria-label={t.listings.pickerChange}
              title={t.listings.pickerChange}
              className="flex size-8 shrink-0 items-center justify-center self-start rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
