"use client";

import { BadgeCheck, Building2, User, Wrench } from "lucide-react";
import { interpolate, useI18n } from "@/lib/i18n";
import type { Requester } from "@/lib/market";

/** Who is asking: verified technician / company or an individual, and how active they are. */
export function RequesterBadge({ requester }: { requester: Requester }) {
  const { t } = useI18n();
  const m = t.market;
  const verified = requester.proType !== null;
  const Icon = requester.proType === "COMPANY" ? Building2 : requester.proType === "TECHNICIAN" ? Wrench : User;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
          verified ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-muted text-muted-foreground"
        }`}
      >
        <Icon className="size-3.5" />
        {requester.proType === "COMPANY" ? m.company : requester.proType === "TECHNICIAN" ? m.technician : m.individual}
        {verified && <BadgeCheck className="size-3.5" />}
      </span>
      {requester.companyName && <span className="font-medium">{requester.companyName}</span>}
      <span className="text-muted-foreground">{interpolate(m.requestsCount, { count: requester.requestsCount })}</span>
    </span>
  );
}
