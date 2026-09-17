"use client";

import * as React from "react";
import { Check, Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { collectLeafCategories, localizedName, type CategoryNode } from "@/lib/catalog";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type PickerCategory = CategoryNode;

export interface CategoryPickerProps {
  /** The category tree as the API returns it (mains with `children`). */
  categories: PickerCategory[];
  value?: string;
  /** Called with the chosen category id, or "" when the selection is cleared. */
  onSelect: (categoryId: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /** id for the search input (bind a <Label htmlFor>). */
  id?: string;
  invalid?: boolean;
  /** Extra aria-describedby ids (hint/error text). */
  describedBy?: string;
}

interface Leaf {
  category: PickerCategory;
  /** The top-level category it hangs off, for context in the list. */
  group: string;
  haystack: string;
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
 * Searchable, leaf-only category combobox. Mains are shown as headings for
 * context but can never be chosen.
 */
export function CategoryPicker({
  categories,
  value,
  onSelect,
  disabled,
  placeholder,
  id,
  invalid,
  describedBy,
}: CategoryPickerProps) {
  const { t, locale } = useI18n();
  const generatedId = React.useId();
  const inputId = id ?? `${generatedId}-input`;
  const listId = `${generatedId}-list`;
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const listRef = React.useRef<HTMLUListElement | null>(null);

  const leaves: Leaf[] = React.useMemo(
    () =>
      collectLeafCategories(categories, locale).map(({ category, group }) => ({
        category,
        group,
        haystack: normalize(
          [category.name, category.nameAr, group].filter(Boolean).join(" "),
        ),
      })),
    [categories, locale],
  );

  const matches = React.useMemo(() => {
    const terms = normalize(search).split(/\s+/).filter(Boolean);
    if (!terms.length) return leaves;
    return leaves.filter((leaf) => terms.every((term) => leaf.haystack.includes(term)));
  }, [leaves, search]);

  React.useEffect(() => {
    setActiveIndex(-1);
  }, [search]);

  React.useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    listRef.current
      .querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const selected = value ? leaves.find((leaf) => leaf.category.id === value) : undefined;

  const choose = (leaf: Leaf) => {
    onSelect(leaf.category.id);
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

  const optionId = (i: number) => `${generatedId}-opt-${i}`;

  return (
    <div ref={containerRef} className="relative flex w-full flex-col gap-2" onBlur={handleBlur}>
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
          placeholder={placeholder ?? t.itemRequests.categoryPlaceholder}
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
            {matches.length === 0 ? (
              <div className="p-4 text-sm text-muted-foreground" role="status">
                {t.itemRequests.categoryNoResults}
              </div>
            ) : (
              <ul
                ref={listRef}
                id={listId}
                role="listbox"
                aria-label={t.itemRequests.categoryListLabel}
                className="max-h-80 overflow-y-auto p-1"
              >
                {matches.map((leaf, idx) => {
                  const isSelected = leaf.category.id === value;
                  const active = idx === activeIndex;
                  // Repeat the group heading only when it changes.
                  const showGroup = leaf.group && matches[idx - 1]?.group !== leaf.group;
                  return (
                    <React.Fragment key={leaf.category.id}>
                      {showGroup ? (
                        <li
                          role="presentation"
                          className="px-2 pb-1 pt-2 text-xs font-semibold text-muted-foreground"
                        >
                          {leaf.group}
                        </li>
                      ) : null}
                      <li
                        id={optionId(idx)}
                        data-index={idx}
                        role="option"
                        aria-selected={isSelected}
                        tabIndex={-1}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => choose(leaf)}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-sm py-2 pe-2 ps-6 text-sm",
                          active && "bg-muted",
                          isSelected && "bg-accent text-accent-foreground",
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {localizedName(leaf.category, locale)}
                        </span>
                        {isSelected ? (
                          <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                        ) : null}
                      </li>
                    </React.Fragment>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      {selected ? (
        <div className="flex items-center gap-3 rounded-md border border-border bg-surface px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-sm">
            <span className="font-medium text-foreground">
              {localizedName(selected.category, locale)}
            </span>
            {selected.group ? (
              <span className="text-muted-foreground"> · {selected.group}</span>
            ) : null}
          </span>
          {!disabled ? (
            <button
              type="button"
              onClick={() => onSelect("")}
              aria-label={t.itemRequests.categoryChange}
              title={t.itemRequests.categoryChange}
              className="flex size-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
