"use client";

import { useState } from "react";
import Link from "next/link";
import type { ChoiceKind } from "@/content/categories/choices";
import { choicePath, KIND_AR, type Choice } from "@/lib/catalog/choices";
import { cn } from "@/lib/utils";

const CHIP = "focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border px-3 text-sm font-medium transition-colors sm:min-h-10";
/** More kinds than this and a phone shows the first two; the rest open with one touch. */
const ALL_SHOWN = 3;

/**
 * How a shelf is asked for: its origins, sizes and makers, each a page of its own. One line per kind, swiped sideways on a
 * phone so the products stay near. The choice being read stands first on its line, marked.
 */
export function ShelfChoices({ shelf, choices, current, className }: { shelf: string; choices: Choice[]; current?: Choice; className?: string }) {
  const [more, setMore] = useState(false);
  if (choices.length === 0) return null;
  const kinds = [...new Set(choices.map((c) => c.kind))] as ChoiceKind[];
  // Beside a 10 hp machine the other powers come first.
  if (current) kinds.sort((a, b) => Number(b === current.kind) - Number(a === current.kind));
  const folded = kinds.length > ALL_SHOWN && !more ? kinds.slice(2) : [];
  return (
    <nav aria-label="اختر من القسم" className={cn("space-y-2", className)}>
      {kinds.map((kind) => (
        <div key={kind} className={cn("items-center gap-3 sm:flex", folded.includes(kind) ? "hidden" : "flex")}>
          <span className="w-14 shrink-0 text-xs text-muted-foreground sm:w-20 sm:text-sm">{KIND_AR[kind]}</span>
          <ul className="-me-4 flex min-w-0 flex-1 gap-2 overflow-x-auto pe-4 scrollbar-hide sm:me-0 sm:flex-wrap sm:pe-0">
            {choices
              .filter((c) => c.kind === kind)
              .sort((a, b) => Number(b.slug === current?.slug) - Number(a.slug === current?.slug))
              .map((c) => (
                <li key={c.slug}>
                  {c.slug === current?.slug ? (
                    <span aria-current="page" className={cn(CHIP, "border-action bg-action-soft text-action-text")}>
                      {c.ar}
                      <span className="text-xs tabular-nums">{c.count}</span>
                    </span>
                  ) : (
                    <Link href={choicePath(shelf, c)} prefetch={false} className={cn(CHIP, "border-border bg-card text-foreground hover:border-border-strong")}>
                      {c.ar}
                      <span className="text-xs tabular-nums text-muted-foreground">{c.count}</span>
                    </Link>
                  )}
                </li>
              ))}
          </ul>
        </div>
      ))}
      {folded.length > 0 && (
        <button type="button" onClick={() => setMore(true)} className="focus-ring inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-action-text hover:underline sm:hidden">
          اختر أيضًا حسب {folded.map((k) => KIND_AR[k]).join(" أو ")}
        </button>
      )}
    </nav>
  );
}
