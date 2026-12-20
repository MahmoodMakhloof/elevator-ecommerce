"use client";

import { forwardRef, Suspense, useEffect, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useHeroSearchStore } from "@/lib/store/heroSearch.store";
import { cn } from "@/lib/utils";
import { useNavCategories } from "./useNavCategories";

interface HeaderSearchProps {
  className?: string;
  /** Called after a search is submitted (the mobile sheet closes itself). */
  onSubmitted?: () => void;
  /** Focus the input as soon as it mounts (mobile sheet). */
  autoFocus?: boolean;
  /** Lets the "/" shortcut find the desktop box without a ref chain. */
  id?: string;
  /** Phone header: shorter placeholder and a slimmer box. */
  compact?: boolean;
}

/**
 * On the catalogue the box shows the query in the URL (W-05), so the one
 * search a phone has is never empty while the results are filtered by it.
 * Its own component so useSearchParams sits inside a Suspense boundary.
 */
function QuerySync() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const setQuery = useHeroSearchStore((s) => s.setQuery);
  const urlQuery = searchParams.get("search");
  const onCatalog = pathname === "/items";
  useEffect(() => {
    if (onCatalog) setQuery(urlQuery ?? "");
  }, [onCatalog, urlQuery, setQuery]);
  return null;
}

/**
 * The storefront's one search box: category scope, keyword, submit.
 *
 * The typed query lives in the hero-search store so the home hero's box and
 * this one always show the same text. The scope is a native <select> —
 * keyboard, screen reader and touch behaviour come free and it never fights
 * the RTL layout.
 */
export const HeaderSearch = forwardRef<HTMLInputElement, HeaderSearchProps>(
  function HeaderSearch(
    { className, onSubmitted, autoFocus, id = "header-search", compact = false },
    ref,
  ) {
    const router = useRouter();
    const { locale, t } = useI18n();
    const { query, setQuery } = useHeroSearchStore();
    const [categoryId, setCategoryId] = useState("");
    const { parents, load } = useNavCategories({ eager: true });
    const ar = locale === "ar";

    const placeholder = compact
      ? ar
        ? "ابحث عن قطعة…"
        : "Search parts…"
      : ar
        ? "ابحث باسم القطعة أو الموديل أو الماركة..."
        : "Search by part, model or brand...";
    const allLabel = ar ? "كل الفئات" : "All categories";
    const scopeLabel = ar ? "نطاق البحث" : "Search scope";

    const submit = (e: FormEvent) => {
      e.preventDefault();
      const params = new URLSearchParams();
      const q = query.trim();
      if (q) params.set("search", q);
      if (categoryId) params.set("category", categoryId);
      const qs = params.toString();
      router.push(qs ? `/items?${qs}` : "/items");
      onSubmitted?.();
    };

    return (
      <form
        role="search"
        onSubmit={submit}
        className={cn(
          "group flex w-full items-center gap-1 rounded-full border border-border-strong bg-card p-1 transition-[border-color,box-shadow] duration-150 focus-within:border-action focus-within:ring-2 focus-within:ring-ring/30",
          "h-11",
          className,
        )}
      >
        {/* The scope picker only fits once the header row is at its full 1400px:
            below that it squeezed the input to nothing beside the tabs. */}
        <Suspense fallback={null}>
          <QuerySync />
        </Suspense>
        {/* The scope picker squeezed the field to a few letters (owner, 2026-12-20):
            the header search covers every category; «الأقسام» in the nav scopes. */}
        <label className="relative hidden h-full shrink-0 items-center rounded-full bg-muted/60 text-[13px] font-semibold text-foreground/80 transition-colors hover:bg-muted">
          <span className="sr-only">{scopeLabel}</span>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            onFocus={() => void load()}
            onPointerEnter={() => void load()}
            aria-label={scopeLabel}
            className="h-full max-w-[11rem] cursor-pointer appearance-none bg-transparent pe-8 ps-3 text-inherit outline-none"
          >
            <option value="">{allLabel}</option>
            {parents.map((c) => (
              <option key={c.id} value={c.id}>
                {ar ? c.nameAr || c.name : c.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground end-2.5" />
        </label>

        <input
          ref={ref}
          id={id}
          name="search"
          type="search"
          autoFocus={autoFocus}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          aria-keyshortcuts="/"
          autoComplete="off"
          enterKeyHint="search"
          className="field-bare h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />

        <button
          type="submit"
          aria-label={t.common.search}
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full bg-action text-action-foreground transition-colors hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          <Search aria-hidden className="h-[18px] w-[18px]" />
        </button>
      </form>
    );
  },
);
