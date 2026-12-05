"use client";

/**
 * The open-market usage meter («استخدمت ٧ من ٢٠ عرضًا هذا الشهر»), shown only
 * when the profit switch is on (phase ≠ OPEN). Links to the plan page.
 */

import * as React from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { interpolate, useI18n } from "@/lib/i18n";
import type { TraderMarketPlan } from "@/lib/market";

export function UsageMeter() {
  const { t, locale } = useI18n();
  const m = t.market;
  const [plan, setPlan] = React.useState<TraderMarketPlan | null>(null);
  React.useEffect(() => {
    apiClient.getMarketPlan().then(setPlan).catch(() => undefined);
  }, []);
  const u = plan?.usage;
  if (!u?.show) return null;
  const out = u.limited && (u.remaining ?? 0) <= 0;
  const pct = u.limit ? Math.min(100, Math.round((u.used / Math.max(1, u.limit)) * 100)) : 0;
  return (
    <Link href="/dashboard/market/plan" className={`block space-y-1.5 rounded-lg border p-3 text-sm hover:bg-muted/40 ${out ? "border-amber-400 bg-amber-50" : ""}`}>
      <p className="font-medium">
        {u.limited ? interpolate(m.usage, { used: u.used, limit: u.limit ?? 0 }) : u.tier === "EXEMPT" ? m.usageExempt : m.usageUnlimited}
      </p>
      {u.limited && (
        <div className="h-1.5 overflow-hidden rounded bg-muted">
          <div className={`h-1.5 ${out ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      {u.limited && u.resetsAt && (
        <p className="text-xs text-muted-foreground">{interpolate(m.usageResets, { date: new Date(u.resetsAt).toLocaleDateString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US") })}</p>
      )}
      {out && <p className="text-xs font-semibold text-primary">{m.upgrade}</p>}
    </Link>
  );
}
