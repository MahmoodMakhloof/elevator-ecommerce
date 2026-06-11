"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CreditCard, ShieldAlert } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import type { TraderProfile } from "@/lib/types";

interface CreditStatusBannerProps {
  /**
   * Pass the already-fetched trader profile to avoid a duplicate request.
   * When omitted, the banner fetches the profile itself.
   */
  trader?: TraderProfile | null;
}

export function CreditStatusBanner({ trader: traderProp }: CreditStatusBannerProps) {
  const { t, locale } = useI18n();
  const selfFetch = traderProp === undefined;
  const [fetchedTrader, setFetchedTrader] = useState<TraderProfile | null>(null);

  useEffect(() => {
    if (!selfFetch) return;
    let cancelled = false;
    apiClient
      .getMyTraderProfile()
      .then((data: TraderProfile) => {
        if (!cancelled) setFetchedTrader(data);
      })
      .catch(() => {
        /* banner is non-critical; stay hidden on failure */
      });
    return () => {
      cancelled = true;
    };
  }, [selfFetch]);

  const trader = selfFetch ? fetchedTrader : traderProp;
  if (!trader) return null;

  const balance = trader.commissionBalance ?? 0;
  const limit = trader.creditLimit ?? null;
  const blocked = trader.creditBlocked === true;

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG", {
      style: "currency",
      currency: "EGP",
      maximumFractionDigits: 0,
    }).format(amount);

  // Blocked: highest priority red alert
  if (blocked) {
    return (
      <Card className="border-2 border-red-500/60 bg-red-50 dark:bg-red-950/30 shadow-lg">
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/40 shrink-0">
                <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <p className="font-bold text-red-700 dark:text-red-300">
                  {t.dashboard.creditBlockedTitle}
                </p>
                <p className="text-sm text-red-700/90 dark:text-red-300/90 mt-1">
                  {t.dashboard.creditBlockedBody
                    .replace("{balance}", formatCurrency(balance))
                    .replace("{limit}", limit !== null ? formatCurrency(limit) : "—")}
                </p>
              </div>
            </div>
            <Button variant="destructive" className="shrink-0" asChild>
              <Link href="/dashboard/balance">
                <CreditCard className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                {t.dashboard.creditPayInvoice}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // No usable limit: show balance only (no progress bar)
  if (limit === null || limit === 0) {
    return (
      <Card className="border-2 shadow-sm">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <CreditCard className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">
                  {t.dashboard.creditCommissionBalance}
                </p>
                <p className="text-xl font-bold">{formatCurrency(balance)}</p>
              </div>
            </div>
            {limit === 0 && (
              <Badge variant="outline" className="text-muted-foreground">
                {t.dashboard.creditLimitLabel}: {t.dashboard.creditNoLimit}
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  const percent = Math.min(100, Math.max(0, (balance / limit) * 100));
  const isRed = percent >= 90;
  const isAmber = percent >= 70;
  const barColor = isRed ? "bg-red-500" : isAmber ? "bg-amber-500" : "bg-emerald-500";
  const textColor = isRed
    ? "text-red-600 dark:text-red-400"
    : isAmber
      ? "text-amber-600 dark:text-amber-400"
      : "text-emerald-600 dark:text-emerald-400";
  const borderClass = isRed
    ? "border-red-300 dark:border-red-800"
    : isAmber
      ? "border-amber-300 dark:border-amber-800"
      : "";

  return (
    <Card className={`border-2 shadow-sm ${borderClass}`}>
      <CardContent className="pt-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <CreditCard className="h-5 w-5 text-primary" />
            </div>
            <p className="font-semibold">{t.dashboard.creditUsageTitle}</p>
          </div>
          <p className={`text-sm font-bold ${textColor}`} dir="ltr">
            {percent.toFixed(0)}%
          </p>
        </div>

        <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${percent}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {t.dashboard.creditCommissionBalance}:{" "}
            <span className="font-semibold text-foreground">{formatCurrency(balance)}</span>
          </span>
          <span>
            {t.dashboard.creditLimitLabel}:{" "}
            <span className="font-semibold text-foreground">{formatCurrency(limit)}</span>
          </span>
        </div>

        {isAmber && (
          <div className="flex items-center gap-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
              {t.dashboard.creditNearLimit}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
