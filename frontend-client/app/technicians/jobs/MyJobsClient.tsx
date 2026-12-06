"use client";

/** OWNER: agent "PROVIDERS". My «اطلب فني» jobs (GET /service-jobs). */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiError, useMarket } from "@/components/market/shared";
import { servicesApi, type JobStatus, type JobSummary } from "../_lib/api";
import { STATUS_LABEL } from "../_lib/labels";
import { RowsSkeleton } from "@/components/ui/list-page-skeleton";

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const { L } = useMarket();
  const v = status === "OPEN" ? "success" : status === "CLOSED" ? "secondary" : "outline";
  return <Badge variant={v}>{L(...STATUS_LABEL[status])}</Badge>;
}

export function MyJobsClient() {
  const { L, name, place, ago } = useMarket();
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
  }, [user, L]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{L("طلبات الفنيين", "Technician requests")}</h1>
        <div className="flex gap-2">
        <Button asChild variant="outline">
          <Link href="/technicians/contracts">{L("عقودي", "My contracts")}</Link>
        </Button>
        <Button asChild variant="electric">
          <Link href="/technicians/request">
            <Plus />
            {L("طلب جديد", "New request")}
          </Link>
        </Button>
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!items && !error && <RowsSkeleton />}
      {items?.length === 0 && <Card className="p-8 text-center text-muted-foreground">{L("لم ترسل أي طلب فني بعد.", "You have not requested a technician yet.")}</Card>}
      <ul className="space-y-3">
        {items?.map((j) => (
          <li key={j.id}>
            <Link href={`/technicians/jobs/${j.id}`} className="block">
              <Card className="space-y-1 p-4 transition-colors hover:bg-muted/40">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-semibold">{j.title}</p>
                  <JobStatusBadge status={j.status} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {name(j.category)} · {j.reference} · {place(j)} · {ago(j.createdAt)}
                </p>
                <p className="text-sm">
                  {j.offersCount ? (
                    <span className="font-semibold text-electric">{L(`${j.offersCount} عرض`, `${j.offersCount} offers`)}</span>
                  ) : (
                    <span className="text-muted-foreground">{L("في انتظار العروض", "Waiting for offers")}</span>
                  )}
                </p>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
