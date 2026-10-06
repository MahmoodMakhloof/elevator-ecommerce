"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Crown, Medal, Award, ChevronLeft, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import { loadLoyaltyFor } from "@/lib/loyalty/load";
import { useAuthStore } from "@/lib/store/auth.store";
import type { LoyaltyProfile, LoyaltyTier } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { cn, formatCurrency, tFmt } from "@/lib/utils";

/**
 * Tier visual identity — Bronze/Silver/Gold mapped onto design tokens so the
 * tiers follow the theme (light & dark) instead of fixed hex colors:
 * Bronze = neutral base tier, Silver = info blue-gray, Gold = warning amber.
 * `color`/`soft`/`contrast` are CSS values built from token variables.
 */
export const LOYALTY_TIER_STYLE: Record<
  LoyaltyTier,
  { icon: typeof Crown; color: string; soft: string; contrast: string }
> = {
  BRONZE: {
    icon: Award,
    color: "hsl(var(--muted-foreground))",
    soft: "hsl(var(--muted))",
    contrast: "hsl(var(--background))",
  },
  SILVER: {
    icon: Medal,
    color: "hsl(var(--info))",
    soft: "hsl(var(--info-soft))",
    contrast: "hsl(var(--info-foreground))",
  },
  GOLD: {
    icon: Crown,
    color: "hsl(var(--warning))",
    soft: "hsl(var(--warning-soft))",
    contrast: "hsl(var(--warning-foreground))",
  },
};

export function useLoyaltyTierName() {
  const { t } = useI18n();
  return (tier: LoyaltyTier | null | undefined): string => {
    switch (tier) {
      case "SILVER":
        return t.loyalty.tierSilver;
      case "GOLD":
        return t.loyalty.tierGold;
      case "BRONZE":
        return t.loyalty.tierBronze;
      default:
        return "";
    }
  };
}

/**
 * Fetches the signed-in customer's loyalty profile.
 *
 * Gated on the auth store's user: /client/loyalty/me is JWT-guarded and a
 * 401 from it would make the API client redirect to /login, so guests (and
 * the first paint, before the session check resolves) make no request and
 * get a null profile. Re-fetches when the signed-in user changes.
 * `loaded` turns true once there is an answer: the profile (or an error) for
 * a user, or the session check saying nobody is signed in.
 */
export function useLoyalty() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const sessionKnown = useAuthStore((s) => s.sessionState !== "unknown");
  const [result, setResult] = useState<{ userId: string; profile: LoyaltyProfile | null } | null>(
    null,
  );

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void loadLoyaltyFor(userId, () => apiClient.getMyLoyalty()).then((profile) => {
      if (!cancelled) setResult({ userId, profile });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // A result only counts for the user it was fetched for (no leak across logout/login).
  const current = userId && result?.userId === userId ? result : null;
  const profile = current?.profile ?? null;
  const loaded = userId ? current !== null : sessionKnown;

  return { profile, loaded };
}

function ProgressBar({
  value,
  color,
  className,
}: {
  value: number;
  color: string;
  className?: string;
}) {
  const pct = Math.min(100, Math.max(0, value * 100));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width: `${pct}%`, backgroundColor: color }}
      />
    </div>
  );
}

export interface LoyaltyCardProps {
  variant?: "full" | "strip";
  /** Pass an already-fetched profile to avoid a duplicate request. */
  profile?: LoyaltyProfile | null;
  /** Hide the "learn more" link (e.g. on the /rewards page itself). */
  hideLink?: boolean;
  className?: string;
}

