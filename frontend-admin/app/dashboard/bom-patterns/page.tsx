"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ListTree, Plus, ShieldCheck } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import type { BomPattern } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format/format";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
} from "@/components/admin";

export default function BomPatternsPage() {
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => ((await apiClient.getBomPatterns()) as BomPattern[] | null) ?? [],
    [],
  );

  // A failed reload keeps the rows on screen; say they may be stale.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const patterns = data ?? [];

  return (
    <div>
      <PageHeader
        title="قوالب قوائم المواد"
        description="حدد قوالب قوائم مواد قابلة لإعادة الاستخدام في مشاريع تركيب المصاعد."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/bom-patterns/coverage">
                <ShieldCheck aria-hidden="true" />
                التغطية
              </Link>
            </Button>
            <Button asChild variant="electric" size="sm">
              <Link href="/dashboard/bom-patterns/new">
                <Plus aria-hidden="true" />
                قالب جديد
              </Link>
            </Button>
          </>
        }
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={patterns}
            getRowKey={(p) => p.id}
            rowHref={(p) => `/dashboard/bom-patterns/${p.id}`}
            empty={
              <EmptyState
                icon={<ListTree />}
                title="لا توجد قوالب قوائم مواد بعد"
                description="أنشئ أول قالب لتحديد طريقة إنشاء أصناف قائمة المواد حسب مواصفات المشروع."
                action={
                  <Button asChild size="sm">
                    <Link href="/dashboard/bom-patterns/new">إنشاء قالب</Link>
                  </Button>
                }
              />
            }
            columns={[
              {
                key: "name",
                header: "القالب",
                cell: (p) => (
                  <span className="flex min-w-0 max-w-[28rem] flex-col">
                    <span className="truncate font-semibold">{p.name}</span>
                    {p.description ? (
                      <span className="line-clamp-2 text-xs font-normal text-muted-foreground">{p.description}</span>
                    ) : null}
                  </span>
                ),
                mobile: "title",
              },
              {
                key: "status",
                header: "الحالة",
                cell: (p) => <StatusBadge status={p.isActive ? "ACTIVE" : "INACTIVE"} />,
                mobile: "badge",
              },
              {
                key: "items",
                header: "الأصناف",
                cell: (p) => <span className="numeric">{formatNumber(p.items?.length ?? 0)}</span>,
                className: "text-end",
              },
              {
                key: "priority",
                header: "الأولوية",
                cell: (p) => <span className="numeric">{formatNumber(p.priority)}</span>,
                className: "text-end",
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
