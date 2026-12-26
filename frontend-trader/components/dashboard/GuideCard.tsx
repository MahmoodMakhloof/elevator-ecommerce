"use client";

import { Boxes } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

/** The storefront hosts the guide; it opens beside the portal, not in its place. */
const GUIDE_URL = `${(process.env.NEXT_PUBLIC_STOREFRONT_URL || "https://montralift.com").replace(/\/+$/, "")}/guides`;

/** «دليل الصيانة» under the work: what the part a customer asks for does, and where it sits (the app's HomeGuide). */
export function GuideCard() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="guide-card-title" className="mt-6 flex items-end justify-between gap-4 overflow-hidden rounded-xl bg-ink pe-4 ps-4 text-ink-foreground sm:pe-8 sm:ps-6">
      <div className="flex min-w-0 flex-col items-start gap-2 self-center py-5">
        <h2 id="guide-card-title" className="text-lg font-bold leading-relaxed sm:text-xl">
          {t.dashboard.guideTitle}
        </h2>
        <p className="text-sm leading-relaxed text-on-ink-muted">{t.dashboard.guideBody}</p>
        <Button asChild variant="electric" className="mt-2">
          <a href={GUIDE_URL} target="_blank" rel="noopener">
            <Boxes aria-hidden />
            {t.dashboard.guideOpen}
          </a>
        </Button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small local picture; the portal serves images as they are */}
      <img src="/guide-lift.webp" alt="" width={334} height={760} loading="lazy" className="mt-3 h-44 w-auto shrink-0 object-contain sm:h-52" />
    </section>
  );
}
