"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import { AR_CONTENT } from "@/lib/i18n/content-dir";

/** A slim, serialisable guide teaser picked on the server (`app/page.tsx`). */
export interface HomeGuide {
  href: string;
  name: string;
  angle: string;
}

/**
 * Knowledge (spec §4.10): three guide cards. The guides are written in
 * Arabic only, so their cards stay RTL Arabic (`AR_CONTENT`) even when the
 * interface is English. Renders nothing if no guide was picked.
 */
export function KnowledgeSection({ guides }: { guides: HomeGuide[] }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  if (guides.length === 0) return null;

  return (
    <Section aria-labelledby="knowledge-title">
      <div className="mb-6 flex items-end justify-between gap-4 md:mb-8">
        <SectionHeader
          title={<span id="knowledge-title">{L("اعرف مصعدك", "Know your elevator")}</span>}
          description={L(
            "أدلة مبسّطة للمالك والفني: الأعطال الشائعة والتصرف الآمن.",
            "Plain guides for owners and technicians: common faults and what to do safely (in Arabic).",
          )}
        />
        <Button variant="ghost" size="touch" asChild className="hidden shrink-0 sm:inline-flex">
          <Link href="/guides">
            {L("كل الأدلة", "All guides")}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
        </Button>
      </div>

      <ul {...AR_CONTENT} className="grid gap-3 md:grid-cols-3 md:gap-5">
        {guides.map((guide) => (
          <li key={guide.href}>
            <Link
              href={guide.href}
              className="group block h-full rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="flex h-full items-start gap-4 p-4 transition-[border-color,box-shadow] group-hover:border-primary/40 group-hover:shadow-md md:flex-col md:p-6">
                <span className="flex size-11 shrink-0 items-center justify-center rounded bg-accent text-primary" aria-hidden>
                  <BookOpen className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold text-foreground md:text-h3">{guide.name}</span>
                  {guide.angle ? (
                    <span className="mt-1 line-clamp-2 block text-small text-muted-foreground">{guide.angle}</span>
                  ) : null}
                </span>
                <ChevronLeft className="size-5 shrink-0 self-center text-muted-foreground md:hidden" aria-hidden />
              </Card>
            </Link>
          </li>
        ))}
      </ul>

      <Link
        href="/guides"
        className="mt-2 inline-flex min-h-11 items-center gap-1 text-small font-medium text-primary sm:hidden"
      >
        {L("كل الأدلة", "All guides")}
        <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
      </Link>
    </Section>
  );
}
