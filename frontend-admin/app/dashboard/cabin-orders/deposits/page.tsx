"use client";

import { ArrowDownToLine, Ban, Factory, HandCoins, Inbox, Landmark, Undo2, Wallet } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import { ESCROW_ORDER_TONES } from "@/lib/cabin-orders";
import type { CabinOrder, DepositEscrowSummary } from "@/lib/types/index";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  StatCard,
  StatusBadge,
} from "@/components/admin";

type QueueKey = "RECEIPT_SUBMITTED" | "CONFIRMED";

const QUEUES: Array<{ key: QueueKey; title: string; hint: string }> = [
  {
    key: "RECEIPT_SUBMITTED",
    title: "بانتظار مراجعة الإيصال",
    hint: "العميل أرفق إيصال التحويل، راجع وأكّد الاستلام.",
  },
  {
    key: "CONFIRMED",
    title: "بانتظار التسوية مع المصنع",
    hint: "العربون محفوظ، يُسوّى للمصنع بعد التسليم أو يُرد/يُحوّل عند الإلغاء.",
  },
];

function DepositQueue({ queue }: { queue: (typeof QUEUES)[number] }) {
  const { data, error, loading, reload } = useAsync(
    async () => ((await apiClient.getCabinDeposits(queue.key)) as CabinOrder[] | null) ?? [],
    [queue.key],
  );
  const items = data ?? [];

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`queue-${queue.key}`}>
      <div>
        <h2 id={`queue-${queue.key}`} className="text-lg font-semibold text-foreground">
          {queue.title}
          {data ? (
            <span className="numeric ms-2 text-sm font-normal text-muted-foreground">({formatNumber(items.length)})</span>
          ) : null}
        </h2>
        <p className="text-sm text-muted-foreground">{queue.hint}</p>
      </div>
      {loading && !data ? (
        <LoadingState variant="table" count={2} />
      ) : error && !data ? (
        <ErrorState compact error={error} onRetry={reload} />
      ) : (
        <ResponsiveTable
          data={items}
          getRowKey={(o) => o.id}
          rowHref={(o) => `/dashboard/cabin-orders/${o.id}`}
          empty={<EmptyState compact icon={<Inbox />} title="لا توجد طلبات في هذه القائمة" description="ستظهر الطلبات هنا عند وصولها لهذه المرحلة." />}
          columns={[
            {
              key: "number",
              header: "رقم الطلب",
              cell: (o) => (
                <bdi dir="ltr" className="block max-w-[10rem] break-all font-mono text-xs">
                  {o.orderNumber}
                </bdi>
              ),
              mobile: "title",
            },
            {
              key: "parties",
              header: "المصنع / العميل",
              cell: (o) => (
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium text-foreground">{o.manufacturer?.companyName ?? "—"}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {o.user?.name ?? "—"}
                    {o.user?.phone ? (
                      <>
                        {" · "}
                        <bdi dir="ltr">{o.user.phone}</bdi>
                      </>
                    ) : null}
                  </span>
                </span>
              ),
              mobile: "subtitle",
            },
            ...(queue.key === "CONFIRMED"
              ? [
                  {
                    key: "status",
                    header: "حالة الطلب",
                    cell: (o: CabinOrder) => (
                      <StatusBadge status={o.status} tone={ESCROW_ORDER_TONES[o.status] ?? "neutral"} />
                    ),
                    mobile: "badge" as const,
                  },
                ]
              : []),
            {
              key: "deposit",
              header: "العربون",
              cell: (o) => (
                <span className="whitespace-nowrap">
                  <Money amount={o.depositAmount} className="font-semibold" />
                  {o.depositPercent != null ? (
                    <span className="numeric ms-1 text-xs text-muted-foreground">
                      ({formatNumber(Math.round((o.depositPercent ?? 0) * 100))}٪)
                    </span>
                  ) : null}
                  {Number((o as CabinOrder & { walletPaid?: number }).walletPaid ?? o.walletPaidAmount ?? 0) > 0 ? (
                    <span className="block text-xs text-muted-foreground">
                      من المحفظة <Money amount={Number((o as CabinOrder & { walletPaid?: number }).walletPaid ?? o.walletPaidAmount ?? 0)} /> · بالتحويل{" "}
                      <Money amount={(o as CabinOrder & { transferDue?: number }).transferDue ?? Math.max(0, Number(o.depositAmount ?? 0) - Number(o.walletPaidAmount ?? 0))} />
                    </span>
                  ) : null}
                </span>
              ),
              className: "text-end",
            },
          ]}
        />
      )}
    </section>
  );
}

export default function CabinDepositsQueuePage() {
  const { data: summary, error, loading, reload } = useAsync(
    () => apiClient.getDepositEscrowSummary() as Promise<DepositEscrowSummary>,
    [],
  );
  const busy = loading && !summary;

  return (
    <div>
      <PageHeader
        title="عربون الكبائن"
        description="العرابين المحفوظة لدى المنصة: مراجعة الإيصالات ومتابعة التسوية مع المصانع"
        backHref="/dashboard/cabin-orders"
        backLabel="طلبات الكبائن"
      />

      {error && !summary ? (
        <ErrorState compact error={error} onRetry={reload} className="mb-6" />
      ) : (
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="عرابين محفوظة حاليًا"
            value={formatNumber(summary?.heldCount ?? 0)}
            icon={<Wallet />}
            tone="primary"
            emphasis
            loading={busy}
          />
          <StatCard label="إجمالي المحفوظ" value={<Money amount={summary?.heldTotal} />} icon={<Landmark />} loading={busy} />
          <StatCard label="إجمالي المستلم" value={<Money amount={summary?.receivedTotal} />} icon={<ArrowDownToLine />} loading={busy} />
          <StatCard label="المُسوّى للمصانع" value={<Money amount={summary?.settledTotal} />} icon={<Factory />} loading={busy} />
          <StatCard
            label="عمولة محصّلة"
            value={<Money amount={summary?.duesCollectedTotal} />}
            icon={<HandCoins />}
            tone="success"
            emphasis
            loading={busy}
          />
          <StatCard label="مردود للعملاء" value={<Money amount={summary?.refundedTotal} />} icon={<Undo2 />} loading={busy} />
          <StatCard label="عرابين مُصادرة" value={<Money amount={summary?.forfeitedTotal} />} icon={<Ban />} loading={busy} />
        </div>
      )}

      <div className="flex flex-col gap-6">
        {QUEUES.map((q) => (
          <DepositQueue key={q.key} queue={q} />
        ))}
      </div>
    </div>
  );
}
