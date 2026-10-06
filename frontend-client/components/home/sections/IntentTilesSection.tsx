"use client";

import { MediaCard } from "@/components/ui/media-card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import { MEDIA, type MediaId } from "@/lib/media";
import { INTENT_TILES, pick, type L } from "@/lib/navigation/site-nav";

/** One line and one photo per tile, keyed by the tile's route. */
const TILES: Record<string, { hint: L; photo: MediaId }> = {
  "/categories": { hint: { ar: "قطع أصلية بأسعار واضحة", en: "Genuine parts, clear prices" }, photo: "intent-parts" },
  "/services/installation": { hint: { ar: "من المعاينة للتسليم", en: "From survey to handover" }, photo: "intent-install" },
  "/services/maintenance": { hint: { ar: "عطل دلوقتي أو عقد شهري", en: "A fix now or a monthly contract" }, photo: "intent-maintenance" },
  "/studio": { hint: { ar: "صمّمها وشوف سعرها", en: "Design it, see its price" }, photo: "intent-cabin" },
};

/**
 * "محتاج إيه؟" (spec §4.2): the four ways into Montra as photo tiles — 2×2
 * on phones, one row from md. The routes come from `INTENT_TILES`; the
 * project quote tile has its own contractors band further down, so it is
 * left out here.
 *
 * The photos are decorative (alt=""): each tile's title already names where
 * it goes, so a description would only repeat noise inside the link name.
 * Below the fold on every screen, so they lazy-load; the fixed aspect box of
 * `MediaCard` reserves their space (no layout shift).
 */
export function IntentTilesSection() {
  const { locale } = useI18n();
  const tiles = INTENT_TILES.filter((tile) => tile.href in TILES);

  return (
    <Section aria-labelledby="intent-title" className="py-10 md:py-16">
      <SectionHeader title={<span id="intent-title">{locale === "ar" ? "محتاج إيه؟" : "What do you need?"}</span>} />
      <ul className="mt-6 grid grid-cols-2 gap-3 md:mt-8 md:grid-cols-4 md:gap-5">
        {tiles.map((tile) => {
          const { hint, photo } = TILES[tile.href];
          return (
            <li key={tile.href}>
              <MediaCard
                href={tile.href}
                image={{ src: MEDIA[photo].src, alt: "" }}
                title={pick(tile.label, locale)}
                description={pick(hint, locale)}
                sizes="(min-width: 1280px) 300px, (min-width: 768px) 25vw, 50vw"
              />
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
