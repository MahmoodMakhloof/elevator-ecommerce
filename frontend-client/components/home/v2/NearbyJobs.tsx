"use client";

/**
 * «شغل قريب منك» (the app's NearbyJobs): requests for a technician or a company
 * sent to my provider profile. Each row: a tile (amber when urgent), the full
 * title, the distance and age, «قدّم عرضًا». Verified and without a profile yet,
 * no request can arrive: ProviderSetup takes the VerifyCard's place with that one
 * step.
 */
import Link from "next/link";
import { UserPlus, Wrench, Zap } from "lucide-react";
import { useMarket } from "@/components/market/shared";
import { useV2 } from "@/lib/i18n/v2";
import { cn } from "@/lib/utils";

export interface JobEntry {
  id: string;
  title: string;
  urgent: boolean;
  createdAt: string;
  distanceKm: number | null;
  offered: boolean;
}

/** `quiet`: another button on the page is the filled one. */
export function ProviderSetup({ company = false, quiet = false, className }: { company?: boolean; quiet?: boolean; className?: string }) {
  const c = useV2();
  const [title, body] = company ? c.home.providerSetupCompany : c.home.providerSetup;
  return (
    <section
      data-testid="provider-setup"
      className={cn("flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1 lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:p-5", className)}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-md bg-action-soft text-action-text">
          <UserPlus className="size-[22px]" strokeWidth={1.75} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="m-0 text-base font-bold leading-snug">{title}</h2>
          <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">{body}</p>
        </div>
      </div>
      <Link
        href="/provider/profile"
        className={cn(
          "focus-ring press flex h-12 shrink-0 items-center justify-center rounded-md px-6 text-[15px] font-semibold",
          quiet ? "border-[1.5px] border-action! text-action-text hover:bg-action-soft" : "bg-action text-action-foreground hover:bg-action-hover",
        )}
      >
        {c.home.providerSetupCta}
      </Link>
    </section>
  );
}

export function NearbyJobs({ jobs }: { jobs: JobEntry[] }) {
  const c = useV2();
  const { ago } = useMarket();
  return (
    <ul className="m-0 list-none rounded-lg bg-card p-0 shadow-1">
      {jobs.map((j, i) => {
        const Icon = j.urgent ? Zap : Wrench;
        return (
          <li key={j.id} className={cn(i > 0 && "border-t border-divider!")}>
            <Link href={`/provider/jobs/${j.id}`} className="group/row focus-ring flex min-h-[72px] items-center gap-3 rounded-lg px-4 py-3">
              <span
                aria-hidden
                className={cn("grid size-11 shrink-0 place-items-center rounded-sm", j.urgent ? "bg-signal-soft text-signal-soft-foreground" : "bg-action-soft text-action-text")}
              >
                <Icon className="size-[22px]" strokeWidth={1.75} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 text-[15px] font-bold leading-[1.6]">{j.title}</span>
                <span className="line-clamp-1 text-[13px] leading-[1.6] text-muted-foreground tabular">
                  {j.urgent ? <span className="font-bold text-signal-soft-foreground">{c.home.urgent} · </span> : null}
                  {[j.distanceKm != null ? c.market.km(j.distanceKm) : null, ago(j.createdAt)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="press flex h-11 shrink-0 items-center justify-center rounded-md border-[1.5px] border-action! px-3 text-sm font-semibold text-action-text transition-colors group-hover/row:bg-action-soft">
                {j.offered ? c.market.offer : c.home.sendOffer}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
