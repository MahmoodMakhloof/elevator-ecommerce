"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Receipt, XCircle, Ban, Play } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, ResponsiveTable, StatCard, StatusBadge, useConfirm } from "@/components/admin";
import { CHARGE_KIND_LABELS, CHARGE_STATUS_LABELS, chargesAdminApi, type ChargeRow } from "@/lib/monetization";
import { fmtAmount } from "@/lib/tenders";

interface Summary {
  rows: Array<{ kind: string; status: string; currency: string; count: number; total: number }>;
  overdue: number;
}

/**
 * «فواتير مونترا» — what suppliers, providers and sellers owe Montra and pay by wallet or
 * bank transfer: used-market featuring and maintenance-contract commission. Confirming a
 * receipt grants what was bought in the same step (a featured listing) and is audit-logged.
 * Same flow as tender-fee receipts (backend/src/platform-charges, docs/MONEY.md §3).
 */
export default function PlatformChargesPage() {
  const [status, setStatus] = useState("RECEIPT_SUBMITTED");
  const [kind, setKind] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, refreshing, reload } = useAsync(() => chargesAdminApi.list({ status, kind: kind || undefined }), [status, kind]);
  const summary = useAsync<Summary>(() => chargesAdminApi.summary(), []);
  const rows: ChargeRow[] = data?.items ?? [];

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      reload();
      summary.reload();
    } catch (err) {
      toast.error(apiErrorText(err));
    } finally {
      setBusy(null);
    }
  };

  const total = (...sts: string[]) =>
    (summary.data?.rows ?? []).filter((r) => sts.includes(r.status)).reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.currency]: (acc[r.currency] ?? 0) + r.total }), {});
  const money = (m: Record<string, number>) => {
    const parts = Object.entries(m).map(([cur, v]) => fmtAmount(v, cur));
    return parts.length ? parts.join(" + ") : "0";
  };

  const actions = (c: ChargeRow) => c.kind === "JOB_PAYMENT" ? (
    // The customer's payment for an instant job moves the job REPORTED → PAID: it is confirmed from the instant board, not here.
    <Link href="/dashboard/providers/instant?view=payments" className="text-sm text-primary underline">إدارتها من لوحة الطلبات الفورية</Link>
  ) : (
    <div className="flex flex-wrap gap-2">
      {c.status === "RECEIPT_SUBMITTED" && (
        <>
          <Button size="sm" variant="destructive" disabled={!!busy || refreshing} onClick={async () => {
            const { confirmed, reason } = await confirm({ title: "رفض الإيصال؟", description: "تعود الفاتورة «بانتظار الدفع» ويُبلَّغ الدافع بالسبب ليرفع إيصالًا جديدًا.", confirmLabel: "رفض", tone: "destructive", reasonRequired: true, reasonLabel: "سبب الرفض" });
            if (confirmed && reason?.trim()) void run(c.id, () => chargesAdminApi.reject(c.id, reason.trim()), "رُفض الإيصال");
          }}>
            <XCircle aria-hidden="true" />رفض
          </Button>
          <Button size="sm" variant="success" disabled={!!busy || refreshing} onClick={() => void run(c.id, () => chargesAdminApi.confirm(c.id), c.kind === "USED_FEATURED" ? "تم التأكيد وتمييز الإعلان" : "تم التأكيد")}>
            {busy === c.id ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}تأكيد
          </Button>
        </>
      )}
      {(c.status === "PENDING" || c.status === "RECEIPT_SUBMITTED") && (
        <Button size="sm" variant="outline" disabled={!!busy || refreshing} onClick={async () => {
          const { confirmed, reason } = await confirm({ title: "إعفاء من الفاتورة؟", description: "قرار إداري نهائي: لا تُحصَّل الفاتورة بعد ذلك.", confirmLabel: "إعفاء", reasonRequired: true, reasonLabel: "سبب الإعفاء" });
          if (confirmed && reason?.trim()) void run(c.id, () => chargesAdminApi.voidCharge(c.id, reason.trim()), "تم الإعفاء");
        }}>
          <Ban aria-hidden="true" />إعفاء
        </Button>
      )}
    </div>
  );

  return (
    <div>
      {confirmDialog}
      <PageHeader
        title="فواتير مونترا"
        description="ما يدفعه الموردون ومقدمو الخدمة والبائعون لمونترا: تمييز إعلانات المستعمل وعمولة عقود الصيانة. تأكيد الإيصال يمنح ما تم شراؤه."
        actions={
          <Button variant="outline" disabled={!!busy} onClick={() => void run("run", async () => {
            const r: any = await chargesAdminApi.runContracts(); // eslint-disable-line @typescript-eslint/no-explicit-any
            toast(`أُصدرت ${r.created} فاتورة من ${r.contracts} عقد`);
          }, "تم فحص العقود")}>
            <Play aria-hidden="true" />إصدار فواتير العقود الآن
          </Button>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="مستحق التحصيل" value={money(total("PENDING", "RECEIPT_SUBMITTED"))} tone="warning" loading={summary.loading && !summary.data} hint="بانتظار الدفع أو التأكيد" />
        <StatCard label="تم تحصيله" value={money(total("CONFIRMED"))} tone="success" loading={summary.loading && !summary.data} />
        <StatCard label="متأخر عن موعده" value={String(summary.data?.overdue ?? 0)} tone={summary.data?.overdue ? "danger" : undefined} loading={summary.loading && !summary.data} hint="فواتير لم تُسدَّد بعد موعدها" />
      </div>
      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={status}
          onChange={setStatus}
          ariaLabel="تصفية حسب الحالة"
          options={Object.entries(CHARGE_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <FilterTabs
          value={kind}
          onChange={setKind}
          ariaLabel="تصفية حسب النوع"
          options={[{ value: "", label: "كل الأنواع" }, ...Object.entries(CHARGE_KIND_LABELS).map(([value, label]) => ({ value, label }))]}
        />
      </div>
      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={rows}
            getRowKey={(c) => c.id}
            empty={<EmptyState icon={<Receipt />} title="لا توجد فواتير" description="تظهر هنا الإيصالات بانتظار التأكيد وكل فواتير مونترا." />}
            columns={[
              { key: "amount", header: "المبلغ", mobile: "title", cell: (c) => <span className="font-semibold">{fmtAmount(c.amount, c.currency)}</span> },
              { key: "kind", header: "النوع", mobile: "subtitle", cell: (c) => CHARGE_KIND_LABELS[c.kind] ?? c.kind },
              { key: "status", header: "الحالة", mobile: "badge", cell: (c) => <StatusBadge status={c.status} label={CHARGE_STATUS_LABELS[c.status]} /> },
              { key: "desc", header: "التفاصيل", cell: (c) => <span className="text-sm">{c.description}</span> },
              { key: "payer", header: "الدافع", cell: (c) => <span>{c.payer?.proCompanyName || c.payer?.name} <bdi dir="ltr" className="text-xs text-muted-foreground">{c.payer?.loginPhone ?? ""}</bdi></span> },
              { key: "ref", header: "المرجع", cell: (c) => <bdi dir="ltr" className="font-mono text-xs">{c.referenceCode}</bdi> },
              { key: "due", header: "الاستحقاق", cell: (c) => c.dueAt ? <span className={cn(c.overdue && "text-destructive")}><DateText value={c.dueAt} />{c.overdue ? " (متأخرة)" : ""}</span> : <span className="text-muted-foreground">—</span> },
              { key: "date", header: "التاريخ", cell: (c) => <DateText value={c.createdAt} withTime /> },
              {
                key: "receipt",
                header: "الإيصال",
                cell: (c) => c.proofImageUrl ? (
                  <a href={c.proofImageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">عرض<ExternalLink className="size-3" aria-hidden="true" /></a>
                ) : <span className="text-muted-foreground">—</span>,
              },
              { key: "actions", header: "الإجراءات", cell: actions },
            ]}
          />
        </div>
      )}
    </div>
  );
}
