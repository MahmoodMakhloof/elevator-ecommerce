"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, LifeBuoy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import type { TraderProfile } from "@/lib/types";

interface VerificationStatusBannerProps {
  /**
   * Pass the already-fetched profile to avoid a duplicate request. When
   * omitted, the banner fetches it itself (and stays hidden if that fails).
   */
  trader?: Pick<TraderProfile, "isVerified"> | null;
}

/**
 * Warns an unverified account that it is invisible to customers.
 *
 * The pricing engine drops every listing whose supplier fails
 * `isActive && isVerified`, and unverified factories are never offered cabin
 * jobs. Verification is admin-only, so the banner points at support rather
 * than offering an action the user cannot take.
 */
export function VerificationStatusBanner({ trader: traderProp }: VerificationStatusBannerProps) {
  const { t } = useI18n();
  const isFactory = useAuthStore((s) => s.portalRole() === "CABIN_MANUFACTURER");
  const selfFetch = traderProp === undefined;
  const [fetched, setFetched] = useState<Pick<TraderProfile, "isVerified"> | null>(null);

  useEffect(() => {
    if (!selfFetch) return;
    let cancelled = false;
    apiClient
      .getMyTraderProfile()
      .then((data: TraderProfile) => {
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
  if (!trader || trader.isVerified) return null;

  return (
    <div
      role="status"
      className="flex flex-col gap-4 rounded-md border border-warning/30 bg-warning-soft p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded bg-card text-warning [&_svg]:size-4"
          aria-hidden="true"
        >
          <Clock />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-semibold text-foreground">{t.dashboard.verificationPendingTitle}</p>
          <p className="text-sm leading-relaxed text-foreground/80">
            {isFactory ? t.dashboard.verificationPendingBodyFactory : t.dashboard.verificationPendingBody}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t.dashboard.verificationPendingHint}
          </p>
        </div>
      </div>
      <Button variant="outline" size="sm" className="shrink-0 self-start sm:self-center" asChild>
        <Link href="/dashboard/support">
          <LifeBuoy aria-hidden="true" />
          {t.dashboard.verificationContactSupport}
        </Link>
      </Button>
    </div>
  );
}
