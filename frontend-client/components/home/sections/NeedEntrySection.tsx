"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Compass } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/** «محتاج إيه؟»: the single entry point above the fold; routes to quote, technician or tender. */
export function NeedEntrySection() {
  const { t, dir } = useI18n();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  return (
    <section className="border-b bg-electric/5">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Compass className="mt-1 size-6 shrink-0 text-electric" aria-hidden />
          <div>
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{t.needs.homeTitle}</h2>
            <p className="text-sm text-muted-foreground">{t.needs.homeSubtitle}</p>
          </div>
        </div>
        <Link
          href="/need"
          data-testid="home-need-cta"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded bg-electric px-6 text-sm font-semibold text-electric-foreground shadow-electric hover:bg-electric-hover"
        >
          {t.needs.homeCta}
          <Arrow className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
