"use client";

import Link from "next/link";
import { Bot, MessageCircle, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { openChat } from "@/lib/chat/open";
import { whatsappHref } from "@/lib/site-config";
import { offerRequestHref } from "@/lib/services/offer-request";

/**
 * Closing band: the three ways to get help before the visitor leaves —
 * the AI assistant (opens the floating chat), WhatsApp, and the
 * technician/company offers request (Montra does not do the work itself). The WhatsApp button is omitted (not rendered dead) when no
 * number is configured.
 */
export function HelpSection() {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const wa = whatsappHref(config.contact.whatsapp, L("أحتاج مساعدة بخصوص مصعد", "I need help with an elevator"));

  return (
    <section aria-labelledby="help-title" className="border-t border-border">
      <div className="container mx-auto px-3 py-8 sm:px-5 md:py-11 lg:px-8">
        <div className="relative overflow-hidden rounded-xl border border-border bg-ink px-5 py-7 text-center text-ink-foreground sm:px-8 md:px-12 md:py-12">
          <div className="pointer-events-none absolute inset-0 blueprint-grid opacity-50" />
          <div className="pointer-events-none absolute -top-20 mx-auto h-64 w-64 rounded-full bg-electric/20 blur-3xl start-0 end-0" />
          <div className="relative z-10 mx-auto max-w-2xl">
            <h2 id="help-title" className="text-2xl font-semibold tracking-tight md:text-3xl">
              {L("تحتاج مساعدة؟", "Need help?")}
            </h2>
            <p className="mt-3 text-sm text-ink-foreground/75 sm:text-base">
              {L(
                "اسأل مساعد مونترا الذكي عن أي قطعة أو عطل، أو تواصل معنا مباشرة، أو اطلب عروضًا من فنيين وشركات موثّقين.",
                "Ask Montra's assistant about any part or fault, message us directly, or get offers from verified technicians and companies.",
              )}
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
              <Button size="xl" variant="electric" type="button" onClick={openChat}>
                <Bot className="h-5 w-5" />
                {L("اسأل مساعد مونترا", "Ask Montra's assistant")}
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
                    {L("تواصل معنا واتساب", "Message us on WhatsApp")}
                  </a>
                </Button>
              ) : null}
              <Button
                size="xl"
                variant="outline"
                asChild
                className="border-ink-foreground/25 bg-ink-foreground/5 text-ink-foreground hover:border-ink-foreground/40 hover:bg-ink-foreground/10"
              >
                <Link href={offerRequestHref()}>
                  <Wrench className="h-5 w-5" />
                  {L("اطلب عروض فنيين وشركات", "Get offers from technicians")}
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
