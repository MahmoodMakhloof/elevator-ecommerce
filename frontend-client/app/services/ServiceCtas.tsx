"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { whatsappHref } from "@/lib/site-config";

/**
 * The two actions every service landing page repeats: the booking link (the
 * page's one electric CTA) and a WhatsApp chat. Rendered once in the hero
 * (`ServiceHeroActions`) and once in the phone-only sticky bar
 * (`ServiceStickyActions`). WhatsApp is dropped when no number is configured.
 */
export interface ServiceCtaProps {
  bookHref: string;
  bookLabel: string;
  /** Prefilled WhatsApp message, already localised. */
  waMessage: string;
}

function useWhatsapp(message: string) {
  const { contact } = useSiteConfig();
  return whatsappHref(contact.whatsapp, message);
}

export function ServiceHeroActions({ bookHref, bookLabel, waMessage }: ServiceCtaProps) {
  const { locale } = useI18n();
  const wa = useWhatsapp(waMessage);
  return (
    <>
      <Button asChild variant="electric" size="xl">
        <Link href={bookHref}>
          {bookLabel}
          <ArrowRight className="rtl:rotate-180" aria-hidden />
        </Link>
      </Button>
      {wa ? (
        <Button asChild variant="outline" size="xl">
          <a href={wa} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon />
            {locale === "ar" ? "كلّمنا واتساب" : "Chat on WhatsApp"}
          </a>
        </Button>
      ) : null}
    </>
  );
}

export function ServiceStickyActions({ bookHref, bookLabel, waMessage }: ServiceCtaProps) {
  const { locale } = useI18n();
  const wa = useWhatsapp(waMessage);
  return (
    <StickyActionBar>
      <Button asChild variant="electric" size="touch">
        <Link href={bookHref}>{bookLabel}</Link>
      </Button>
      {wa ? (
        <Button asChild variant="outline" size="touch">
          <a href={wa} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon />
            {locale === "ar" ? "واتساب" : "WhatsApp"}
          </a>
        </Button>
      ) : null}
    </StickyActionBar>
  );
}
