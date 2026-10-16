"use client";

import * as React from "react";
import { Library } from "lucide-react";

import { SearchInput } from "@/components/portal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { interpolate, useI18n } from "@/lib/i18n";
import type { QuickRow } from "@/lib/quick-edit";
import { cn, formatNumber } from "@/lib/utils";

export interface CatalogPickerDialogProps {
  open: boolean;
  /** Catalog items not in the grid yet (already deduplicated by the page). */
  items: QuickRow[];
  onAdd: (categoryIds: string[] | null) => void;
  onClose: () => void;
}

/**
 * «ضيف كتالوج مونترا للتعديل»: the whole catalog, or chosen categories, are
 * added to the quick-edit grid as blank rows.
 */
export function CatalogPickerDialog({ open, items, onAdd, onClose }: CatalogPickerDialogProps) {
  const { t, locale } = useI18n();
  const q = t.listings.quickEdit;
  const [all, setAll] = React.useState(false);
  const [chosen, setChosen] = React.useState<Set<string>>(new Set());
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    setAll(false);
    setChosen(new Set());
    setSearch("");
  }, [open]);

  const categories = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const item of items) {
      const c = map.get(item.categoryId) ?? { id: item.categoryId, name: item.categoryName, count: 0 };
      c.count++;
      map.set(item.categoryId, c);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [items, locale]);

  const shown = React.useMemo(() => {
    const s = search.trim().toLowerCase();
    return s ? categories.filter((c) => c.name.toLowerCase().includes(s)) : categories;
  }, [categories, search]);

  const count = all
    ? items.length
    : categories.filter((c) => chosen.has(c.id)).reduce((sum, c) => sum + c.count, 0);

  const toggle = (id: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Dialog open={open} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="flex max-h-[88dvh] max-w-xl flex-col">
        <DialogHeader>
          <DialogTitle>{q.pickerTitle}</DialogTitle>
          <DialogDescription>{q.pickerDescription}</DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{q.pickerNothingLeft}</p>
        ) : (
          <>
            <label
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-md border p-3 transition-colors",
                all ? "border-primary bg-primary/5" : "border-border hover:bg-muted",
              )}
            >
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={all}
                onChange={(e) => setAll(e.target.checked)}
              />
              <Library className="size-5 text-primary" aria-hidden="true" />
              <span className="flex flex-col">
                <span className="font-semibold">{q.pickerAll}</span>
                <span className="text-xs text-muted-foreground">
                  {interpolate(q.pickerAllHint, {
                    n: formatNumber(items.length, locale),
                    c: formatNumber(categories.length, locale),
                  })}
                </span>
              </span>
            </label>

            <div className={cn("flex min-h-0 flex-1 flex-col gap-2", all && "pointer-events-none opacity-50")}>
              <p className="text-sm font-medium text-muted-foreground">{q.pickerOrCategories}</p>
              <SearchInput value={search} onChange={setSearch} placeholder={q.pickerSearch} />
              <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto rounded-md border border-border">
                {shown.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-muted">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={chosen.has(c.id)}
                        disabled={all}
                        onChange={() => toggle(c.id)}
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {interpolate(q.pickerCategoryCount, { n: formatNumber(c.count, locale) })}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {q.pickerCancel}
          </Button>
          <Button onClick={() => onAdd(all ? null : [...chosen])} disabled={count === 0}>
            {count === 0 ? q.pickerAddNone : interpolate(q.pickerAdd, { n: formatNumber(count, locale) })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
