"use client";

/**
 * «طلبات سحب الرصيد» — the finance queue (FINANCE and ADMIN). The amount was
 * reserved from the customer's wallet when they asked; finance transfers it
 * and records the transfer reference, or rejects with a reason (the reserved
 * amount goes back to the wallet). The customer is notified either way.
 * API: GET /admin/wallet-withdrawals, POST …/:id/approve {reference}, POST …/:id/reject {reason}.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Banknote, CheckCircle2, Clock, Hourglass, Loader2, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  StatCard,
  StatusBadge,
  useConfirm,
  usePrompt,
} from "@/components/admin";
import { useNavBadges } from "@/components/shell/use-nav-badges";
import { apiErrorText, ADMIN_LOCALE } from "@/lib/i18n";
import { money } from "@/lib/market";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import {
  WITHDRAWAL_METHOD_AR,
  WITHDRAWAL_STATUS_AR,
  withdrawalsApi,
  type WalletWithdrawal,
  type WithdrawalStatus,
} from "@/lib/seller-ops";

type Filter = WithdrawalStatus | "ALL";
const STATUS_TONE = { PENDING: "warning", PAID: "success", REJECTED: "danger" } as const;

const n = (v: number) => v.toLocaleString(ADMIN_LOCALE);

/** Sum per currency ("1,200 ج.م · 300 ر.س"). */
function totalsText(rows: WalletWithdrawal[]): string {
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.currency, (by.get(r.currency) ?? 0) + Number(r.amount || 0));
  return by.size ? [...by.entries()].map(([c, a]) => money(a, c)).join(" · ") : "—";
}

function hoursSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 3_600_000));
}

function waitingText(h: number): string {
  if (h < 1) return "أقل من ساعة";
  if (h < 48) return `${n(h)} ساعة`;
  return `${n(Math.floor(h / 24))} يوم`;
}

