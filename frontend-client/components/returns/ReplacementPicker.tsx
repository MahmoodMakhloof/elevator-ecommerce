"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { CatalogItem, LineState } from "./types";

const choiceClass = (active: boolean) =>
  cn(
    "h-auto min-h-11 justify-start whitespace-normal px-3 py-2 text-start text-small font-normal shadow-none active:translate-y-0",
    active
      ? "border-primary bg-accent/50 font-medium hover:border-primary hover:bg-accent/50"
      : "border-border hover:border-border-strong hover:bg-surface/50"
  );

/**
 * Exchange lines must name the replacement the supplier will ship. Nothing is
 * preselected on purpose: the customer decides between the same product again
 * or a different one, and submission stays blocked until they do.
 */
export function ReplacementPicker({
  line,
  sameItemId,
  sameItemLabel,
  locale,
  onChange,
}: {
  line: LineState;
  sameItemId?: string;
  sameItemLabel: string;
  locale: string;
  onChange: (patch: Partial<LineState>) => void;
}) {
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<CatalogItem[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (line.replacementMode !== "other") return;
    const term = search.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const response: any = await apiClient.getItems({ search: term, limit: 8 });
        const list: CatalogItem[] = Array.isArray(response)
          ? response
          : Array.isArray(response?.items)
            ? response.items
            : Array.isArray(response?.data)
              ? response.data
              : [];
        if (!cancelled) setResults(list);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, line.replacementMode]);

  const itemName = (item: CatalogItem) =>
    (locale === "ar" ? item.nameAr || item.name : item.name || item.nameAr) || L("منتج", "Item");

  return (
    <div className="space-y-3 rounded-md border border-border bg-card p-3">
      <p className="text-caption font-semibold text-muted-foreground">
        {L("الصنف البديل", "Replacement item")} <span className="text-destructive">*</span>
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          aria-pressed={line.replacementMode === "same"}
          onClick={() => onChange({ replacementMode: "same", exchangeItemId: sameItemId, exchangeItemName: sameItemLabel })}
          disabled={!sameItemId}
          className={choiceClass(line.replacementMode === "same")}
        >
          {L("نفس الصنف (وحدة جديدة)", "Same item (a new unit)")}
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-pressed={line.replacementMode === "other"}
          onClick={() => onChange({ replacementMode: "other", exchangeItemId: undefined, exchangeItemName: undefined })}
          className={choiceClass(line.replacementMode === "other")}
        >
          {L("صنف تاني من الكتالوج", "A different item from the catalogue")}
        </Button>
      </div>

      {line.replacementMode === "other" && (
        <div className="space-y-2">
          {line.exchangeItemId ? (
            <div className="flex items-center justify-between gap-2 rounded-md bg-accent/60 ps-3">
              <span className="truncate text-small font-medium text-accent-foreground">
                {line.exchangeItemName}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={L("إلغاء اختيار البديل", "Clear replacement")}
                onClick={() => onChange({ exchangeItemId: undefined, exchangeItemName: undefined })}
                className="h-11 w-11 shrink-0 text-accent-foreground/70 hover:bg-transparent hover:text-accent-foreground"
              >
                <X />
              </Button>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={L("دوّر على الصنف البديل...", "Search for the replacement...")}
                  className="ps-9"
                />
              </div>
              {searching && (
                <p className="text-caption text-muted-foreground">{L("جاري البحث...", "Searching...")}</p>
              )}
              {!searching && search.trim().length >= 2 && results.length === 0 && (
                <p className="text-caption text-muted-foreground">
                  {L("مفيش نتائج مطابقة.", "No matching items.")}
                </p>
              )}
              <div className="max-h-56 space-y-1 overflow-y-auto">
                {results.map((result) => (
                  <Button
                    key={result.id}
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      onChange({ exchangeItemId: result.id, exchangeItemName: itemName(result) })
                    }
                    className="block h-auto min-h-11 w-full truncate px-3 py-2.5 text-start text-small font-normal hover:bg-surface"
                  >
                    {itemName(result)}
                  </Button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
