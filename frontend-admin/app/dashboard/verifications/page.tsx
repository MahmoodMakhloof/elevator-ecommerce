"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { flag, PRO_TYPE, VERIFICATION_STATUS } from "@/lib/market";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination } from "@/components/admin";

type Status = "PENDING" | "APPROVED" | "REJECTED";

interface Row {
  id: string;
  type: string;
  companyName: string | null;
  countryCode: string;
  status: Status;
  createdAt: string;
  user: { id: string; name: string; loginPhone: string | null; phone: string | null };
}

/** Technicians and companies asking to be shown to traders as verified. Oldest pending first. */
export default function VerificationsPage() {
  const [status, setStatus] = useState<Status>("PENDING");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAsync(
    () => apiClient.getVerifications({ status, page, limit: 30 }) as Promise<{ items: Row[]; total: number }>,
    [status, page],
  );

  return (
    <div className="space-y-5">
      <PageHeader title="توثيق الفنيين والشركات" description="بعد الموافقة يظهر للتجار أن العميل فني أو شركة موثّقة على كل طلباته." />
      <FilterTabs
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        options={[
          { value: "PENDING", label: "قيد المراجعة" },
          { value: "APPROVED", label: "موثّق" },
          { value: "REJECTED", label: "مرفوض" },
        ]}
      />
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingState variant="table" />
      ) : !data?.items.length ? (
        <EmptyState icon={<BadgeCheck className="size-6" />} title={status === "PENDING" ? "لا توجد طلبات توثيق جديدة" : "لا توجد طلبات"} />
      ) : (
        <>
          <ul className="divide-y rounded-lg border">
            {data.items.map((v) => (
              <li key={v.id}>
                <Link href={`/dashboard/verifications/${v.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/30">
                  <div>
                    <p className="font-semibold">
                      {v.companyName || v.user.name} <span className="text-sm font-normal text-muted-foreground">· {PRO_TYPE[v.type]}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      <span dir="ltr">{v.user.loginPhone ?? v.user.phone}</span> · {flag(v.countryCode)} · <DateText value={v.createdAt} relative />
                    </p>
                  </div>
                  <span className="text-sm">{VERIFICATION_STATUS[v.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={30} total={data.total} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
