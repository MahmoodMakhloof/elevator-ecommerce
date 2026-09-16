"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, ShieldAlert, Wallet } from "lucide-react";

import { Money } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import type { TraderProfile } from "@/lib/types";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

/** The /traders/me fields this banner reads. */
export type CreditProfile = Pick<TraderProfile, "creditBlocked"> & {
  commissionBalance?: number | string | null;
  creditLimit?: number | string | null;
  /**
   * Limit after applying the global default (null creditLimit) — added to
   * /traders/me on another branch. Preferred over creditLimit when present.
   */
  effectiveCreditLimit?: number | string | null;
};

interface CreditStatusBannerProps {
  /**
   * Pass the already-fetched profile to avoid a duplicate request. When
   * omitted, the banner fetches it itself (and stays hidden if that fails).
   */
  trader?: CreditProfile | null;
  /**
   * Only render when the user needs to act: blocked, or at/over the warning
   * threshold. Used on the home page; the account page shows the usage always.
   */
  attentionOnly?: boolean;
  /** Hide the "account with the platform" links (when already on that page). */
  hideAccountLink?: boolean;
}

/** Share of the limit at which we start warning. */
const NEAR_LIMIT_RATIO = 0.7;

function toAmount(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * What the account owes the platform against its credit limit. Never shows a
 * commission rate or margin — only the amount owed and the limit.
 *
 * When no numeric limit is known (null, or 0 which means "no limit set for
 * this account") the bar is simply not shown; we do not claim "no limit".
 */
export function CreditStatusBanner({
  trader: traderProp,
  attentionOnly = false,
  hideAccountLink = false,
}: CreditStatusBannerProps) {
  const { t, locale } = useI18n();
  const selfFetch = traderProp === undefined;
  const [fetched, setFetched] = useState<CreditProfile | null>(null);

  useEffect(() => {
    if (!selfFetch) return;
    let cancelled = false;
    apiClient
      .getMyTraderProfile()
      .then((data: CreditProfile) => {
        if (!cancelled) setFetched(data);
      })
      .catch(() => {
        /* non-critical: stay hidden */
      });
    return () => {
      cancelled = true;
    };
  }, [selfFetch]);

  const trader = selfFetch ? fetched : traderProp;
  if (!trader) return null;

  const balance = Math.max(0, toAmount(trader.commissionBalance) ?? 0);
  const rawLimit = toAmount(trader.effectiveCreditLimit ?? trader.creditLimit);
  const limit = rawLimit !== null && rawLimit > 0 ? rawLimit : null;
  const blocked = trader.creditBlocked === true;
  const ratio = limit ? balance / limit : 0;
  const near = !blocked && limit !== null && ratio >= NEAR_LIMIT_RATIO;

  if (attentionOnly && !blocked && !near) return null;

  const percentText = formatNumber(Math.min(ratio, 1), locale, {
    style: "percent",
    maximumFractionDigits: 0,
  });

  if (blocked) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-4 rounded-md border border-destructive/30 bg-destructive-soft p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded bg-card text-destructive [&_svg]:size-4"
            aria-hidden="true"
          >
            <ShieldAlert />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-semibold text-destructive">{t.dashboard.creditBlockedTitle}</p>
            <p className="text-sm leading-relaxed text-foreground/80">
              {interpolate(t.dashboard.creditBlockedBody, { balance: formatCurrency(balance, locale) })}
            </p>
          </div>
        </div>
        {hideAccountLink ? null : (
          <Button variant="destructive" size="sm" className="shrink-0 self-start sm:self-center" asChild>
            <Link href="/dashboard/balance">
              <Wallet aria-hidden="true" />
              {t.dashboard.creditPayNow}
            </Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      role={near ? "alert" : undefined}
      className={cn(
        "flex flex-col gap-3 rounded-md border p-4 sm:p-5",
        near ? "border-warning/30 bg-warning-soft" : "border-border bg-card shadow-sm",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded [&_svg]:size-4",
              near ? "bg-card text-warning" : "bg-accent text-accent-foreground",
            )}
            aria-hidden="true"
          >
            {near ? <AlertTriangle /> : <Wallet />}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-semibold text-foreground">
              {near ? t.dashboard.creditNearTitle : t.dashboard.creditUsageTitle}
            </p>
            {near ? (
              <p className="text-sm leading-relaxed text-foreground/80">{t.dashboard.creditNearBody}</p>
            ) : null}
          </div>
        </div>
        {hideAccountLink ? null : (
          <Button variant={near ? "outline" : "ghost"} size="sm" className="shrink-0" asChild>
            <Link href="/dashboard/balance">
              {t.dashboard.creditViewAccount}
              <ArrowLeft className="ltr:rotate-180" aria-hidden="true" />
            </Link>
          </Button>
        )}
      </div>

      {limit !== null ? (
        <div className="flex flex-col gap-2">
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(ratio, 1) * 100)}
            aria-label={t.dashboard.creditUsageTitle}
          >
            <div
              className={cn("h-full rounded-full transition-[width]", near ? "bg-warning" : "bg-primary")}
              style={{ width: `${Math.min(ratio, 1) * 100}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              {t.dashboard.creditOwed}{" "}
              <Money amount={balance} className="font-semibold text-foreground" />
            </span>
            <span className="numeric">{interpolate(t.dashboard.creditUsedPercent, { percent: percentText })}</span>
            <span>
              {t.dashboard.creditLimitLabel}{" "}
              <Money amount={limit} className="font-semibold text-foreground" />
            </span>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t.dashboard.creditOwed}{" "}
          <Money amount={balance} className="text-base font-semibold text-foreground" />
        </p>
      )}
    </div>
  );
}
