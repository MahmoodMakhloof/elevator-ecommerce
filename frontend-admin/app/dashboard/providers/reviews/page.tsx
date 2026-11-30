"use client";

/**
 * OWNER: agent "PROVIDERS". Provider reviews: hide/show (the provider's
 * rating is recomputed). Reviews excluded by the integrity rules (new
 * account, shared phone…) are marked and never counted.
 */

import { useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { toast } from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination } from "@/components/admin";
import { apiErrorText } from "@/lib/i18n";
import { flag } from "@/lib/market";
import { providersAdmin } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "../_nav";

const EXCLUDED_AR: Record<string, string> = {
  NEW_ACCOUNT: "حساب جديد",
  SAME_PHONE: "رقم مشترك",
};

export default function ProviderReviewsAdminPage() {
  const [tab, setTab] = useState<"all" | "hidden">("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(30);
  const list = useAsync(() => providersAdmin.reviews({ hidden: tab === "hidden" ? "true" : undefined, page, limit }) as Promise<{ items: any[]; total: number }>, [tab, page, limit]);

  const toggle = async (id: string, isPublic: boolean) => {
    try {
      await providersAdmin.reviewVisibility(id, isPublic);
      toast.success(isPublic ? "ظهر التقييم" : "أُخفي التقييم");
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="تقييمات مقدّمي الخدمة" description="أخفِ التقييم المسيء أو المضلّل؛ يُعاد حساب تقييم مقدّم الخدمة فورًا." />
      <ServicesNav />
      <FilterTabs
        value={tab}
        onChange={(v) => { setTab(v); setPage(1); }}
        options={[
          { value: "all", label: "الكل" },
          { value: "hidden", label: "مخفية" },
        ]}
      />
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.items.length ? (
        <EmptyState icon={<Star className="size-6" />} title="لا توجد تقييمات" />
      ) : (
        <>
          <ul className="space-y-2" aria-busy={list.loading}>
            {list.data.items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-card p-3">
                <div className="space-y-1">
                  <p className="text-sm">
                    <span className="font-semibold">{"★".repeat(r.rating)}{"☆".repeat(Math.max(0, 5 - r.rating))}</span> ·{" "}
                    <Link href={`/dashboard/providers/${r.provider?.id}`} className="hover:underline">{flag(r.provider?.countryCode)} {r.provider?.displayName}</Link> · {r.user?.name} ·{" "}
                    <DateText value={r.createdAt} relative />
                  </p>
                  {r.comment && <p className="text-sm text-muted-foreground">{r.comment}</p>}
                  <div className="flex gap-1">
                    {!r.isPublic && <Badge variant="warning">مخفي</Badge>}
                    {r.excludedReason && <Badge variant="secondary">غير محسوب: {EXCLUDED_AR[r.excludedReason] ?? r.excludedReason}</Badge>}
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => toggle(r.id, !r.isPublic)}>{r.isPublic ? "إخفاء" : "إظهار"}</Button>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={limit} total={list.data.total} onPageChange={setPage} onPageSizeChange={(s) => { setLimit(s); setPage(1); }} />
        </>
      )}
    </div>
  );
}
