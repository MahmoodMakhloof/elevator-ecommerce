"use client";

import Link from "next/link";
import { MessageCircle, PhoneCall, Search, ShieldCheck, Star, Truck, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/ui/page-hero";
import { TrustRow } from "@/components/ui/trust-row";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/media";
import { PRIMARY_CTA, pick } from "@/lib/navigation/site-nav";
import { whatsappHref } from "@/lib/site-config";
import { hasPublicRating, type ReviewSummary } from "@/lib/trust/types";

/** Outline/ghost buttons on the navy band: navy-foreground tints read in both themes. */
const ON_NAVY_OUTLINE =
  "border-navy-foreground/30 bg-navy-foreground/5 text-navy-foreground hover:border-navy-foreground/50 hover:bg-navy-foreground/10 hover:text-navy-foreground";
const ON_NAVY_GHOST = "text-navy-foreground hover:bg-navy-foreground/10 hover:text-navy-foreground";

/**
 * Home hero (spec §4.1): the cabin still under a navy scrim with a slow
 * Ken Burns drift (no hero film yet — see lib/media.ts). One promise; the
 * page's single electric action — book an inspection — then WhatsApp and a
 * way into the parts catalogue; and a trust row. The rating appears only
 * once it clears the public threshold (`hasPublicRating`); nothing here is
 * invented.
 *
 * The still is preloaded at high priority. On phones it is served from the
 * ~1080w variant (`sizes` 360px): it sits under a dense scrim, so the extra
 * pixels of the 1536w file would cost data without being seen.
 */
export function HomeHero({ reviewSummary }: { reviewSummary?: ReviewSummary | null }) {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const wa = whatsappHref(config.contact.whatsapp, L("محتاج معاينة أسانسير", "I need an elevator inspection"));

  const trust: { icon: LucideIcon; label: string }[] = [
    ...(hasPublicRating(reviewSummary)
      ? [
          {
            icon: Star,
            label: L(
              `${reviewSummary.average.toFixed(1)} من 5 · ${reviewSummary.count} تقييم`,
              `${reviewSummary.average.toFixed(1)}/5 · ${reviewSummary.count} reviews`,
            ),
          },
        ]
      : []),
    { icon: ShieldCheck, label: L("ضمان مكتوب", "Written warranty") },
    { icon: Truck, label: L("توصيل لكل المحافظات", "Delivery to every governorate") },
  ];

  return (
    <PageHero
      variant="photo"
      image={media("hero", locale)}
      kenBurns
      imageSizes="(min-width: 768px) 100vw, 360px"
      // Phones see a narrow slice of the 16:9 still: frame the open doors and lobby, not a bare wall.
      imageClassName="object-[22%_50%] md:object-center"
      eyebrow={L("مونترا للمصاعد", "Montra Elevators")}
      title={L("مصعد يليق بمبناك.", "An elevator worthy of your building.")}
      description={L(
        "تركيب · صيانة · كبائن · قطع غيار — بضمان مكتوب",
        "Installation · Maintenance · Cabins · Spare parts — with a written warranty",
      )}
      actions={
        <>
          <Button asChild variant="electric" size="xl" className="w-full sm:w-auto">
            <Link href={PRIMARY_CTA.href}>
              <PhoneCall className="size-5" aria-hidden />
              {pick(PRIMARY_CTA.label, locale)}
            </Link>
          </Button>
          <div className="flex gap-3 [&>*]:flex-1 sm:[&>*]:flex-none">
            {wa ? (
              <Button asChild variant="outline" size="xl" className={ON_NAVY_OUTLINE}>
                <a href={wa} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="size-5" aria-hidden />
                  {L("واتساب", "WhatsApp")}
                </a>
              </Button>
            ) : null}
            <Button asChild variant="ghost" size="xl" className={ON_NAVY_GHOST}>
              <Link href="/items">
                <Search className="size-5" aria-hidden />
                {L("ابحث عن قطعة", "Find a part")}
              </Link>
            </Button>
          </div>
        </>
      }
    >
      <TrustRow tone="onNavy" items={trust} />
    </PageHero>
  );
}
