"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown, LayoutGrid, Package, RefreshCw, type LucideIcon } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { categoryPath } from "@/lib/seo/site";
import type { Category } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useNavCategories } from "./useNavCategories";

const CHILDREN_SHOWN = 5;
const HOVER_OPEN_MS = 120;
const HOVER_CLOSE_MS = 220;

/**
 * "All categories" — the catalogue's front door from every page.
 *
 * Opens on click, and on hover for mouse users after a short delay so a
 * pointer crossing the bar doesn't flash it open. The panel spans the
 * header's width and lists every top-level category with its first few
 * sub-categories, so a buyer reaches a leaf category in one move.
 *
 * Closes on Escape (focus returns to the trigger), on an outside click,
 * and on navigation.
 */
interface CategoriesMenuProps {
  /** Trigger text; defaults to "All categories". */
  label?: string;
  /** Replaces the default boxed trigger styling (the icon is dropped too). */
  triggerClassName?: (open: boolean) => string;
  /** Extra links shown in the panel's footer strip, next to "browse all". */
  /** `active` marks the link for the current page (`aria-current="page"`). */
  extraLinks?: { href: string; label: string; icon?: LucideIcon; active?: boolean }[];
}

export function CategoriesMenu({ label: labelProp, triggerClassName, extraLinks = [] }: CategoriesMenuProps = {}) {
  const { locale } = useI18n();
  const pathname = usePathname();
  const ar = locale === "ar";
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const panelId = useId();
  const { status, parents, load } = useNavCategories();

  const close = useCallback(() => setOpen(false), []);

  // Navigating closes the panel (state adjusted during render, so the new
  // page never paints with the old panel over it).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const schedule = (next: boolean, delay: number) => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setOpen(next), delay);
  };

  const onPointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    void load();
    schedule(true, HOVER_OPEN_MS);
  };
  const onPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    schedule(false, HOVER_CLOSE_MS);
  };

  const name = (c: Category) => (ar ? c.nameAr || c.name : c.name);
  const label = labelProp ?? (ar ? "كل الفئات" : "All categories");

  return (
    // The panel is positioned against the sticky header (the nearest
    // positioned ancestor), not this wrapper: the wrapper only scopes hover
    // and outside-click detection.
    <div
      ref={rootRef}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      className="flex shrink-0 items-center"
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="true"
        onClick={() => {
          clearTimeout(hoverTimer.current);
          void load();
          setOpen((v) => !v);
        }}
        className={
          triggerClassName
            ? triggerClassName(open)
            : cn(
                "flex h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                open
                  ? "border-electric/40 bg-accent text-accent-foreground"
                  : "border-border-strong bg-card text-foreground hover:border-electric/40 hover:bg-accent/60",
              )
        }
      >
        {!triggerClassName && <LayoutGrid className="h-4 w-4 text-electric" />}
        {label}
        <ChevronDown
          className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform duration-200", open && "rotate-180")}
        />
      </button>

      <div
        id={panelId}
        role="region"
        aria-label={label}
        hidden={!open}
        className="absolute inset-x-0 top-full z-50 border-b border-border bg-popover text-popover-foreground shadow-lg"
      >
        {/* Nine parents and their children run past a laptop viewport: the
            grid scrolls, the footer strip stays put. */}
        <div className="max-h-[calc(100dvh-var(--header-h)-3.5rem)] overflow-y-auto">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          {status === "error" ? (
            <div className="flex items-center justify-between gap-4 py-6 text-sm">
              <p className="text-muted-foreground">
                {ar ? "تعذّر تحميل الفئات." : "Couldn't load the categories."}
              </p>
              <button
                type="button"
                onClick={() => void load()}
                className="inline-flex items-center gap-2 rounded-lg border border-border-strong bg-card px-3 py-1.5 text-[13px] font-semibold hover:bg-muted"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {ar ? "إعادة المحاولة" : "Retry"}
              </button>
            </div>
          ) : status === "ready" && parents.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              {ar ? "لا توجد فئات بعد." : "No categories yet."}
            </p>
          ) : status !== "ready" ? (
            <div className="grid grid-cols-3 gap-x-8 gap-y-6 py-6 xl:grid-cols-4" aria-busy>
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <div className="h-11 w-11 shrink-0 rounded-md bg-muted" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-3.5 w-2/3 rounded bg-muted" />
                    <div className="h-3 w-1/2 rounded bg-muted" />
                    <div className="h-3 w-3/5 rounded bg-muted" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ul className="grid grid-cols-3 gap-x-8 gap-y-7 py-6 xl:grid-cols-4">
              {parents.map((c) => {
                const children = c.children ?? [];
                const shown = children.slice(0, CHILDREN_SHOWN);
                const rest = children.length - shown.length;
                const count = c._count?.items ?? 0;
                return (
                  <li key={c.id} className="flex min-w-0 gap-3">
                    <Link
                      href={categoryPath(c)}
                      className="relative h-11 w-11 shrink-0 overflow-hidden rounded-md bg-accent text-accent-foreground ring-1 ring-border"
                      aria-label={name(c)}
                      tabIndex={-1}
                    >
                      {c.image ? (
                        <Image src={c.image} alt="" fill sizes="44px" className="object-cover" />
                      ) : (
                        <Package className="absolute inset-0 m-auto h-5 w-5" />
                      )}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={categoryPath(c)}
                        className="block truncate text-sm font-semibold text-foreground hover:text-electric"
                      >
                        {name(c)}
                      </Link>
                      {count > 0 && (
                        <p className="text-xs text-muted-foreground" dir="auto">
                          {ar ? `${count} منتج` : `${count} products`}
                        </p>
                      )}
                      {shown.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {shown.map((child) => (
                            <li key={child.id}>
                              <Link
                                href={categoryPath(child)}
                                className="block truncate text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                              >
                                {name(child)}
                              </Link>
                            </li>
                          ))}
                          {rest > 0 && (
                            <li>
                              <Link
                                href={categoryPath(c)}
                                className="text-[13px] font-medium text-electric hover:underline"
                              >
                                {ar ? `+${rest} أخرى` : `+${rest} more`}
                              </Link>
                            </li>
                          )}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        </div>

        <div className="border-t border-border bg-surface">
          <div className="container mx-auto flex items-center justify-between gap-x-6 gap-y-2 px-4 py-3 text-[13px] sm:px-6 lg:px-8">
            <Link
              href="/categories"
              className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-electric"
              onClick={close}
            >
              {ar ? "عرض كل الفئات" : "Browse all categories"}
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
            {extraLinks.map(({ href, label: text, icon: Icon, active }) => (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-electric"
                onClick={close}
              >
                {Icon && <Icon className="h-3.5 w-3.5 text-muted-foreground" />}
                {text}
              </Link>
            ))}
            <Link href="/help" className="ms-auto text-muted-foreground hover:text-foreground" onClick={close}>
              {ar ? "مش لاقي القطعة؟ كلّمنا ونوفّرها لك" : "Can't find a part? Ask us and we'll source it"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
