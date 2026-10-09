"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronDown, ListChecks } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface GuidancePanelProps {
  /** unique per page, e.g. "projects" — persisted as montra-guidance-<storageKey> */
  storageKey: string;
  title: string;
  steps: string[];
  /** deep link into /how-it-works#anchor */
  learnMoreHref?: string;
  className?: string;
}

export function GuidancePanel({
  storageKey,
  title,
  steps,
  learnMoreHref,
  className,
}: GuidancePanelProps) {
  const { t } = useI18n();
  const key = `montra-guidance-${storageKey}`;
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    setMounted(true);
    try {
      if (localStorage.getItem(key) === "collapsed") setOpen(false);
    } catch {}
  }, [key]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(key, next ? "open" : "collapsed");
    } catch {}
  };

  return (
    <section
      aria-label={title}
      className={cn(
        "overflow-hidden rounded-lg border border-info/30 bg-info-soft",
        className
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start"
      >
        <span className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
          <ListChecks className="h-4.5 w-4.5 shrink-0 text-info" />
          {title}
        </span>
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {mounted && (open ? t.guidance.hide : t.guidance.show)}
          <ChevronDown
            className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")}
          />
        </span>
      </button>

      {mounted && open && (
        <div className="border-t border-info/20 px-4 pb-4 pt-3">
          <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {steps.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-foreground/85">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-info/15 text-[11px] font-bold text-info">
                  {i + 1}
                </span>
                <span className="leading-snug">{step}</span>
              </li>
            ))}
          </ol>
          {learnMoreHref && (
            <Link
              href={learnMoreHref}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-info hover:underline"
            >
              <BookOpen className="h-3.5 w-3.5" />
              {t.guidance.learnMore}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
