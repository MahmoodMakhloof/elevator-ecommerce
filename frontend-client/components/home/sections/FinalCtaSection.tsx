"use client";

import Link from "next/link";
import { MessageCircle, PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { whatsappHref } from "@/lib/site-config";

/**
 * Slim closing band: one more chance to book a survey or reach us on
 * WhatsApp before the visitor leaves the page. The WhatsApp button is
 * omitted (not rendered dead) when no number is configured.
 */
export function FinalCtaSection() {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const wa = whatsappHref(config.contact.whatsapp, L("محتاج معاينة أسانسير", "I need an elevator survey"));

  return (
    <section className="border-t border-border">
      <div className="container mx-auto px-4 py-12 sm:px-6 md:py-16 lg:px-8">
        <div className="relative overflow-hidden rounded-xl border border-border bg-ink px-6 py-10 text-center text-ink-foreground md:px-12 md:py-12">
          <div className="pointer-events-none absolute inset-0 blueprint-grid opacity-50" />
          <div className="pointer-events-none absolute -top-20 mx-auto h-64 w-64 rounded-full bg-electric/20 blur-3xl start-0 end-0" />
          <div className="relative z-10 mx-auto max-w-xl">
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
              {L("محتاج معاينة؟", "Need a survey?")}
            </h2>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Button size="xl" variant="electric" asChild>
                <Link href="/services/book">
                  <PhoneCall className="h-5 w-5" />
                  {L("احجز معاينة", "Book a survey")}
                </Link>
              </Button>
              {wa ? (
                <Button
                  size="xl"
                  variant="outline"
                  asChild
                  className="border-ink-foreground/25 bg-ink-foreground/5 text-ink-foreground hover:border-ink-foreground/40 hover:bg-ink-foreground/10"
                >
                  <a href={wa} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="h-5 w-5" />
                    {L("كلمنا واتساب", "Message us on WhatsApp")}
                  </a>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
