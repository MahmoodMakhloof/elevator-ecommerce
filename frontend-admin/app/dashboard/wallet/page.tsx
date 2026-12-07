"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Loader2, Wallet, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText } from "@/lib/i18n";
import {
  WALLET_TOPUP_METHOD_LABELS,
  WALLET_TOPUP_STATUS_LABELS,
  isTopupActionable,
  walletTopupStatusLabel,
} from "@/lib/wallet";
import { Button } from "@/components/ui/button";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
  useConfirm,
} from "@/components/admin";
import { PendingAdjustments } from "./PendingAdjustments";
import { PendingWithdrawals } from "./PendingWithdrawals";

interface WalletTopup {
  id: string;
  amount: number | string;
  method: string;
  referenceCode?: string | null;
  status: string;
  createdAt: string;
  proofImageUrl?: string | null;
  wallet?: { user?: { id: string; name?: string | null; email?: string | null } | null } | null;
}

export default function WalletTopupsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("RECEIPT_SUBMITTED");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  const { data, error, loading, refreshing, reload: fetchTopups } = useAsync(async () => {
    const res = await apiClient.getWalletTopups(statusFilter);
    return (Array.isArray(res) ? res : res?.data || []) as WalletTopup[];
  }, [statusFilter]);

  // A failed first load (or filter change) toasts as before and shows
  // ErrorState. A failed reload after a write keeps the previous figures on
  // screen, so the toast is the only signal that they may be stale.
  useEffect(() => {
    if (error) toast.error(data ? "تعذّر تحديث البيانات" : "تعذّر تحميل طلبات الشحن");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
  const topups = data ?? [];

  const handleConfirm = async (id: string) => {
    setActionLoading(id + "_confirm");
    try {
      await apiClient.confirmWalletTopup(id);
      toast.success("تم تأكيد الشحن بنجاح");
      fetchTopups();
    } catch (error) {
      toast.error(`تعذّر تأكيد الشحن: ${apiErrorText(error)}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (id: string) => {
    const { confirmed, reason } = await confirm({
      title: "رفض طلب الشحن؟",
      description: "سيُبلَّغ العميل بسبب الرفض.",
      confirmLabel: "رفض",
      tone: "destructive",
      withReason: true,
      reasonRequired: true,
      reasonLabel: "سبب الرفض",
    });
    if (!confirmed || !reason || !reason.trim()) return;
    setActionLoading(id + "_reject");
    try {
      await apiClient.rejectWalletTopup(id, reason.trim());
      toast.success("تم رفض طلب الشحن");
      fetchTopups();
    } catch (error) {
      toast.error(`تعذّر رفض الشحن: ${apiErrorText(error)}`);
    } finally {
      setActionLoading(null);
    }
  };

  const actions = (topup: WalletTopup) => {
    if (!isTopupActionable(topup.status)) return null;
    const isConfirming = actionLoading === topup.id + "_confirm";
    const isRejecting = actionLoading === topup.id + "_reject";
    // Also locked while the list is reloading (e.g. after a tab switch), so an
    // action never runs against a row that is about to be replaced.
    const busy = isConfirming || isRejecting || refreshing;
    return (
      <div className="flex gap-2">
        <Button variant="destructive" size="sm" disabled={busy} onClick={() => handleReject(topup.id)}>
          {isRejecting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <XCircle aria-hidden="true" />}
          رفض
        </Button>
        <Button variant="success" size="sm" disabled={busy} onClick={() => handleConfirm(topup.id)}>
          {isConfirming ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
          تأكيد
        </Button>
      </div>
    );
  };

  return (
    <div>
      <PageHeader title="محافظ العملاء" description="مراجعة طلبات شحن المحافظ وإدارتها" />
      <PendingWithdrawals />
      <PendingAdjustments />

      <FilterTabs
        className="mb-4"
        value={statusFilter}
        onChange={setStatusFilter}
        ariaLabel="تصفية طلبات الشحن حسب الحالة"
        options={[
          { value: "all", label: "جميع الحالات" },
          ...Object.entries(WALLET_TOPUP_STATUS_LABELS).map(([value, label]) => ({ value, label })),
        ]}
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={fetchTopups} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={topups}
            getRowKey={(t) => t.id}
            empty={
              <EmptyState
                icon={<Wallet />}
                title="لا توجد طلبات شحن"
                description="تظهر هنا طلبات شحن المحافظ التي يرسلها العملاء."
              />
            }
            columns={[
              {
                key: "amount",
                header: "المبلغ",
                cell: (t) => <Money amount={t.amount} className="text-base font-semibold" />,
                mobile: "title",
              },
              {
                key: "method",
                header: "طريقة التحويل",
                cell: (t) => (
                  <span className="flex flex-col gap-0.5 text-sm text-muted-foreground">
                    <span>{WALLET_TOPUP_METHOD_LABELS[t.method] || t.method}</span>
                    {t.referenceCode && (
                      <span className="text-xs">
                        رقم المرجع: <bdi dir="ltr" className="font-mono">{t.referenceCode}</bdi>
                      </span>
                    )}
                  </span>
                ),
                mobile: "subtitle",
              },
              {
                key: "status",
                header: "الحالة",
                cell: (t) => <StatusBadge status={t.status} label={walletTopupStatusLabel(t.status)} />,
                mobile: "badge",
              },
              {
                key: "customer",
                header: "العميل",
                cell: (t) => (
                  <span className="flex min-w-0 flex-col">
                    <Link
                      href={`/dashboard/wallet/${t.wallet?.user?.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {t.wallet?.user?.name || "غير معروف"}
                    </Link>
                    {t.wallet?.user?.email ? (
                      <bdi dir="ltr" className="truncate text-start text-xs text-muted-foreground">
                        {t.wallet.user.email}
                      </bdi>
                    ) : null}
                  </span>
                ),
              },
              {
                key: "date",
                header: "تاريخ الطلب",
                cell: (t) => <DateText value={t.createdAt} withTime className="font-medium" />,
              },
              {
                key: "receipt",
                header: "إيصال التحويل",
                cell: (t) =>
                  t.proofImageUrl ? (
                    <a
                      href={t.proofImageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      عرض الإيصال
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
              },
              { key: "actions", header: "الإجراءات", cell: actions },
            ]}
          />
        </div>
      )}

      {confirmDialog}
    </div>
  );
}
