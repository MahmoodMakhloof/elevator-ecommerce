"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  LoyaltyCard,
  useLoyalty,
  useLoyaltyTierName,
  LOYALTY_TIER_STYLE,
} from "@/components/loyalty/LoyaltyCard";
import { useI18n } from "@/lib/i18n";
import { InviteCard } from "@/components/referral/InviteCard";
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
  const pctSign = locale === "ar" ? "%" : "%";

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
    <div className="container mx-auto px-3 py-7 sm:px-5 lg:px-8 lg:py-14">
      {/* Hero */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative overflow-hidden rounded-lg bg-ink px-6 py-9 text-center text-ink-foreground md:py-14"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,hsl(var(--electric)/0.16),transparent_60%)]" />
        <div className="relative mx-auto max-w-2xl">
          <Badge variant="electric" className="mb-4">
            <Sparkles className="h-3 w-3" />
            {t.loyalty.heroBadge}
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
            {t.loyalty.heroTitle}
          </h1>
          <p className="mt-4 leading-relaxed text-ink-foreground/75">
            {t.loyalty.heroDescription}
          </p>
        </div>
      </motion.section>

      {/* Logged-in: current status card */}
      {profile?.enabled && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
          className="mx-auto mt-8 max-w-3xl"
        >
          <LoyaltyCard profile={profile} hideLink />
        </motion.div>
      )}

      {/* «هات زميلك» (growth item 4) */}
      <div className="mx-auto mt-8 max-w-3xl">
        <InviteCard />
      </div>

      {/* Tiers */}
      <section className="mt-14 md:mt-16">
        <div className="mx-auto mb-6 max-w-2xl text-center">
          <Badge variant="outline" className="mb-3">
            {t.loyalty.heroBadge}
          </Badge>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {t.loyalty.tiersTitle}
          </h2>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            {t.loyalty.tiersDescription}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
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
                  <CardContent className="flex h-full flex-col p-4">
                    {isCurrent && (
                      <span
                        className="absolute -top-3 start-5 rounded-md px-3 py-0.5 text-xs font-bold shadow-sm"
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
                          className="text-lg font-bold tracking-tight"
                          style={{ color: style.color }}
                        >
                          {tierName(cfg.tier)}
                        </p>
                        <p className="text-sm font-semibold text-success tabular-nums">
                          {cfg.discountPercent > 0
                            ? `${t.loyalty.automaticDiscount} ${cfg.discountPercent}${pctSign}`
                            : "—"}
                        </p>
                      </div>
                    </div>

                    <p className="mt-4 rounded-lg bg-surface px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                      {cfg.tier === "BRONZE"
                        ? t.loyalty.bronzeThreshold
                        : tFmt(t.loyalty.tierThreshold, {
                            amount: formatCurrency(cfg.threshold),
                            days: windowDays,
                          })}
                    </p>

                    <ul className="mt-4 space-y-2.5 text-sm">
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
        <div className="mx-auto mt-8 flex max-w-3xl items-start gap-2.5 rounded-lg bg-info-soft px-4 py-3 text-sm leading-relaxed text-info">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{t.loyalty.autoApplyNote}</span>
        </div>
      </section>

      {/* CTA + warranty footer */}
      <section className="mx-auto mt-14 max-w-3xl border-t border-border pt-10 text-center">
        {!profile?.enabled && (
          <Button size="lg" variant="electric" asChild className="group mb-6">
            <Link href="/items">
              {t.common.getStarted}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
            </Link>
          </Button>
        )}
        <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-success" />
          <span>{t.loyalty.guaranteeFooter}</span>
          <Link
            href="/warranty"
            className="font-semibold text-primary hover:underline"
          >
            {t.footer.warranty}
          </Link>
        </p>
      </section>
    </div>
  );
}
