"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { WhatsAppIcon } from "@/components/brand/SocialIcons";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { whatsappHref } from "@/lib/site-config";

const START_HREF = "/projects/new";

/**
 * The gallery's conversion actions: "ابدأ مشروعك" (the page's one electric
 * CTA) and a WhatsApp chat. Client-only because the WhatsApp number comes from
 * the site config and the labels follow the visitor's locale; the pages that
 * use them stay server-rendered. WhatsApp is dropped when no number is set.
 */
function useActions(projectTitle?: string) {
  const { locale } = useI18n();
  const { contact } = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const message = projectTitle
    ? L(`شفت مشروع «${projectTitle}» على موقع مونترا وعايز أعمل مشروع زيه`, `I saw your project "${projectTitle}" on Montra and want something similar`)
    : L("شفت مشاريعكم على موقع مونترا وعايز أبدأ مشروع مصعد", "I saw your projects on Montra and want to start an elevator project");
  return { L, wa: whatsappHref(contact.whatsapp, message) };
}

/** Inline CTA panel. `hideOnPhones` when a StickyActionBar carries the same actions there. */
export function ProjectCtaPanel({ projectTitle, hideOnPhones = false }: { projectTitle?: string; hideOnPhones?: boolean }) {
  const { L, wa } = useActions(projectTitle);
  return (
    <Card className={hideOnPhones ? "hidden p-5 md:block md:p-6" : "p-5 md:p-6"}>
      <h2 className="text-h3 text-foreground">
        {projectTitle ? L("عايز مشروع زي ده؟", "Want a project like this?") : L("عايز مشروعك يبقى هنا؟", "Want your project here next?")}
      </h2>
      <p className="mt-2 text-small text-muted-foreground">
        {L(
          "قولّنا على مبناك ومقاساته، وفريق مونترا يجهّز لك عرض سعر كامل للتوريد والتركيب.",
          "Tell us about your building and its dimensions, and the Montra team will prepare a full supply-and-install quote.",
        )}
      </p>
      <div className="mt-5 flex flex-col gap-3">
        <Button asChild variant="electric" size="lg" className="w-full">
          <Link href={START_HREF}>
            {L("ابدأ مشروعك", "Start your project")}
            <ArrowRight className="rtl:rotate-180" aria-hidden />
          </Link>
        </Button>
        {wa ? (
          <Button asChild variant="outline" size="lg" className="w-full">
            <a href={wa} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon />
              {L("كلّمنا واتساب", "Chat on WhatsApp")}
            </a>
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

/** Phone-only sticky bar with the same two actions. */
export function ProjectStickyActions({ projectTitle }: { projectTitle?: string }) {
  const { L, wa } = useActions(projectTitle);
  return (
    <StickyActionBar>
      <Button asChild variant="electric" size="touch">
        <Link href={START_HREF}>{L("ابدأ مشروعك", "Start your project")}</Link>
      </Button>
      {wa ? (
        <Button asChild variant="outline" size="touch">
          <a href={wa} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon />
            {L("واتساب", "WhatsApp")}
          </a>
        </Button>
      ) : null}
    </StickyActionBar>
  );
}
