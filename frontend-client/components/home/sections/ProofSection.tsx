"use client";

import Link from "next/link";
import { ArrowRight, Images } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { MontraReviewsSection } from "@/components/trust/MontraReviewsSection";
import { useI18n } from "@/lib/i18n";
import type { ReviewSummary } from "@/lib/trust/types";

/**
 * Proof (spec §4.8): real customer reviews with the public rating (hidden by
 * `MontraReviewsSection` until it clears the threshold) and a way into the
 * completed-projects gallery (only when the gallery has projects — the same
 * rule the footer uses). Nothing is shown that the data does not back.
 */
export function ProofSection({ reviewSummary, hasGallery }: { reviewSummary?: ReviewSummary | null; hasGallery: boolean }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <>
      <MontraReviewsSection summary={reviewSummary} />
      {hasGallery ? (
        <Section className="py-10 md:py-14">
          <Card className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center md:p-6">
            <span className="flex size-12 shrink-0 items-center justify-center rounded bg-accent text-primary" aria-hidden>
              <Images className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-h3 text-foreground">{L("مشاريع نفذناها", "Completed projects")}</h2>
              <p className="mt-1 text-small text-muted-foreground">
                {L("شوف مصاعد ركّبناها في مباني زي مبناك.", "See elevators we installed in buildings like yours.")}
              </p>
            </div>
            <Button asChild variant="outline" size="touch" className="w-full sm:w-auto">
              <Link href="/projects-gallery">
                {L("شوف المشاريع", "View projects")}
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
              </Link>
            </Button>
          </Card>
        </Section>
      ) : null}
    </>
  );
}
