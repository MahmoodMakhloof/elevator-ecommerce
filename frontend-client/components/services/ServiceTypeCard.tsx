"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { SERVICE_TYPE_META, serviceMinFee } from "@/lib/services/labels";
import type { ServiceType } from "@/lib/services/types";
import { formatCurrency, cn } from "@/lib/utils";

/**
 * Icon, title, description, a fee line and a booking CTA for one
 * `ServiceType`. Degrades gracefully when the type has no governorate
 * coverage yet (`serviceMinFee` returns null) — shows "السعر حسب المحافظة"
 * instead of crashing or printing "EGP 0".
 */
export function ServiceTypeCard({ type, className }: { type: ServiceType; className?: string }) {
  const { locale } = useI18n();
  const config = useSiteConfig();
  const meta = SERVICE_TYPE_META[type];
  const Icon = meta.icon;
  const minFee = serviceMinFee(config, type);

  const title = locale === "ar" ? meta.ar : meta.en;
  const description = locale === "ar" ? meta.descAr : meta.descEn;
  const feeLabel =
    minFee != null
      ? locale === "ar"
        ? `المعاينة من ${formatCurrency(minFee)}`
        : `Inspection from ${formatCurrency(minFee)}`
      : locale === "ar"
        ? "السعر حسب المحافظة"
        : "Price depends on the governorate";

  return (
    <Card className={cn("flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md", className)}>
      <CardContent className="flex flex-1 flex-col p-6">
        <span className="mb-4 flex size-11 items-center justify-center rounded-lg bg-electric/10 text-electric">
          <Icon className="size-5" />
        </span>
        <h3 className="text-lg font-bold text-foreground">{title}</h3>
        <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{description}</p>
        <p className="mt-4 text-sm font-semibold text-electric">{feeLabel}</p>
        <Button asChild variant="electric" className="mt-4 w-full">
          <Link href={`/services/book?type=${type}`}>
            {locale === "ar" ? "احجز معاينة" : "Book inspection"}
            <ArrowRight className="size-4 rtl:rotate-180" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