export default function WalletWithdrawalsPage() {
  const [filter, setFilter] = useState<Filter>("PENDING");
  const [busy, setBusy] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  // «Waiting since» is measured from page load (and refreshed after every action).
  const [now, setNow] = useState(() => Date.now());
  const { confirm, confirmDialog } = useConfirm();
  const { prompt, dialog: promptDialog } = usePrompt();
  const { refresh: refreshBadges } = useNavBadges();

  // A finance notification links here with ?id=…: show that row, highlighted.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount (SSR has no URL)
    setFocusId(new URLSearchParams(window.location.search).get("id"));
  }, []);

  const list = useAsync(() => withdrawalsApi.list(filter === "ALL" ? undefined : filter), [filter]);
  // The pending figures stay visible whatever the filter shows.
  const pending = useAsync(() => withdrawalsApi.list("PENDING"), []);
  const rows = list.data ?? [];
  const pendingRows = pending.data ?? [];

  const oldestHours = useMemo(
    () => (pendingRows.length ? Math.max(...pendingRows.map((r) => hoursSince(r.createdAt, now))) : null),
    [pendingRows, now],
  );

  // The focused row may not be in the default tab (already processed): fall back to «الكل».
  useEffect(() => {
    if (!focusId || !list.data || filter !== "PENDING") return;
    if (!list.data.some((r) => r.id === focusId)) setFilter("ALL");
  }, [focusId, list.data, filter]);

  useEffect(() => {
    if (!focusId || !rows.some((r) => r.id === focusId)) return;
    document.getElementById(`withdrawal-${focusId}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focusId, rows]);

  const after = () => {
    setNow(Date.now());
    list.reload();
    pending.reload();
    refreshBadges();
  };

  const approve = async (w: WalletWithdrawal) => {
    const reference = await prompt({
      title: "تأكيد تحويل المبلغ",
      description: `حوِّل ${money(w.amount, w.currency)} إلى ${w.user?.name || "العميل"} عبر ${WITHDRAWAL_METHOD_AR[w.method] ?? w.method}، ثم اكتب مرجع التحويل. سيُبلَّغ العميل بالمرجع.`,
      label: "مرجع التحويل",
      placeholder: "مثال: FT26120712345",
      confirmLabel: "تم التحويل",
      requiredMessage: "مرجع التحويل مطلوب",
      dir: "ltr",
      validate: (v) => (v.length > 120 ? "المرجع أطول من 120 حرفًا" : null),
    });
    if (!reference) return;
    setBusy(`${w.id}:approve`);
    try {
      await withdrawalsApi.approve(w.id, reference);
      toast.success("سُجِّل التحويل وأُبلغ العميل");
      after();
    } catch (e) {
      toast.error(`تعذّر تسجيل التحويل: ${apiErrorText(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const reject = async (w: WalletWithdrawal) => {
    const { confirmed, reason } = await confirm({
      title: "رفض طلب السحب؟",
      description: `يعود المبلغ المحجوز (${money(w.amount, w.currency)}) إلى محفظة العميل، ويصله سبب الرفض.`,
      confirmLabel: "رفض الطلب",
      tone: "destructive",
      withReason: true,
      reasonRequired: true,
      reasonLabel: "سبب الرفض",
    });
    const why = reason?.trim();
    if (!confirmed || !why) return;
    if (why.length < 2) {
      toast.error("اكتب سببًا أوضح");
      return;
    }
    setBusy(`${w.id}:reject`);
    try {
      await withdrawalsApi.reject(w.id, why.slice(0, 500));
      toast.success("رُفض الطلب وعاد المبلغ إلى المحفظة");
      after();
    } catch (e) {
      toast.error(`تعذّر رفض الطلب: ${apiErrorText(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const actions = (w: WalletWithdrawal) => {
    if (w.status !== "PENDING") return null;
    const approving = busy === `${w.id}:approve`;
    const rejecting = busy === `${w.id}:reject`;
    const locked = !!busy || list.refreshing;
    return (
      // Same order and colours as the wallet page's top-ups and manual entries: reject, then confirm.
      <div className="flex flex-wrap gap-2">
        <Button variant="destructive" size="sm" disabled={locked} onClick={() => reject(w)}>
          {rejecting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <XCircle aria-hidden="true" />}
          رفض
        </Button>
        <Button variant="success" size="sm" disabled={locked} onClick={() => approve(w)}>
          {approving ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
          تم التحويل
        </Button>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="طلبات سحب الرصيد"
        description="يُحجز المبلغ من محفظة العميل عند الطلب. حوِّله ثم سجِّل مرجع التحويل، أو ارفض الطلب فيعود المبلغ إلى المحفظة."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="بانتظار التحويل"
          value={pending.data ? n(pendingRows.length) : "—"}
          loading={pending.loading && !pending.data}
          icon={<Hourglass />}
          tone={pendingRows.length ? "warning" : "neutral"}
        />
        <StatCard
          label="إجمالي المبالغ المعلّقة"
          value={pending.data ? totalsText(pendingRows) : "—"}
          loading={pending.loading && !pending.data}
          icon={<Banknote />}
        />
        <StatCard
          label="أقدم طلب ينتظر"
          value={oldestHours == null ? "—" : waitingText(oldestHours)}
          hint={oldestHours != null && oldestHours >= 48 ? "تأخّر أكثر من يومين" : undefined}
          loading={pending.loading && !pending.data}
          icon={<Clock />}
          tone={oldestHours != null && oldestHours >= 48 ? "danger" : "neutral"}
          emphasis={oldestHours != null && oldestHours >= 48}
        />
      </div>

      <FilterTabs
        value={filter}
        onChange={(v) => setFilter(v as Filter)}
        ariaLabel="تصفية طلبات السحب حسب الحالة"
        options={[
          { value: "PENDING", label: WITHDRAWAL_STATUS_AR.PENDING, count: pending.data ? pendingRows.length : undefined },
          { value: "PAID", label: WITHDRAWAL_STATUS_AR.PAID },
          { value: "REJECTED", label: WITHDRAWAL_STATUS_AR.REJECTED },
          { value: "ALL", label: "الكل" },
        ]}
      />

      {list.error && !list.data ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : (
        <div aria-busy={list.refreshing} className={cn("transition-opacity", list.refreshing && "opacity-60")}>
          <ResponsiveTable
            data={rows}
            getRowKey={(w) => w.id}
            empty={
              <EmptyState
                icon={<Banknote />}
                title={filter === "PENDING" ? "لا طلبات سحب بانتظار التحويل" : "لا توجد طلبات"}
                description="تظهر هنا طلبات العملاء لسحب رصيد محافظهم."
              />
            }
            columns={[
              {
                key: "amount",
                header: "المبلغ",
                mobile: "title",
                cell: (w) => (
                  <span id={`withdrawal-${w.id}`} className={cn("scroll-mt-24", w.id === focusId && "rounded-md ring-2 ring-primary ring-offset-2 ring-offset-background")}>
                    <bdi className="numeric whitespace-nowrap text-base font-semibold">{money(w.amount, w.currency)}</bdi>
                  </span>
                ),
              },
              {
                key: "customer",
                header: "العميل",
                mobile: "subtitle",
                cell: (w) => (
                  <span className="flex min-w-0 flex-col">
                    <Link href={`/dashboard/wallet/${encodeURIComponent(w.userId)}`} className="font-medium text-primary hover:underline">
                      {w.user?.name || "عميل"}
                    </Link>
                    {(w.user?.loginPhone || w.user?.phone || w.user?.email) && (
                      <bdi dir="ltr" className="truncate text-start text-xs text-muted-foreground">
                        {w.user?.loginPhone || w.user?.phone || w.user?.email}
                      </bdi>
                    )}
                  </span>
                ),
              },
              {
                key: "method",
                header: "طريقة الاستلام",
                className: "max-w-[22rem]",
                cell: (w) => (
                  <span className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">{WITHDRAWAL_METHOD_AR[w.method] ?? w.method}</span>
                    <bdi dir="auto" className="whitespace-pre-wrap break-words text-xs text-muted-foreground select-all">
                      {w.accountDetails}
                    </bdi>
                  </span>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                mobile: "badge",
                cell: (w) => (
                  <span className="flex flex-col items-start gap-1">
                    <StatusBadge status={w.status} label={WITHDRAWAL_STATUS_AR[w.status] ?? w.status} tone={STATUS_TONE[w.status]} />
                    {w.status === "PAID" && w.reference && (
                      <span className="text-xs text-muted-foreground">
                        المرجع: <bdi dir="ltr" className="font-mono">{w.reference}</bdi>
                      </span>
                    )}
                    {w.status === "REJECTED" && w.rejectReason && (
                      <span className="line-clamp-2 text-xs text-muted-foreground">السبب: {w.rejectReason}</span>
                    )}
                  </span>
                ),
              },
              {
                key: "date",
                header: "تاريخ الطلب",
                cell: (w) => (
                  <span className="flex flex-col gap-0.5">
                    <DateText value={w.createdAt} withTime />
                    {w.status === "PENDING" ? (
                      <span className={cn("text-xs", hoursSince(w.createdAt, now) >= 48 ? "text-destructive" : "text-muted-foreground")}>
                        ينتظر منذ {waitingText(hoursSince(w.createdAt, now))}
                      </span>
                    ) : w.processedAt ? (
                      <span className="text-xs text-muted-foreground">
                        عولج <DateText value={w.processedAt} relative />
                      </span>
                    ) : null}
                  </span>
                ),
              },
              { key: "actions", header: "الإجراءات", cell: actions },
            ]}
          />
        </div>
      )}

      {confirmDialog}
      {promptDialog}
    </div>
  );
}
