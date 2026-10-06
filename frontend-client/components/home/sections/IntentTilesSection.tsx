"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { NAV_ICONS } from "@/components/layout/nav-icons";
import { useI18n } from "@/lib/i18n";
import { INTENT_TILES, pick, type L } from "@/lib/navigation/site-nav";

/** One line under each tile, keyed by the tile's route. */
const HINTS: Record<string, L> = {
  "/categories": { ar: "قطع أصلية بأسعار واضحة", en: "Genuine parts, clear prices" },
  "/services/installation": { ar: "من المعاينة للتسليم", en: "From survey to handover" },
  "/services/maintenance": { ar: "عطل دلوقتي أو عقد شهري", en: "A fix now or a monthly contract" },
  "/studio": { ar: "صمّمها وشوف سعرها", en: "Design it, see its price" },
};

/**
 * "محتاج إيه؟" (spec §4.2): the four ways into Montra as tiles — 2×2 on
 * phones, one row from md. The routes come from `INTENT_TILES`; the project
 * quote tile has its own contractors band further down, so it is left out
 * here. Icon panels stand in for the intent photos until FE1-8 adds them.
 */
export function IntentTilesSection() {
  const { locale } = useI18n();
  const tiles = INTENT_TILES.filter((tile) => tile.href in HINTS);

  return (
    <Section aria-labelledby="intent-title" className="py-10 md:py-16">
      <SectionHeader title={<span id="intent-title">{locale === "ar" ? "محتاج إيه؟" : "What do you need?"}</span>} />
      <ul className="mt-6 grid grid-cols-2 gap-3 md:mt-8 md:grid-cols-4 md:gap-5">
        {tiles.map((tile) => {
          const Icon = NAV_ICONS[tile.icon];
          return (
            <li key={tile.href}>
              <Link
                href={tile.href}
                className="group block h-full rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="flex h-full min-h-32 flex-col gap-3 p-4 transition-[border-color,box-shadow] group-hover:border-primary/40 group-hover:shadow-md md:p-6">
                  <span className="flex size-11 items-center justify-center rounded bg-accent text-primary md:size-12" aria-hidden>
                    <Icon className="size-5 md:size-6" />
                  </span>
                  <span className="mt-auto">
                    <span className="flex items-center gap-1 text-body font-semibold text-foreground md:text-h3">
                      {pick(tile.label, locale)}
                      <ChevronLeft className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-x-0.5 ltr:rotate-180 ltr:group-hover:translate-x-0.5" aria-hidden />
                    </span>
                    <span className="mt-1 block text-small text-muted-foreground">{pick(HINTS[tile.href], locale)}</span>
                  </span>
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
