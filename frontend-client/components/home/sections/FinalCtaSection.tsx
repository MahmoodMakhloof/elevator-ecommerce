"use client";

import Link from "next/link";
import { MessageCircle, PhoneCall, ShieldCheck, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { TrustRow } from "@/components/ui/trust-row";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { PRIMARY_CTA } from "@/lib/navigation/site-nav";
import { whatsappHref } from "@/lib/site-config";

/**
 * Closing navy band (spec §4.11): one more chance to book an inspection or
 * reach us on WhatsApp. The hero owns the page's electric CTA, so this one
 * is the primary button. WhatsApp is omitted (not rendered dead) when no
 * number is configured.
 */
export function FinalCtaSection() {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const wa = whatsappHref(config.contact.whatsapp, L("محتاج معاينة أسانسير", "I need an elevator survey"));

  return (
    <Section tone="navy">
      <div className="mx-auto max-w-xl text-center">
        <h2 className="text-h2 text-navy-foreground">{L("محتاج معاينة؟", "Need an inspection?")}</h2>
        <p className="mt-3 text-body text-navy-foreground/75">
          {L(
            "مهندس مونترا بيعاين مبناك ويقولك الحل والتكلفة قبل أي تنفيذ.",
            "A Montra engineer inspects your building and gives you the fix and the cost before any work.",
          )}
        </p>
        <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Button size="touch" asChild>
            <Link href={PRIMARY_CTA.href}>
              <PhoneCall className="size-5" aria-hidden />
              {L("احجز معاينة", "Book an inspection")}
            </Link>
          </Button>
          {wa ? (
            <Button
              size="touch"
              variant="outline"
              asChild
              className="border-navy-foreground/25 bg-navy-foreground/5 text-navy-foreground hover:border-navy-foreground/40 hover:bg-navy-foreground/10 hover:text-navy-foreground"
            >
              <a href={wa} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-5" aria-hidden />
                {L("كلمنا واتساب", "Message us on WhatsApp")}
              </a>
            </Button>
          ) : null}
        </div>
        <TrustRow
          tone="onNavy"
          className="mt-8 justify-center"
          items={[
            { icon: ShieldCheck, label: L("ضمان مكتوب", "Written warranty") },
            { icon: Truck, label: L("توصيل لكل المحافظات", "Delivery to every governorate") },
          ]}
        />
      </div>
    </Section>
  );
}
