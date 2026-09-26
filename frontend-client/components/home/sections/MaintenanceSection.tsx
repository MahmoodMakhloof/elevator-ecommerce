"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, BookOpen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmergencyCallout } from "@/components/services/EmergencyCallout";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { SERVICE_TYPE_META, serviceMinFee } from "@/lib/services/labels";
import type { ServiceType } from "@/lib/services/types";
import { formatCurrency } from "@/lib/utils";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

const TYPES: ServiceType[] = ["REPAIR", "MAINTENANCE_CONTRACT", "MODERNIZATION"];

/**
 * One service on the home board: what it is, the starting inspection fee as
 * the card's figure, and a booking link. Falls back to "السعر حسب المحافظة"
 * when the type has no governorate coverage yet (`serviceMinFee` is null).
 */
function ServiceBoardCard({ type }: { type: ServiceType }) {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const meta = SERVICE_TYPE_META[type];
  const Icon = meta.icon;
  const minFee = serviceMinFee(config, type);

  return (
    <article className="group relative flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-sm transition-[border-color,box-shadow] hover:border-electric/40 hover:shadow-md sm:p-7">
      <span className="flex size-12 items-center justify-center rounded-xl border border-electric/20 bg-electric/10 text-electric">
        <Icon className="size-6" aria-hidden />
      </span>
      <h3 className="mt-5 text-xl font-bold text-foreground">{L(meta.ar, meta.en)}</h3>
      <p className="mt-2 flex-1 text-sm leading-7 text-muted-foreground">{L(meta.descAr, meta.descEn)}</p>

      <div className="mt-6 flex items-end justify-between gap-4 border-t border-border pt-5">
        <div className="flex flex-col gap-0.5">
          {minFee != null ? (
            <>
              <span className="text-xs text-muted-foreground">{L("المعاينة من", "Inspection from")}</span>
              <span className="text-lg font-bold tabular-nums text-foreground">{formatCurrency(minFee)}</span>
            </>
          ) : (
            <span className="text-sm font-medium text-muted-foreground">
              {L("السعر حسب المحافظة", "Price depends on the governorate")}
            </span>
          )}
        </div>
        {/* The stretched link makes the whole card the booking target. */}
        <Button asChild variant="electric" size="sm" className="shrink-0">
          <Link
            href={`/services/book?type=${type}`}
            className="after:absolute after:inset-0 after:rounded-2xl after:content-['']"
          >
            {L("احجز معاينة", "Book inspection")}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
        </Button>
      </div>
    </article>
  );
}

/**
 * Maintenance & repair pitch: the three non-installation service types, an
 * emergency callout for urgent breakdowns, and a link into the fault guides.
 */
export function MaintenanceSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <section className="border-y border-border bg-surface py-16 md:py-24">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex max-w-2xl flex-col items-start gap-4">
            <Badge variant="electric">{L("خدمات ما بعد التركيب", "After-installation services")}</Badge>
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-foreground md:text-4xl">
              {L("صيانة وإصلاح", "Maintenance and repair")}
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground">
              {L(
                "مهندس يعاين الأسانسير في الموقع ويحدد المطلوب، وبعدها بتوصلك التكلفة قبل أي تنفيذ.",
                "An engineer inspects the elevator on site and scopes the work, and you get the cost before anything is done.",
              )}
            </p>
          </div>
          <Button asChild variant="outline" className="self-start md:self-auto">
            <Link href="/guides">
              <BookOpen className="size-4" aria-hidden />
              {L("دليل الأعطال الشائعة", "Common fault guides")}
            </Link>
          </Button>
        </div>

        <motion.div {...fadeUp} className="grid gap-5 md:grid-cols-3">
          {TYPES.map((type) => (
            <ServiceBoardCard key={type} type={type} />
          ))}
        </motion.div>

        <EmergencyCallout className="mt-6" />
      </div>
    </section>
  );
}