export function LoyaltyCard({
  variant = "full",
  profile: profileProp,
  hideLink = false,
  className,
}: LoyaltyCardProps) {
  const { t, locale } = useI18n();
  const tierName = useLoyaltyTierName();
  const { profile: fetched } = useLoyalty();
  const profile = profileProp !== undefined ? profileProp : fetched;
  const pctSign = locale === "ar" ? "٪" : "%";

  // Guests, errors, or program disabled → render nothing.
  if (!profile || !profile.enabled) return null;

  const style = LOYALTY_TIER_STYLE[profile.tier] ?? LOYALTY_TIER_STYLE.BRONZE;
  const Icon = style.icon;
  const nextStyle = profile.nextTier ? LOYALTY_TIER_STYLE[profile.nextTier] : null;

  const nextTierDiscount = profile.nextTier
    ? profile.tiers.find((cfg) => cfg.tier === profile.nextTier)?.discountPercent ?? 0
    : 0;

  const motivator =
    profile.nextTier && profile.amountToNextTier != null
      ? tFmt(t.loyalty.progressMotivator, {
          amount: formatCurrency(profile.amountToNextTier),
          tier: tierName(profile.nextTier),
          discount: nextTierDiscount,
        })
      : null;

  const stripMotivator =
    profile.nextTier && profile.amountToNextTier != null
      ? tFmt(t.loyalty.unlockMotivator, {
          amount: formatCurrency(profile.amountToNextTier),
          discount: nextTierDiscount,
        })
      : null;

  if (variant === "strip") {
    return (
      <Card className={cn("overflow-hidden", className)}>
        <CardContent className="flex items-center gap-3 p-3.5">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: style.soft, color: style.color }}
          >
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span
                className="text-sm font-semibold"
                style={{ color: style.color }}
              >
                {tierName(profile.tier)}
              </span>
              {profile.discountPercent > 0 && (
                <span className="text-xs font-medium text-success">
                  {t.loyalty.automaticDiscount} {profile.discountPercent}
                  {pctSign}
                </span>
              )}
            </div>
            {profile.nextTier && profile.progressToNextTier != null ? (
              <>
                <ProgressBar
                  value={profile.progressToNextTier}
                  color={nextStyle?.color ?? style.color}
                  className="mt-1.5"
                />
                <p className="mt-1.5 truncate text-xs text-muted-foreground">
                  {stripMotivator}
                </p>
              </>
            ) : (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t.loyalty.goldTopTier}
              </p>
            )}
          </div>
          {!hideLink && (
            <Link
              href="/rewards"
              aria-label={t.loyalty.seeRewards}
              className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
            </Link>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardContent className="p-6">
        {/* Header: tier identity + current discount */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: style.soft, color: style.color }}
            >
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t.loyalty.yourTier}
              </p>
              <p
                className="text-lg font-bold tracking-tight"
                style={{ color: style.color }}
              >
                {tierName(profile.tier)}
              </p>
            </div>
          </div>
          <div className="text-end">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t.loyalty.currentDiscount}
            </p>
            <p className="text-lg font-bold tabular-nums text-success">
              {profile.discountPercent}
              {pctSign}
            </p>
          </div>
        </div>

        {/* Delivered value in window */}
        <p className="mt-4 rounded-lg bg-surface px-3.5 py-2.5 text-sm text-muted-foreground">
          {tFmt(t.loyalty.deliveredWindow, {
            days: profile.windowDays,
            amount: formatCurrency(profile.deliveredValueInWindow),
          })}
        </p>

        {profile.nextTier && profile.progressToNextTier != null ? (
          <div className="mt-4">
            <ProgressBar
              value={profile.progressToNextTier}
              color={nextStyle?.color ?? style.color}
            />
            <p className="mt-2.5 flex items-start gap-2 text-sm font-medium leading-relaxed text-foreground">
              <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-success rtl:-scale-x-100" />
              {motivator}
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            <p
              className="flex items-start gap-2 text-sm font-semibold leading-relaxed"
              style={{ color: style.color }}
            >
              <Crown className="mt-0.5 h-4 w-4 shrink-0" />
              {t.loyalty.goldTopTier}
            </p>
            {profile.monthlyCap > 0 && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {tFmt(t.loyalty.monthlyCapUsage, {
                  used: formatCurrency(profile.monthlyDiscountUsed),
                  cap: formatCurrency(profile.monthlyCap),
                  remaining: formatCurrency(profile.monthlyCapRemaining),
                })}
              </p>
            )}
          </div>
        )}

        {!hideLink && (
          <Link
            href="/rewards"
            className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary transition-colors hover:underline"
          >
            {t.loyalty.seeRewards}
            <ChevronLeft className="h-3.5 w-3.5 ltr:rotate-180" />
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
