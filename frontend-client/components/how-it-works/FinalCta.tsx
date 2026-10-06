"use client";

import Link from "next/link";
import { BadgeCheck, FileText, MapPin, ShieldCheck, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { TrustRow } from "@/components/ui/trust-row";
import { useI18n } from "@/lib/i18n";

/** Closing navy band: start a project (the one electric CTA here) or shop parts. */
export function FinalCta() {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <Section tone="navy">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-h2 text-navy-foreground">{t.howItWorks.readyTitle}</h2>
        <p className="mt-3 text-body text-navy-foreground/75">{t.howItWorks.readyDescription}</p>
        <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Button asChild size="touch" variant="electric">
            <Link href="/projects/new">
              <FileText className="size-5" aria-hidden />
              {t.howItWorks.createProject}
            </Link>
          </Button>
          <Button
            asChild
            size="touch"
            variant="outline"
            className="border-navy-foreground/25 bg-navy-foreground/5 text-navy-foreground hover:bg-navy-foreground/10 hover:text-navy-foreground"
          >
            <Link href="/items">
              <ShoppingCart className="size-5" aria-hidden />
              {t.howItWorks.startShopping}
            </Link>
          </Button>
        </div>
        <TrustRow
          tone="onNavy"
          className="mt-8 justify-center"
          items={[
            { icon: BadgeCheck, label: L("موردون معتمدون", "Vetted suppliers") },
            { icon: ShieldCheck, label: L("دفع آمن", "Secure payment") },
            { icon: MapPin, label: L("تغطية مصر والخليج", "Egypt & Gulf coverage") },
          ]}
        />
      </div>
    </Section>
  );
}
