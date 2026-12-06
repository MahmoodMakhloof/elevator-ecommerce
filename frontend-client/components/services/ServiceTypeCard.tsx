"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { SERVICE_TYPE_META } from "@/lib/services/labels";
import { SERVICE_TYPE_SLUG, offerRequestHref } from "@/lib/services/offer-request";
import type { ServiceType } from "@/lib/services/types";
import { cn } from "@/lib/utils";

/**
 * Icon, title, description and «اطلب عروضًا» for one kind of elevator work.
 * Open market (owner decision, 2026-12-06): the link opens the offers
 * request with the matching category pre-selected; each provider states its
 * own visit fee in its offer, so the card shows no Montra fee.
 */
export function ServiceTypeCard({ type, className }: { type: ServiceType; className?: string }) {
  const { locale } = useI18n();
  const meta = SERVICE_TYPE_META[type];
  const Icon = meta.icon;
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <Card className={cn("flex h-full flex-col overflow-hidden", className)}>
      <CardContent className="flex flex-1 flex-col p-4">
        <span className="mb-4 flex size-10 items-center justify-center rounded-md bg-action-soft text-action-text">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden />
        </span>
        <h3 className="text-lg font-bold text-foreground">{L(meta.ar, meta.en)}</h3>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-text-muted">{L(meta.descAr, meta.descEn)}</p>
        <Button asChild variant="outline" className="mt-4 w-full">
          <Link href={offerRequestHref(SERVICE_TYPE_SLUG[type])}>
            {L("اطلب عروضًا", "Get offers")}
            <span className="sr-only">: {L(meta.ar, meta.en)}</span>
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
