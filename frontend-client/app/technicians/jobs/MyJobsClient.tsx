"use client";

/** OWNER: agent "PROVIDERS". My «اطلب فني» jobs (GET /service-jobs). */

import { OrdersSwitch } from "@/components/layout/OrdersSwitch";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus, Wrench } from "lucide-react";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { ListState, ROW } from "../_ui/list";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type JobStatus, type JobSummary } from "../_lib/api";
import { STATUS_LABEL } from "../_lib/labels";
import { arOffers } from "@/lib/i18n/plural";

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const { L } = useMarket();
  const tone = status === "OPEN" ? "success" : "neutral";
  return <StatusBadge tone={tone}>{L(...STATUS_LABEL[status])}</StatusBadge>;
}

export function MyJobsClient() {
  const { L, ar, name, place, ago } = useMarket();
  const [tick, setTick] = useState(0);
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [items, setItems] = useState<JobSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace("/login?redirect=/technicians/jobs");
  }, [sessionState, router]);
  useEffect(() => {
    if (!user) return;
    servicesApi
      .myJobs()
      .then((r) => setItems(r.items))
      .catch((err) => setError(apiError(err, L("تعذّر تحميل الطلبات", "Could not load requests"))));
  }, [user, L, tick]);

  const Chevron = ar ? ChevronLeft : ChevronRight;
  return (
    <div data-v2 className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 lg:py-10">
      <OrdersSwitch active="jobs" />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-2xl font-bold leading-[1.35]">{L("طلبات الفنيين والشركات", "Technician and company requests")}</h1>
        <div className="flex items-center gap-2">
          <Link href="/technicians/contracts" className="focus-ring flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-action-text">
            {L("عقودي", "My contracts")}
          </Link>
          <Link href="/technicians/request" className="focus-ring press flex h-12 items-center gap-2 rounded-md bg-action px-4 text-[15px] font-semibold text-action-foreground hover:bg-action-hover">
            <Plus aria-hidden className="size-5" strokeWidth={1.75} />
            {L("طلب جديد", "New request")}
          </Link>
        </div>
      </header>
      <ListState
        loading={!items}
        error={error}
        onRetry={() => { setError(null); setTick((n) => n + 1); }}
        empty={items?.length === 0}
        emptyIcon={<Wrench strokeWidth={1.75} />}
        emptyTitle={L("لم ترسل أي طلب فني بعد", "You have not requested a technician yet")}
      >
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {items?.map((j, i) => (
            <li key={j.id} className="v2-rise" style={{ ["--i" as string]: i }}>
              <Link href={`/technicians/jobs/${j.id}`} className={ROW}>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-[15px] font-medium">{j.title}</span>
                    <JobStatusBadge status={j.status} />
                  </span>
                  <span className="text-[13px] text-muted-foreground">{[name(j.category), j.reference, place(j), ago(j.createdAt)].filter(Boolean).join(" · ")}</span>
                  <span className="text-sm">
                    {j.offersCount ? (
                      <span className="font-medium text-action-text">{L(arOffers(j.offersCount), `${j.offersCount} offers`)}</span>
                    ) : (
                      <span className="text-muted-foreground">{L("في انتظار العروض", "Waiting for offers")}</span>
                    )}
                  </span>
                </span>
                <Chevron aria-hidden className="size-5 shrink-0 text-text-faint" strokeWidth={1.75} />
              </Link>
            </li>
          ))}
        </ul>
      </ListState>
    </div>
  );
}
