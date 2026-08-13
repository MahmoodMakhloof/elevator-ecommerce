"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Clock, LifeBuoy } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import type { TraderProfile } from "@/lib/types";

interface VerificationStatusBannerProps {
  /**
   * Pass the already-fetched trader profile to avoid a duplicate request.
   * When omitted, the banner fetches the profile itself.
   */
  trader?: TraderProfile | null;
}

/**
 * Warns an unverified trader that their listings are invisible to customers.
 *
 * The pricing engine drops every listing whose supplier fails
 * `isActive && isVerified` (backend/src/pricing-engine/pricing-engine.service.ts),
 * so the storefront renders the product as "Currently unavailable" even though
 * the listing itself is ACTIVE with stock. Nothing in this dashboard used to say
 * so, which is how a supplier could add pricing and stock and reasonably believe
 * they were live. Verification is admin-only, so the banner points at support
 * rather than offering an action the trader cannot take.
 */
export function VerificationStatusBanner({
  trader: traderProp,
}: VerificationStatusBannerProps) {
  const { t } = useI18n();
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
  if (!trader || trader.isVerified) return null;

  return (
    <Card className="border-2 border-amber-500/60 bg-amber-50 dark:bg-amber-950/30 shadow-lg">
      <CardContent className="pt-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/40 shrink-0">
              <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="font-bold text-amber-800 dark:text-amber-200">
                {t.dashboard.verificationPendingTitle}
              </p>
              <p className="text-sm text-amber-800/90 dark:text-amber-200/90 mt-1">
                {t.dashboard.verificationPendingBody}
              </p>
              <p className="text-xs text-amber-700/80 dark:text-amber-300/80 mt-2">
                {t.dashboard.verificationPendingHint}
              </p>
            </div>
          </div>
          <Button variant="outline" className="shrink-0" asChild>
            <Link href="/dashboard/support">
              <LifeBuoy className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
              {t.dashboard.verificationContactSupport}
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
