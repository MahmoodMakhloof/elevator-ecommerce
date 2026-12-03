"use client";

import { PhoneCall, MessageCircle, Siren } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { whatsappHref } from "@/lib/site-config";
import { cn } from "@/lib/utils";

/**
 * Emergency breakdown hotline: a `tel:` link to the admin-configured
 * emergency phone (falling back to the main sales line) plus a WhatsApp
 * link. Renders nothing if neither is configured, rather than showing a
 * dead callout.
 */
export function EmergencyCallout({ className }: { className?: string }) {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const phone = config.services?.emergencyPhone || config.contact.phonePrimary;
  const wa = whatsappHref(
    config.contact.whatsapp,
    locale === "ar" ? "محتاج صيانة أسانسير عاجلة" : "I need urgent elevator maintenance"
  );

  if (!phone && !wa) return null;

  return (
    <div
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={cn(
        "flex flex-col gap-5 rounded-2xl border border-s-4 border-destructive/25 border-s-destructive bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4",
        className
      )}
    >
      <div className="flex items-start gap-4">
        <span className="relative flex size-12 shrink-0 items-center justify-center rounded-xl bg-destructive-soft text-destructive">
          <Siren className="size-6" aria-hidden />
          <span className="absolute -end-0.5 -top-0.5 flex size-3" aria-hidden>
            <span className="absolute inline-flex h-full w-full rounded-full bg-destructive opacity-60 motion-safe:animate-ping" />
            <span className="relative inline-flex size-3 rounded-full border-2 border-card bg-destructive" />
          </span>
        </span>
        <div>
          <h3 className="text-lg font-bold text-foreground">
            {locale === "ar" ? "عطل طارئ؟ اتصل الآن" : "Emergency breakdown? Call now"}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {locale === "ar"
              ? "المصعد متوقف أو يوجد خطر؟ تواصل معنا فورًا وسنوجّهك إلى الخطوة الصحيحة."
              : "Elevator stuck or unsafe? Call us right away and we'll guide you through the next step."}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
        {phone ? (
          <Button asChild variant="destructive" size="lg" className="flex-1 sm:flex-none">
            <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
              <PhoneCall className="size-4" />
              <span dir="ltr" className="tabular-nums">{phone}</span>
            </a>
          </Button>
        ) : null}
        {wa ? (
          <Button asChild variant="outline" size="lg" className="flex-1 sm:flex-none">
            <a href={wa} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-4" />
              WhatsApp
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
