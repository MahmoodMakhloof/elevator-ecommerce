"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { PageContainer } from "@/components/layout/PageContainer";
import {
  LoyaltyCard,
  useLoyalty,
  useLoyaltyTierName,
  LOYALTY_TIER_STYLE,
} from "@/components/loyalty/LoyaltyCard";
import { useI18n } from "@/lib/i18n";
import { cn, formatCurrency, tFmt } from "@/lib/utils";
import type { LoyaltyTier, LoyaltyTierConfig } from "@/lib/types";
import { Check, Info, ShieldCheck, ArrowRight, Sparkles } from "lucide-react";

/** Guest fallback — mirrors the backend defaults so the page works logged-out. */
const FALLBACK_TIERS: LoyaltyTierConfig[] = [
  { tier: "BRONZE", threshold: 0, discountPercent: 0 },
  { tier: "SILVER", threshold: 50000, discountPercent: 1 },
  { tier: "GOLD", threshold: 150000, discountPercent: 2 },
];
const FALLBACK_WINDOW_DAYS = 90;

export function RewardsContent() {
  const { t, locale } = useI18n();
  const tierName = useLoyaltyTierName();
  const { profile } = useLoyalty();
  const pctSign = locale === "ar" ? "٪" : "%";

  const tiers =
    profile?.enabled && profile.tiers?.length ? profile.tiers : FALLBACK_TIERS;
  const windowDays = profile?.enabled
    ? profile.windowDays
    : FALLBACK_WINDOW_DAYS;
  const currentTier = profile?.enabled ? profile.tier : null;

  const tierPerks: Record<LoyaltyTier, string[]> = {
    BRONZE: [t.loyalty.bronzePerk1, t.loyalty.bronzePerk2],
    SILVER: [t.loyalty.silverPerk1, t.loyalty.silverPerk2],
    GOLD: [t.loyalty.goldPerk1, t.loyalty.goldPerk2, t.loyalty.goldPerk3],
  };

  return (
    <PageContainer>
      <PageHeader
        breadcrumb={
          <Badge variant="electric">
            <Sparkles aria-hidden />
            {t.loyalty.heroBadge}
          </Badge>
        }
        title={t.loyalty.heroTitle}
        description={t.loyalty.heroDescription}
      />

      {/* Logged-in: current status card */}
      {profile?.enabled && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
          className="max-w-3xl"
        >
          <LoyaltyCard profile={profile} hideLink />
        </motion.div>
      )}

      {/* Tiers */}
      <section className="mt-10 md:mt-12">
        <SectionHeader
          className="mb-6 md:mb-8"
          title={t.loyalty.tiersTitle}
          description={t.loyalty.tiersDescription}
        />

        <div className="grid gap-5 pt-3 md:grid-cols-3">
          {tiers.map((cfg, i) => {
            const style = LOYALTY_TIER_STYLE[cfg.tier];
            const Icon = style.icon;
            const isCurrent = currentTier === cfg.tier;
            return (
              <motion.div
                key={cfg.tier}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{
                  duration: 0.4,
                  ease: "easeOut",
                  delay: i * 0.04,
                }}
              >
                <Card
                  className={cn("relative h-full", isCurrent && "shadow-md")}
                  style={
                    isCurrent
                      ? { borderColor: style.color, borderWidth: 2 }
                      : undefined
                  }
                >
                  <CardContent className="flex h-full flex-col p-5 md:p-6">
                    {isCurrent && (
                      <span
                        className="absolute -top-3 start-5 rounded-full px-3 py-0.5 text-caption font-bold shadow-sm"
                        style={{
                          backgroundColor: style.color,
                          color: style.contrast,
                        }}
                      >
                        {t.loyalty.yourTierBadge}
                      </span>
                    )}
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: style.soft,
                          color: style.color,
                        }}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <p
                          className="text-h3 font-bold"
                          style={{ color: style.color }}
                        >
                          {tierName(cfg.tier)}
                        </p>
                        <p className="text-small font-semibold text-success tabular-nums">
                          {cfg.discountPercent > 0
                            ? `${t.loyalty.automaticDiscount} ${cfg.discountPercent}${pctSign}`
                            : "—"}
                        </p>
                      </div>
                    </div>

                    <p className="mt-4 rounded bg-surface px-3 py-2 text-caption leading-relaxed text-muted-foreground">
                      {cfg.tier === "BRONZE"
                        ? t.loyalty.bronzeThreshold
                        : tFmt(t.loyalty.tierThreshold, {
                            amount: formatCurrency(cfg.threshold),
                            days: windowDays,
                          })}
                    </p>

                    <ul className="mt-4 space-y-2.5 text-small">
                      {tierPerks[cfg.tier].map((perk) => (
                        <li key={perk} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                          <span className="leading-relaxed text-foreground">
                            {perk}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>

        {/* No-coupons note */}
        <Alert variant="info" role="note" className="mt-8 max-w-3xl">
          <Info className="h-4 w-4" aria-hidden />
          <p className="text-small leading-relaxed">{t.loyalty.autoApplyNote}</p>
        </Alert>
      </section>

      {/* CTA + warranty footer */}
      <section className="mt-10 border-t border-border pt-8 text-center md:mt-12 md:pt-10">
        {!profile?.enabled && (
          <Button size="touch" variant="electric" asChild className="group mb-6 w-full sm:w-auto">
            <Link href="/items">
              {t.common.getStarted}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
            </Link>
          </Button>
        )}
        <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-small text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-success" />
          <span>{t.loyalty.guaranteeFooter}</span>
          <Link
            href="/warranty"
            className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
          >
            {t.footer.warranty}
          </Link>
        </p>
      </section>
    </PageContainer>
  );
}
