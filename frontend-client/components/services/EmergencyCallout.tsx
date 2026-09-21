"use client";

import { PhoneCall, MessageCircle } from "lucide-react";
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
        "flex flex-col items-center gap-4 rounded-xl border border-destructive/30 bg-destructive-soft p-6 text-center sm:flex-row sm:items-center sm:justify-between sm:text-start",
        className
      )}
    >
      <div>
        <h3 className="text-lg font-bold text-foreground">
          {locale === "ar" ? "عطل طارئ؟ اتصل دلوقتي" : "Emergency breakdown? Call now"}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {locale === "ar"
            ? "الأسانسير واقف أو فيه خطر؟ كلمنا فوراً وهنوجهك للخطوة الصح."
            : "Elevator stuck or unsafe? Call us right away and we'll guide you through the next step."}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap justify-center gap-2">
        {phone ? (
          <Button asChild variant="destructive">
            <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
              <PhoneCall className="size-4" />
              <span dir="ltr">{phone}</span>
            </a>
          </Button>
        ) : null}
        {wa ? (
          <Button asChild variant="outline">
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
